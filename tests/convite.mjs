// Testes do fluxo de convite (Playwright, desktop + celular). Uso: node tests/convite.mjs [URL]
// NENHUM convite real é tocado:
//  1) Contra o banco real só vão chamadas inofensivas com a chave pública: token que não existe e leitura
//     direta das tabelas (que tem de ser negada).
//  2) As telas de "convite válido" e "convite já concluído" usam respostas simuladas das duas funções.
// As regras do banco (marcar aceito, criar pessoa/profissional só com LGPD, não repetir) são testadas em
// supabase/tests/convites_fluxo.sql, que roda dentro do banco e desfaz tudo no fim.
import { chromium, devices } from "playwright";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const PRINTS = "tests/prints";
mkdirSync(PRINTS, { recursive: true });
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const TOKEN = "11111111-2222-4333-8444-555555555555"; // fictício: só existe nas respostas simuladas

async function simular(ctx, estado) {
  // estado.abrir = resposta de maptec_convite_abrir; estado.concluir = { status, json } de maptec_convite_concluir
  await ctx.route("**/rest/v1/rpc/maptec_convite_*", async (route) => {
    const u = route.request().url(); let corpo = null; try { corpo = route.request().postDataJSON(); } catch (_) {}
    estado.chamadas.push({ f: u.split("/rpc/")[1], corpo });
    if (u.endsWith("maptec_convite_abrir")) return route.fulfill({ json: estado.abrir });
    return route.fulfill({ status: estado.concluir.status, json: estado.concluir.json });
  });
}

