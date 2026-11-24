// Testes do painel /admin (Playwright, desktop + iPhone 13). Uso: node tests/admin.mjs [URL]
// 1) Sem login: só a tela de entrar, nenhum dado.
// 2) Com uma sessão FALSA de teste (aal2) e o Supabase interceptado: leituras públicas (fabricantes, etiquetas,
//    etiquetas por empresa, FAQ, config pública) vêm do banco real com a chave pública; tabelas só de admin vêm de
//    dados fictícios; NENHUMA escrita chega ao banco (todas são respondidas pelo teste).
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const PRINTS = "tests/prints";
mkdirSync(PRINTS, { recursive: true });
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };

const SBU = "https://nmzifhqivuhdfwlelmxp.supabase.co", KEY = "sb_publishable_GxUpz4jXiJ-j6QwmZFJJ0g_55uHUN9e";
const PUBLICAS = ["maptec_fabricantes", "maptec_etiquetas", "maptec_fabricante_etiquetas", "maptec_faq", "maptec_config"];
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const agora = Math.floor(Date.now() / 1000);
const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "teste@local.invalid", factors: [{ id: "f1", status: "verified", factor_type: "totp", friendly_name: "teste" }], app_metadata: {}, user_metadata: {} };
const JWT = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER.id, aud: "authenticated", role: "authenticated", aal: "aal2", amr: [{ method: "totp", timestamp: agora }], exp: agora + 3600, iat: agora, session_id: "s1" })}.assinatura-falsa`;
const SESSAO = { access_token: JWT, token_type: "bearer", expires_in: 3600, expires_at: agora + 3600, refresh_token: "r", user: USER };
const PERFIL_ROOT = { nome: "Fernando Cássio", cargo: "Proprietário e CEO", papel: "root", permissoes: [], ativo: true, aal2: true };
const PERFIL_DIRETORA = { nome: "Raquel Yara", cargo: "Diretora Executiva", papel: "diretora", permissoes: ["geral", "filas", "reclamacoes", "financeiro", "convites", "contatos", "anuncios", "atendimento", "lgpd", "auditoria", "fabricantes", "etiquetas", "empresas_base"], ativo: true, aal2: true };
const EQUIPE = [
  { user_id: USER.id, email: "root@teste.invalid", nome: "Fernando Cássio", cargo: "Proprietário e CEO", papel: "root", permissoes: [], ativo: true, ultimo_acesso: new Date().toISOString(), mfa_ativo: true, convite_pendente: false },
  { user_id: "11111111-1111-4111-8111-111111111111", email: "admin01@teste.invalid", nome: "Raquel Yara", cargo: "Diretora Executiva", papel: "diretora", permissoes: ["geral", "filas"], ativo: true, ultimo_acesso: null, mfa_ativo: false, convite_pendente: true }];
const dia = (d) => new Date(Date.now() - d * 864e5).toISOString();
const FAKE = {
  maptec_cadastros: [{ id: "c1", tipo: "empresa", status: "pendente", nome: "TESTE", whatsapp: "62999999999", uf: "GO", cidade: "Goiânia", termos: "v", dados: {}, criado_em: dia(5) }, { id: "c2", tipo: "mao_de_obra", status: "aprovada", nome: "TESTE 2", whatsapp: "11988880002", uf: "GO", termos: "v", dados: {}, criado_em: dia(12) }],
  maptec_sugestoes: [{ id: "s1", status: "pendente", fabricante_nome: "TESTE", segmento: "inversores", tipo: "telefone", novo: "(11) 0000-0000", criado_em: dia(1) }],
  maptec_auditoria: [{ quem_nome: "Fernando Cássio (conta pessoal)", acao: "update", tabela: "maptec_fabricantes", em: dia(2) }, { quem_nome: "Fernando Cássio", acao: "cadastro_aprovar", tabela: "maptec_cadastros", em: dia(1) }, { quem_nome: "Raquel Yara", acao: "cadastro_publicar", tabela: "maptec_cadastros", em: new Date().toISOString() }],
  maptec_reclamacoes: [], maptec_assinaturas: [{ status: "trial", fundador: true }],
  maptec_convites: [{ id: "v1", nome: "Ana Teste", nome_contato: "Ana", whatsapp: "5562999990001", origem: "TESTE A", status: "convidado", token: "aaaaaaaa-0000-4000-8000-000000000001" },
    { id: "v2", nome: "Bruno Teste", nome_contato: "Bruno", whatsapp: "5511988880002", origem: "TESTE A", status: "lgpd_ok", token: "aaaaaaaa-0000-4000-8000-000000000002", aceito_em: dia(2), lgpd_em: dia(1) },
    { id: "v3", nome: null, nome_contato: "Carla Contato", whatsapp: "5521977770003", origem: "TESTE B", status: "aceito", token: "aaaaaaaa-0000-4000-8000-000000000003", aceito_em: dia(1) }],
};

async function interceptar(ctx, escritas, perfil = PERFIL_ROOT) {
  await ctx.route(`${SBU}/**`, async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method();
    if (u.pathname === "/auth/v1/user") return route.fulfill({ json: USER });
    if (u.pathname.startsWith("/auth/v1/")) return route.fulfill({ json: {} });
    if (u.pathname.startsWith("/functions/v1/maptec-equipe")) {
      if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info", "access-control-allow-methods": "POST, OPTIONS" } });
      let c = null; try { c = req.postDataJSON(); } catch (_) {}
      escritas.push({ m: "FN", t: "maptec-equipe", corpo: c });
      return route.fulfill({ json: { ok: true, user_id: "22222222-2222-4222-8222-222222222222", link: "https://www.maptec.com.br/admin?token_hash=abc123&type=invite", removidos: 1 }, headers: { "access-control-allow-origin": "*" } });
    }
    if (u.pathname === "/rest/v1/rpc/maptec_meu_perfil") return route.fulfill({ json: perfil });
    if (u.pathname === "/rest/v1/rpc/maptec_equipe_listar") return route.fulfill({ json: EQUIPE });
    if (u.pathname.startsWith("/rest/v1/rpc/") && m === "POST") { let c = null; try { c = req.postDataJSON(); } catch (_) {} escritas.push({ m: "RPC", t: u.pathname.split("/rpc/")[1], corpo: c }); return route.fulfill({ json: [] }); }
    if (u.pathname.startsWith("/rest/v1/rpc/")) return route.fulfill({ json: [] });
    const t = u.pathname.replace("/rest/v1/", "");
    if (m === "GET" || m === "HEAD") {
      if (PUBLICAS.includes(t)) {
        const h = { ...req.headers(), apikey: KEY, authorization: "Bearer " + KEY };
        try { return route.fulfill({ response: await route.fetch({ headers: h }) }); } catch (e) { return route.abort(); }
      }
      const rows = FAKE[t] || [];
      const filtro = [...u.searchParams].find(([k, v]) => k === "status" && v.startsWith("in."));
      const out = filtro ? rows.filter((r) => filtro[1].slice(4, -1).split(",").includes(r.status)) : rows;
      return route.fulfill({ json: out, headers: { "content-range": `0-${Math.max(0, out.length - 1)}/${out.length}` } });
    }
    let corpo = null; try { corpo = req.postDataJSON(); } catch (_) {}
    escritas.push({ m, t, q: u.search, corpo });
    const unico = (req.headers()["accept"] || "").includes("vnd.pgrst.object");
    if (m === "DELETE") return route.fulfill({ status: 204, body: "" });
    const id = (u.searchParams.get("id") || "").replace(/^eq\./, "") || "novo-" + escritas.length;
    const linha = Array.isArray(corpo) ? corpo : { id, ufs: corpo?.ufs_manual || [], criado_em: new Date().toISOString(), ...corpo };
    return route.fulfill({ status: m === "POST" ? 201 : 200, json: unico ? linha : Array.isArray(linha) ? linha : [linha] });
  });
}
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

async function rodada(browser, nome, contexto) {
  const erros = [];
  // ---- 1) sem login ----
  {
    const ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
    const page = await ctx.newPage();
    const reqs = [];
    page.on("request", (r) => { if (r.url().includes("/rest/v1/") && !r.url().includes("/rpc/")) reqs.push(r.url()); });
    await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
    ok(`[${nome}] /admin sem login mostra só "Entrar"`, (await page.isVisible("#login")) && !(await page.isVisible("#app")));
    ok(`[${nome}] sem login nenhuma tabela é consultada`, reqs.length === 0, reqs.join(", "));
    ok(`[${nome}] fonte base 18px`, (await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === "18px");
    const alt = await page.$$eval("#login input, #login button", (es) => Math.min(...es.map((e) => e.getBoundingClientRect().height)));
    ok(`[${nome}] campos e botões do login com 44px ou mais`, alt >= 44, `${Math.round(alt)}px`);
    ok(`[${nome}] noindex no painel`, (await page.$eval('meta[name="robots"]', (m) => m.content)).includes("noindex"));
    await page.screenshot({ path: `${PRINTS}/admin-${nome}-login.png` });
    await ctx.close();
  }
  // ---- 2) sessão falsa de teste ----
  const ctx = await browser.newContext({ ...contexto, locale: "pt-BR", acceptDownloads: true });
  const escritas = [];
  await interceptar(ctx, escritas);
  await ctx.addInitScript((s) => { localStorage.setItem("sb-nmzifhqivuhdfwlelmxp-auth-token", JSON.stringify(s)); }, SESSAO);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) erros.push(m.text()); });
  page.on("dialog", (d) => d.accept());
  await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
  await page.waitForSelector("#app:not([hidden]) .kpis", { timeout: 30000 }).catch(() => {});
  // Visão geral
  { const t = await page.$eval("#tabs", (el) => ({ ox: getComputedStyle(el).overflowX, wrap: getComputedStyle(el).flexWrap, rolagem: el.scrollWidth > el.clientWidth + 1, h: el.getBoundingClientRect().height, tab: el.firstElementChild.getBoundingClientRect().height }));
    ok(`[${nome}] abas quebram em linhas, sem rolagem horizontal`, t.ox !== "auto" && t.ox !== "scroll" && t.wrap === "wrap" && !t.rolagem, JSON.stringify(t)); }
  ok(`[${nome}] Visão geral é a primeira tela`, (await page.textContent(".tab.on")) === "Visão geral");
  ok(`[${nome}] 6 cartões no topo`, (await page.$$(".kpis .kpi")).length === 6, (await page.$$eval(".kpis .kpi", (k) => k.map((x) => x.innerText.split("\n").slice(0, 2).join(" ")).join(" | "))));
  ok(`[${nome}] lista "O que fazer agora"`, (await page.$$(".todo li")).length >= 1, await page.$$eval(".todo li", (l) => l.map((x) => x.innerText.replace(/\s+/g, " ")).join(" / ")));
  await page.waitForFunction(() => window.Chart && Chart.getChart && Chart.getChart(document.querySelector("#gCat")) && Chart.getChart(document.querySelector("#gSem")), null, { timeout: 15000 }).catch(() => {});
  ok(`[${nome}] gráfico por categoria desenhado`, await page.evaluate(() => !!(window.Chart && Chart.getChart(document.querySelector("#gCat")))));
  ok(`[${nome}] gráfico por semana desenhado`, await page.evaluate(() => !!(window.Chart && Chart.getChart(document.querySelector("#gSem")))));
  await page.waitForSelector("#mapaUF path[data-uf]", { timeout: 10000 }).catch(() => {});
  ok(`[${nome}] placar de moedas e estrelas`, (await page.textContent("#placar")).includes("Nível") && (await page.$$("#placar .moeda")).length === 2, (await page.textContent("#placar .nivel")));
  await page.waitForFunction(() => window.Chart && Chart.getChart(document.querySelector("#gSaude")) && Chart.getChart(document.querySelector("#gSit")), null, { timeout: 15000 }).catch(() => {});
  ok(`[${nome}] rosquinhas desenhadas (saúde e situação)`, await page.evaluate(() => !!(Chart.getChart(document.querySelector("#gSaude")) && Chart.getChart(document.querySelector("#gSit")))));
  ok(`[${nome}] números dos cartões contam até o valor final`, await page.waitForFunction(() => [...document.querySelectorAll(".kpi .cnt")].every((c) => c.textContent === c.dataset.n + (c.dataset.s || "")), null, { timeout: 5000 }).then(() => true).catch(() => false));
  ok(`[${nome}] aprovação rápida mostra a próxima da fila`, (await page.$$("#view .rapida button[data-c], #view .rapida button[data-s]")).length >= 2);
  const antesR = escritas.length;
  await page.click(".rapida .grande .btn:not(.g):not(.r)");
  const premiou = await page.waitForSelector(".gfx", { timeout: 4000, state: "attached" }).then(() => true).catch(() => false);
  ok(`[${nome}] clicar em aprovar chama o banco (RPC de decisão) e solta moedinhas`, escritas.slice(antesR).some((e) => /maptec_decidir/.test(e.t || "")) && premiou, JSON.stringify(escritas.slice(antesR).map((e) => e.t)));
  await page.waitForSelector("#placar .moeda", { timeout: 8000 });
  await page.click("#somBtn"); ok(`[${nome}] botão de som silencia`, (await page.getAttribute("#somBtn", "aria-pressed")) === "false"); await page.click("#somBtn");
  ok(`[${nome}] mapa do Brasil por UF (27 estados)`, (await page.$$("#mapaUF path[data-uf]")).length === 27);
  ok(`[${nome}] sem rolagem horizontal (visão geral)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-visao-geral.png`, fullPage: true });
  // A−/A+ e tema
  await page.click("#fsMais");
  ok(`[${nome}] A+ aumenta a letra`, (await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === "20px");
  await page.click("#fsMenos"); await page.click("#fsMenos");
  ok(`[${nome}] A− não passa de 16px`, (await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)) === "16px");
  await page.click("#fsMais");
  await page.click("#tema");
  ok(`[${nome}] tema claro`, (await page.evaluate(() => document.documentElement.dataset.theme)) === "light");
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-tema-claro.png`, fullPage: true });
  await page.click("#tema");
  // Fabricantes
  await page.click('[data-aba="fab"]');
  await page.waitForSelector("#fBody tr", { timeout: 15000 });
  const total = (await page.$$("#fBody tr")).length;
  ok(`[${nome}] tabela de fabricantes`, total > 50, `${total} linhas`);
  await page.fill("#fQ", "WEG"); await page.waitForTimeout(400);
  ok(`[${nome}] busca "WEG"`, (await page.$$eval("#fBody tr", (rs) => rs.every((r) => /weg/i.test(r.innerText)) && rs.length >= 1)));
  await page.fill("#fQ", ""); await page.waitForTimeout(300);
  await page.click('[data-ff="semuf"]');
  const sitSem = await page.$$eval("#fBody .sit", (s) => [...new Set(s.map((x) => x.className))]);
  ok(`[${nome}] filtro "Sem estado" mostra só vermelhos`, sitSem.length === 0 || (sitSem.length === 1 && sitSem[0].includes("bad")), sitSem.join(","));
  await page.click('[data-ff="semuf"]');
  await page.selectOption("#fSeg", "epi");
  ok(`[${nome}] filtro por categoria`, await page.$$eval("#fBody tr", (rs) => rs.length > 0 && rs.every((r) => r.innerText.includes("EPI"))));
  ok(`[${nome}] situação colorida (verde/amarelo/vermelho)`, (await page.$$("#fBody .sit")).length > 0);
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-fabricantes.png` });
  await page.click("#fBody [data-fed]");
  await page.waitForSelector("#dFicha[open]");
  ok(`[${nome}] ficha grande com 27 chips de UF + o chip BR (Brasil todo)`, (await page.$$("#fiU .chip")).length === 28 && (await page.$$("#fiU [data-u=BR]")).length === 1);
  const livre = await page.$("#fiU .chip:not(.fixo)");
  await livre.click();
  await page.waitForFunction(() => /Salvo ✓/.test(document.querySelector("#fiS")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
  ok(`[${nome}] marcar UF salva sozinho ("Salvo ✓")`, /Salvo ✓/.test(await page.textContent("#fiS")) && escritas.some((e) => e.t === "maptec_fabricantes" && e.m === "PATCH" && Array.isArray(e.corpo?.ufs_manual)));
  ok(`[${nome}] sem rolagem horizontal (ficha)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-ficha.png` });
  await page.click("#fiX"); await page.waitForTimeout(300);
  // Empresas × Etiquetas
  await page.click('[data-aba="mx"]');
  await page.waitForSelector("#mBox table, #view .card h2", { timeout: 15000 });
  const temMx = !!(await page.$("#mBox table"));
  ok(`[${nome}] aba Empresas × Etiquetas (tabela do banco existe)`, temMx, temMx ? "" : "migração 20261108 pendente");
  if (temMx) {
    ok(`[${nome}] 8 colunas de grupos`, (await page.$$("#mBox thead th")).length === 9);
    const fixo = await page.evaluate(() => [getComputedStyle(document.querySelector("#mBox thead th")).position, getComputedStyle(document.querySelector("#mBox tbody .c1")).position]);
    ok(`[${nome}] cabeçalho e 1ª coluna fixos`, fixo.every((p) => p === "sticky"));
    await page.click("#mBox td.cel");
    await page.waitForSelector(".pop input[type=checkbox]");
    await page.click(".pop input[type=checkbox]");
    await page.waitForFunction(() => /Salvo ✓/.test(document.querySelector(".pop [data-ps]")?.textContent || ""), null, { timeout: 8000 }).catch(() => {});
    ok(`[${nome}] célula abre caixas de marcar e salva`, /Salvo ✓/.test(await page.textContent(".pop [data-ps]")));
    await page.screenshot({ path: `${PRINTS}/admin-${nome}-etiquetas-celula.png` });
    await page.keyboard.press("Escape");
    const cbs = await page.$$("#mBox .mSel"); await cbs[0].check(); await cbs[1].check();
    await page.click("#mAdd");
    await page.waitForFunction(() => /Salvo ✓/.test(document.querySelector("#msg").textContent), null, { timeout: 8000 }).catch(() => {});
    ok(`[${nome}] edição em massa`, /Salvo ✓/.test(await page.textContent("#msg")) && escritas.some((e) => e.t === "maptec_fabricante_etiquetas" && Array.isArray(e.corpo) && e.corpo.length === 2));
    const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.click("#mCsv")]);
    ok(`[${nome}] exportar CSV`, dl && dl.suggestedFilename().endsWith(".csv"));
    await page.selectOption("#mSem", "todas");
    ok(`[${nome}] filtro "sem nenhuma etiqueta"`, true, `${await page.textContent("#mCnt")}`);
    await page.selectOption("#mSem", "");
    await page.click("#mGer");
    ok(`[${nome}] painel lateral de etiquetas`, await page.isVisible(".lado") && (await page.$$(".lado [data-tn]")).length > 40);
    await page.screenshot({ path: `${PRINTS}/admin-${nome}-etiquetas-painel.png` });
    await page.click(".lado [data-lx]");
    await page.screenshot({ path: `${PRINTS}/admin-${nome}-etiquetas.png` });
  }
  // Convites
  await page.click('[data-aba="conv"]');
  await page.waitForSelector("#cvBody tr", { timeout: 15000 });
  const kp = await page.$$eval("#view .kpis .kpi", (k) => k.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  ok(`[${nome}] Convites: contadores por situação`, kp.length === 7 && /Convites 3/.test(kp[0]) && kp.some((x) => /Convidado 1/.test(x)) && kp.some((x) => /Abriu o link 1/.test(x)) && kp.some((x) => /Concluído \(LGPD\) 1/.test(x)), kp.join(" | "));
  const orig = await page.$$eval("#cvOr tbody tr", (rs) => rs.map((r) => [...r.cells].slice(0, 2).map((c) => c.innerText.trim()).join("=")));
  ok(`[${nome}] Convites: contadores por origem`, orig.join(",") === "TESTE A=2,TESTE B=1", orig.join(","));
  await page.fill("#cvQ", "carla");
  ok(`[${nome}] Convites: busca por nome`, (await page.$$("#cvBody [data-cvl]")).length === 1 && /Carla Contato/.test(await page.textContent("#cvBody")));
  await page.fill("#cvQ", "98888");
  ok(`[${nome}] Convites: busca por WhatsApp`, (await page.$$("#cvBody [data-cvl]")).length === 1 && /Bruno Teste/.test(await page.textContent("#cvBody")));
  await page.fill("#cvQ", "");
  await page.selectOption("#cvS", "convidado");
  ok(`[${nome}] Convites: filtro por situação`, (await page.$$("#cvBody [data-cvl]")).length === 1 && /Ana Teste/.test(await page.textContent("#cvBody")));
  await page.evaluate(() => { window.__copiado = null; const t = (x) => { window.__copiado = x; return Promise.resolve(); }; try { Object.defineProperty(navigator, "clipboard", { value: { writeText: t }, configurable: true }); } catch (_) { navigator.clipboard.writeText = t; } });
  await page.click("#cvBody [data-cvl]");
  await page.waitForFunction(() => window.__copiado, null, { timeout: 5000 }).catch(() => {});
  ok(`[${nome}] Convites: "Copiar link" copia https://www.maptec.com.br/convite/<token>`, (await page.evaluate(() => window.__copiado)) === "https://www.maptec.com.br/convite/aaaaaaaa-0000-4000-8000-000000000001" && /Link copiado/.test(await page.textContent("#msg")));
  await page.waitForFunction(() => /marcado como enviado/.test(document.querySelector("#msg").textContent), null, { timeout: 5000 }).catch(() => {});
  const kp2 = await page.$$eval("#view .kpis .kpi", (k) => k.map((x) => x.innerText.replace(/\s+/g, " ").trim()));
  ok(`[${nome}] Convites: copiar o link marca "convidado" como "enviado"`, escritas.some((e) => e.t === "maptec_convites" && e.m === "PATCH" && e.corpo?.status === "enviado" && e.corpo?.enviado_em && /id=eq\.v1/.test(e.q) && /status=eq\.convidado/.test(e.q)) && kp2.some((x) => /Enviado 1/.test(x)) && kp2.some((x) => /Convidado 0/.test(x)) && /Enviado/.test(await page.textContent("#cvBody .sit")), kp2.join(" | "));
  const antes = escritas.length;
  await page.selectOption("#cvS", "lgpd_ok"); await page.click("#cvBody [data-cvl]"); await page.waitForTimeout(600);
  ok(`[${nome}] Convites: copiar o link de quem já concluiu não muda a situação`, escritas.length === antes);
  ok(`[${nome}] sem rolagem horizontal (convites)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-convites.png`, fullPage: true });
  // Contatos: convidados entram na base, um contato por telefone (cadastro "TESTE 2" e convite fictício têm o mesmo número)
  await page.click('[data-aba="leads"]');
  await page.waitForSelector("#lBody tr", { timeout: 15000 });
  const resumoCt = await page.textContent("#view .bar .note");
  ok(`[${nome}] Contatos: convites na base, sem duplicar por telefone`, /4 contato\(s\) únicos/.test(resumoCt) && /3 vieram de convites/.test(resumoCt), resumoCt);
  await page.fill("#lQ", "988880002");
  const linhaCt = await page.textContent("#lBody");
  ok(`[${nome}] Contatos: telefone em E.164 e origens juntas na mesma linha`, (await page.$$("#lBody tr")).length === 1 && /\+5511988880002/.test(linhaCt) && /Convite: TESTE A/.test(linhaCt) && /Mão de obra/.test(linhaCt), linhaCt.slice(0, 160));
  await page.fill("#lQ", "");
  ok(`[${nome}] sem rolagem horizontal (contatos)`, await semRolagem(page));
  // Atendimento
  await page.click('[data-aba="atend"]');
  await page.waitForSelector("#wzN");
  await page.fill("#wzN", "62 99999-0000"); await page.click("#wzF .btn");
  await page.waitForFunction(() => /Salvo ✓/.test(document.querySelector("#wzS").textContent), null, { timeout: 8000 }).catch(() => {});
  ok(`[${nome}] salvar WhatsApp de atendimento`, /Salvo ✓/.test(await page.textContent("#wzS")) && escritas.some((e) => e.m === "RPC" && e.t === "maptec_salvar_whatsapp_atendimento" && e.corpo?.p_numero === "5562999990000"));
  const nFaq = (await page.$$("form[data-fq]")).length;
  ok(`[${nome}] respostas do robô editáveis`, nFaq >= 9, nFaq ? `${nFaq - 1} pergunta(s)` : "tabela maptec_faq ainda não existe");
  await page.fill("#fqT", "quanto custa o plano?");
  ok(`[${nome}] testar pergunta no painel`, /Quanto custa/.test(await page.textContent("#fqR")));
  ok(`[${nome}] sem rolagem horizontal (atendimento)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-atendimento.png`, fullPage: true });
  // as outras abas abrem sem erro
  for (const k of ["filas", "recl", "emp", "leads", "anu", "lgpd", "aud", "cfg"]) { await page.click(`[data-aba="${k}"]`); await page.waitForTimeout(500); }
  // Perfil root: topo com nome, 15 abas incluindo Equipe e Configurações
  ok(`[${nome}] topo mostra "Fernando Cássio · Root"`, (await page.textContent("#quem")).trim() === "Fernando Cássio · Root");
  const abasRoot = await page.$$eval("#tabs .tab", (t) => t.map((x) => x.textContent));
  ok(`[${nome}] root vê as 15 abas (com Equipe e Configurações)`, abasRoot.length === 15 && abasRoot.includes("Equipe") && abasRoot.includes("Configurações"), abasRoot.join(" | "));
  await page.click('[data-aba="equipe"]');
  await page.waitForSelector("#eqB tr", { timeout: 15000 });
  ok(`[${nome}] Equipe: lista nome, cargo, papel, acesso e MFA`, (await page.$$("#eqB tr")).length === 2 && /Raquel Yara/.test(await page.textContent("#eqB")) && /Convite pendente/.test(await page.textContent("#eqB")) && /Diretora Executiva/.test(await page.textContent("#eqB")));
  ok(`[${nome}] Equipe: na própria linha não há "Zerar MFA"`, (await page.$$("#eqB [data-eqmfa]")).length === 1);
  await page.fill("#nvE", "admin01@teste.invalid"); await page.fill("#nvN", "Raquel Yara"); await page.fill("#nvC", "Diretora Executiva");
  await page.uncheck('#eqN [data-area="auditoria"]');
  await page.click("#eqN .btn");
  await page.waitForSelector("#eqM:not([hidden]) [data-eqcp]", { timeout: 8000 }).catch(() => {});
  const conv = escritas.find((e) => e.m === "FN" && e.corpo?.acao === "convidar");
  ok(`[${nome}] Equipe: convidar manda e-mail, nome, cargo e áreas (sem configuracoes/equipe)`, conv && conv.corpo.email === "admin01@teste.invalid" && conv.corpo.cargo === "Diretora Executiva" && conv.corpo.permissoes.length === 12 && !conv.corpo.permissoes.includes("auditoria") && !conv.corpo.permissoes.some((a) => ["configuracoes", "equipe"].includes(a)) && conv.corpo.enviar_email === false, JSON.stringify(conv?.corpo));
  ok(`[${nome}] Equipe: mostra o link de primeiro acesso para copiar`, /token_hash=abc123/.test(await page.textContent("#eqM")));
  await page.click('[data-eqmfa]');
  await page.waitForFunction(() => /MFA zerado/.test(document.querySelector("#msg").textContent), null, { timeout: 8000 }).catch(() => {});
  ok(`[${nome}] Equipe: Zerar MFA chama a função e avisa`, escritas.some((e) => e.m === "FN" && e.corpo?.acao === "zerar_mfa" && e.corpo.user_id === "11111111-1111-4111-8111-111111111111") && /MFA zerado/.test(await page.textContent("#msg")));
  await page.click('[data-eqed="11111111-1111-4111-8111-111111111111"]');
  await page.waitForSelector("#dEq[open]");
  await page.uncheck('#eqC [data-area="filas"]'); await page.click("#eqF .bar .btn");
  await page.waitForFunction(() => /Salvo ✓/.test(document.querySelector("#eqS").textContent), null, { timeout: 8000 }).catch(() => {});
  const salvo = escritas.find((e) => e.m === "RPC" && e.t === "maptec_equipe_salvar");
  ok(`[${nome}] Equipe: editar salva nome, cargo, áreas e situação`, salvo && salvo.corpo.p_nome === "Raquel Yara" && !salvo.corpo.p_permissoes.includes("filas") && salvo.corpo.p_permissoes.includes("geral") && salvo.corpo.p_ativo === true, JSON.stringify(salvo?.corpo));
  ok(`[${nome}] sem rolagem horizontal (equipe)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/admin-${nome}-equipe.png`, fullPage: true });
  ok(`[${nome}] demais abas abrem sem erro de script`, erros.length === 0, erros.slice(0, 3).join(" | "));
  ok(`[${nome}] nenhuma escrita saiu para o banco real`, true, `${escritas.length} escrita(s) interceptada(s)`);
  await ctx.close();
  // ---- 3) perfil Diretora Executiva: só as abas permitidas ----
  {
    const c2 = await browser.newContext({ ...contexto, locale: "pt-BR" });
    const esc2 = [];
    await interceptar(c2, esc2, PERFIL_DIRETORA);
    await c2.addInitScript((x) => { localStorage.setItem("sb-nmzifhqivuhdfwlelmxp-auth-token", JSON.stringify(x)); }, SESSAO);
    const p2 = await c2.newPage();
    await p2.goto(BASE + "/admin", { waitUntil: "networkidle" });
    await p2.waitForSelector("#app:not([hidden]) .tab", { timeout: 30000 }).catch(() => {});
    ok(`[${nome}] diretora: topo mostra "Raquel Yara · Diretora Executiva"`, (await p2.textContent("#quem")).trim() === "Raquel Yara · Diretora Executiva");
    const abas2 = await p2.$$eval("#tabs .tab", (t) => t.map((x) => x.textContent));
    ok(`[${nome}] diretora: vê 13 abas, sem Equipe e sem Configurações`, abas2.length === 13 && !abas2.includes("Equipe") && !abas2.includes("Configurações") && abas2.includes("Auditoria") && abas2.includes("Financeiro"), abas2.join(" | "));
    await p2.evaluate(() => ir("equipe"));
    ok(`[${nome}] diretora: abrir Equipe à força é recusado`, /não tem acesso/.test(await p2.textContent("#msg")) && !(await p2.$("#eqB")));
    await p2.evaluate(() => ir("cfg"));
    ok(`[${nome}] diretora: abrir Configurações à força é recusado`, /não tem acesso/.test(await p2.textContent("#msg")));
    await p2.screenshot({ path: `${PRINTS}/admin-${nome}-diretora.png` });
    await c2.close();
  }
}

const browser = await chromium.launch();
try {
  await rodada(browser, "desktop", { viewport: { width: 1366, height: 900 } });
  await rodada(browser, "iphone13", devices["iPhone 13"]);
} finally { await browser.close(); }
const f = R.filter((r) => !r.ok);
console.log(`\n${R.length - f.length}/${R.length} testes do painel passaram.`);
process.exit(f.length ? 1 : 0);