async function rodada(browser, nome, contexto) {
  const erros = [];
  const olha = (page) => { page.on("pageerror", (e) => erros.push(e.message)); page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|favicon/.test(m.text())) erros.push(m.text()); }); };

  // ---- 1) banco real, só chamadas inofensivas ----
  {
    const ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
    const page = await ctx.newPage(); olha(page);
    const resp = await page.goto(`${BASE}/convite/${randomUUID()}`, { waitUntil: "networkidle" });
    ok(`[${nome}] /convite/<token> abre a página do convite`, resp.ok() && (await page.title()) === "MapTec – Seu convite", `status ${resp.status()}`);
    ok(`[${nome}] página do convite fora dos buscadores e sem cache`, /noindex/.test(resp.headers()["x-robots-tag"] || "") && /no-store/.test(resp.headers()["cache-control"] || ""), `${resp.headers()["x-robots-tag"]} · ${resp.headers()["cache-control"]}`);
    await page.waitForSelector("#sInvalido:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok(`[${nome}] token que não existe → "Convite não encontrado" e nenhum formulário`, (await page.isVisible("#sInvalido")) && !(await page.isVisible("#fConv")) && /não encontrado/.test(await page.textContent("#invT")));
    await page.screenshot({ path: `${PRINTS}/convite-${nome}-invalido.png` });
    await page.goto(`${BASE}/convite/qualquer-coisa`, { waitUntil: "networkidle" });
    await page.waitForSelector("#sInvalido:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok(`[${nome}] token malformado → "Convite não encontrado"`, (await page.isVisible("#sInvalido")) && !(await page.isVisible("#fConv")));

    const { url: SBU, key } = await page.evaluate(() => window.MAPTEC);
    const H = { apikey: key, Authorization: "Bearer " + key };
    const abrir = await page.request.post(`${SBU}/rest/v1/rpc/maptec_convite_abrir`, { headers: H, data: { p_token: randomUUID() } });
    const aj = await abrir.json();
    ok(`[${nome}] função abrir com token inválido devolve só {nome:null, status:"invalido"}`, abrir.ok() && aj.status === "invalido" && aj.nome === null && Object.keys(aj).sort().join() === "nome,status", JSON.stringify(aj));
    const conc = await page.request.post(`${SBU}/rest/v1/rpc/maptec_convite_concluir`, { headers: H, data: { p_token: randomUUID(), p_dados: { nome: "TESTE AUTOMATIZADO", uf: "GO", cidade: "Goiânia", segmento_principal: "Mão de obra", aceite: true } } });
    ok(`[${nome}] função concluir com token inválido é recusada`, !conc.ok() && /Convite inválido/.test((await conc.json()).message || ""), `status ${conc.status()}`);
    // convidado sem LGPD nunca aparece: a chave pública não lê convites, profissionais nem pessoas
    for (const t of ["maptec_convites", "maptec_profissionais", "maptec_pessoas"]) {
      const r = await page.request.get(`${SBU}/rest/v1/${t}?select=*&limit=5`, { headers: H });
      const linhas = r.ok() ? await r.json() : [];
      ok(`[${nome}] chave pública não lê ${t}`, linhas.length === 0, `status ${r.status()}`);
    }
    const busca = await page.request.post(`${SBU}/rest/v1/rpc/maptec_buscar_empresas`, { headers: H, data: { p_q: "TESTE CONVITE" } });
    ok(`[${nome}] busca pública não devolve convidados`, !busca.ok() || !JSON.stringify(await busca.json()).includes("convite"), `status ${busca.status()}`);
    await ctx.close();
  }

  // ---- 2) convite válido (simulado): boas-vindas, LGPD obrigatório, envio ----
  {
    const ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
    const est = { chamadas: [], abrir: { nome: "Maria Teste da Silva", status: "aceito" }, concluir: { status: 200, json: { nome: "Maria Teste da Silva", status: "lgpd_ok" } } };
    await simular(ctx, est);
    const page = await ctx.newPage(); olha(page);
    await page.goto(`${BASE}/convite/${TOKEN}`, { waitUntil: "networkidle" });
    await page.waitForSelector("#fConv:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok(`[${nome}] abrir é chamado uma vez com o token do link`, est.chamadas.length === 1 && est.chamadas[0].f === "maptec_convite_abrir" && est.chamadas[0].corpo.p_token === TOKEN);
    ok(`[${nome}] boas-vindas com o nome pré-preenchido`, (await page.inputValue("#cNome")) === "Maria Teste da Silva" && /Maria!/.test(await page.textContent("#ola")));
    const termos = await page.textContent("#termos");
    ok(`[${nome}] texto dos termos atuais na tela`, /7\. Dados pessoais \(LGPD\)/.test(termos) && /não intermedeia pagamentos/.test(termos) && !termos.includes("TERMOS"), `${termos.length} caracteres`);
    ok(`[${nome}] 27 estados + "EX (exterior)" e 10 segmentos`, (await page.$$("#cUF option")).length === 29 && (await page.$$("#cSeg option")).length === 11);
    ok(`[${nome}] sem rolagem horizontal (convite)`, await semRolagem(page));
    await page.screenshot({ path: `${PRINTS}/convite-${nome}-boas-vindas.png`, fullPage: true });
    // sem dados e sem aceite não envia
    await page.click("#cBtn");
    ok(`[${nome}] sem estado não envia`, /estado/.test(await page.textContent("#cErr")) && est.chamadas.length === 1);
    await page.selectOption("#cUF", "GO"); await page.fill("#cCid", "Goiânia"); await page.selectOption("#cSeg", "Mão de obra");
    await page.click("#cBtn");
    ok(`[${nome}] sem marcar o aceite LGPD não envia`, /aceita os termos/.test(await page.textContent("#cErr")) && est.chamadas.length === 1 && (await page.isVisible("#fConv")));
    await page.check("#cAceite");
    await page.click("#cBtn");
    await page.waitForSelector("#sFeito:not([hidden])", { timeout: 10000 }).catch(() => {});
    const env = est.chamadas[1]?.corpo;
    ok(`[${nome}] concluir recebe token + nome, UF, cidade, segmento e aceite`, est.chamadas.length === 2 && env.p_token === TOKEN && env.p_dados.nome === "Maria Teste da Silva" && env.p_dados.uf === "GO" && env.p_dados.cidade === "Goiânia" && env.p_dados.segmento_principal === "Mão de obra" && env.p_dados.aceite === true, JSON.stringify(env?.p_dados));
    ok(`[${nome}] tela "cadastro confirmado"`, /confirmado/.test(await page.textContent("#feitoT")) && !(await page.isVisible("#fConv")));
    await page.screenshot({ path: `${PRINTS}/convite-${nome}-confirmado.png` });
    await ctx.close();
  }

  // ---- 3) convite já concluído (simulado) ----
  {
    const ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
    const est = { chamadas: [], abrir: { nome: "Maria Teste da Silva", status: "lgpd_ok" }, concluir: { status: 400, json: { code: "P0001", message: "Este convite já foi concluído" } } };
    await simular(ctx, est);
    const page = await ctx.newPage(); olha(page);
    await page.goto(`${BASE}/convite/${TOKEN}`, { waitUntil: "networkidle" });
    await page.waitForSelector("#sFeito:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok(`[${nome}] convite já concluído → avisa e não mostra formulário`, /já foi concluído/.test(await page.textContent("#feitoT")) && !(await page.isVisible("#fConv")) && est.chamadas.length === 1);
    await page.screenshot({ path: `${PRINTS}/convite-${nome}-ja-concluido.png` });
    // formulário aberto em duas abas: a segunda recebe a recusa do banco
    est.abrir = { nome: "Maria Teste da Silva", status: "aceito" };
    await page.goto(`${BASE}/convite/${TOKEN}`, { waitUntil: "networkidle" });
    await page.waitForSelector("#fConv:not([hidden])", { timeout: 20000 }).catch(() => {});
    await page.selectOption("#cUF", "EX"); await page.fill("#cCid", "Lisboa"); await page.selectOption("#cSeg", "Capacitação"); await page.check("#cAceite");
    await page.click("#cBtn");
    await page.waitForSelector("#sFeito:not([hidden])", { timeout: 10000 }).catch(() => {});
    ok(`[${nome}] enviar de novo um convite concluído → "já foi concluído"`, /já foi concluído/.test(await page.textContent("#feitoT")) && !(await page.isVisible("#fConv")));
    // convite recusado/descadastrado
    est.abrir = { nome: null, status: "descadastrado" };
    await page.goto(`${BASE}/convite/${TOKEN}`, { waitUntil: "networkidle" });
    await page.waitForSelector("#sInvalido:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok(`[${nome}] convite descadastrado → indisponível`, /indisponível/.test(await page.textContent("#invT")) && !(await page.isVisible("#fConv")));
    await ctx.close();
  }
  ok(`[${nome}] sem erros de script`, erros.length === 0, erros.slice(0, 3).join(" | "));
}

const browser = await chromium.launch();
try {
  await rodada(browser, "desktop", { viewport: { width: 1280, height: 900 } });
  await rodada(browser, "celular", { ...devices["Pixel 5"], viewport: { width: 390, height: 844 } });
} finally { await browser.close(); }
const f = R.filter((r) => !r.ok);
console.log(`\n${R.length - f.length}/${R.length} testes do convite passaram (${BASE}).`);
process.exit(f.length ? 1 : 0);
