// Testes de ponta a ponta do MapTec (Playwright). Uso: node tests/e2e.mjs [URL] [--enviar]
// Sem --enviar só confere telas; com --enviar também envia formulários de teste (nome "TESTE AUTOMATIZADO").
// ENSAIO=1 node tests/e2e.mjs --enviar  => preenche os formulários sem enviar (seguro, nada é gravado).
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const ENVIAR = process.argv.includes("--enviar");
const ENSAIO = !!process.env.ENSAIO; // com --enviar: só preenche e confere, não envia nada (nada vai ao banco)
const PRINTS = "tests/prints";
mkdirSync(PRINTS, { recursive: true });
writeFileSync(`${PRINTS}/prova.pdf`, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const resultados = [];
const ok = (nome, cond, extra = "") => { resultados.push({ nome, ok: !!cond, extra }); console.log(`${cond ? "✔" : "✘"} ${nome}${extra ? " — " + extra : ""}`); };

async function acesos(page) { return page.$$eval("#map path.on", (ps) => [...new Set(ps.map((p) => p.dataset.uf))].sort()); }
async function semRolagem(page) { return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1); }
async function esperaDados(page) { await page.waitForFunction(() => document.querySelectorAll("#fabs option").length > 3, null, { timeout: 30000 }); }

async function rodada(browser, nome, contexto) {
  const ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
  const page = await ctx.newPage();
  const erros = [];
  page.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await esperaDados(page);
  ok(`[${nome}] título`, (await page.title()) === "MapTec – Network da energia");
  const { url: SBU, key: SBK } = await page.evaluate(() => window.MAPTEC);
  const H = { apikey: SBK, Authorization: "Bearer " + SBK };
  const direto = await page.request.get(`${SBU}/rest/v1/maptec_empresas?select=id&limit=5`, { headers: H });
  const diretoJ = direto.ok() ? await direto.json() : [];
  const curta = await page.request.post(`${SBU}/rest/v1/rpc/maptec_buscar_empresas`, { headers: H, data: { p_q: "a" } });
  const prot = { diretoStatus: direto.status(), diretoN: diretoJ.length, curtaN: curta.ok() ? (await curta.json()).length : -1 };
  ok(`[${nome}] proteção: leitura direta da tabela de empresas bloqueada`, prot.diretoN === 0, `status ${prot.diretoStatus}`);
  ok(`[${nome}] proteção: busca com 1 letra não devolve nada`, prot.curtaN === 0);
  ok(`[${nome}] proteção: empresas.json não é publicado`, !(await (await page.request.get(BASE + "/empresas.json")).text()).trim().startsWith("[{"));
  ok(`[${nome}] sem rolagem horizontal (início)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/${nome}-inicio.png`, fullPage: false });

  // Busca soberana: "WEG" acende só SC
  await page.evaluate(() => setCat("inv")); // 18/12: categorias agora ficam em grupos; setCat é a função do site
  await page.fill("#q", "WEG");
  await page.waitForTimeout(300);
  const a = await acesos(page);
  // WEG (inversores, solar) é de SC; "WEG Transformadores" é do RS; desde 16/11 o relé WEG é marca nacional (UF "BR" = Brasil todo), então a busca acende os 27 estados
  ok(`[${nome}] buscar "WEG" acende todos os estados (relé WEG é marca nacional) e inclui RS e SC`, a.length === 27 && a.includes("RS") && a.includes("SC"), `${a.length} estados`);
  await page.screenshot({ path: `${PRINTS}/${nome}-weg.png` });

  // Limpar + estado PR em Inversores
  await page.click("#clr");
  await page.evaluate(() => setCat("inv")); // 18/12: categorias agora ficam em grupos; setCat é a função do site
  await page.selectOption("#uf", "PR");
  await page.waitForTimeout(300);
  const linhas = await page.$$eval("#list .row", (rs) => rs.map((r) => [...r.querySelectorAll(".ufs span")].map((s) => s.textContent)));
  // desde 07/11 os fabricantes sem estado aparecem por último ("Estado não informado"); os que têm estado são todos de PR
  const primeiroSem = linhas.findIndex((u) => !u.includes("PR") && !u.includes("Brasil todo")); // "Brasil todo" = marca nacional (BR), aparece em qualquer estado
  ok(`[${nome}] escolher PR lista fabricantes de PR (e os sem estado por último)`, linhas.length > 0 && linhas.some((u) => u.includes("PR")) && (primeiroSem < 0 || linhas.slice(primeiroSem).every((u) => !u.some((x) => /^[A-Z]{2}$/.test(x)))), `${linhas.length} fabricante(s), ${primeiroSem < 0 ? 0 : linhas.length - primeiroSem} sem estado`);
  ok(`[${nome}] botões copiar/WhatsApp na lista`, (await page.$$("#list .cp")).length > 0);
  ok(`[${nome}] sem rolagem horizontal (lista)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/${nome}-pr.png` });

  // Cidade depende do estado
  await page.evaluate(() => setCat("empresa"));
  await page.selectOption("#uf", "GO");
  const cidades = await page.$$eval("#cid option", (os) => os.length);
  ok(`[${nome}] filtro Cidade carrega sem erro ao escolher Estado`, cidades >= 1, `${cidades - 1} cidades em GO`);
  await page.click("#clr");

  // Formulário de empresa: CNPJ (BrasilAPI) e CEP (ViaCEP)
  await page.evaluate(() => openForm("empresa")); // 18/12: as portas "emp/tec/serv" viraram 3 cartões; openForm abre o formulário direto
  await page.fill("#xDoc", "33000167000101");
  await page.locator("#xDoc").blur();
  await page.waitForSelector("#xDocOk:not([hidden])", { timeout: 20000 }).catch(() => {});
  const achou = await page.isVisible("#xDocOk");
  ok(`[${nome}] CNPJ consulta BrasilAPI e pergunta "É esta empresa?"`, achou, (await page.textContent("#xDocTxt")) || (await page.textContent("#xDocMsg")));
  if (achou) { await page.click('[data-cnpj="sim"]'); ok(`[${nome}] "Sim" preenche cidade/estado`, (await page.inputValue("#xCid")) !== "" && (await page.inputValue("#xUF")) !== ""); }
  await page.fill("#xCep", "01001000"); await page.locator("#xCep").blur();
  await page.waitForFunction(() => document.querySelector("#xLog").value !== "" && document.querySelector("#xUF").value === "SP", null, { timeout: 15000 }).catch(() => {});
  ok(`[${nome}] CEP preenche endereço (ViaCEP)`, (await page.inputValue("#xLog")).length > 3, await page.inputValue("#xLog"));
  await page.fill("#xDoc", "11111111111"); await page.locator("#xDoc").blur();
  ok(`[${nome}] CPF inválido é recusado`, /inválido/.test(await page.textContent("#xDocMsg")));
  ok(`[${nome}] sem rolagem horizontal (formulário)`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/${nome}-form-empresa.png`, fullPage: true });
  await page.click("#dForm [data-close]");

  if (ENVIAR && nome === "celular") { // envia só na rodada do celular (limite de envios por IP)
    // 18/12/2026: reescrito para a tela de 3 cartões. Formulários abrem por openForm(); o resultado aparece no aviso #msg
    // (flash) ou na janela #dOk (protocolo MT-...). ENSAIO=1 preenche tudo e confere os campos, mas NÃO clica em Enviar
    // (nada é gravado no banco nem dispara alerta/e-mail). SO=chave1,chave2 roda só esses fluxos: sug, empresa, denuncia, assinar, maodeobra, anunciar, pedido, minhaassinatura. Sem ENSAIO, grava dados "TESTE AUTOMATIZADO" no banco real.
    const rodar = (k) => !process.env.SO || process.env.SO.split(",").includes(k); // SO=rapido,... roda só esses fluxos (evita repetir envios)
    const abre = (f) => page.evaluate((f) => openForm(f), f);
    const aceita = async () => { for (const c of await page.$$("#dForm .aceite input[required]")) await c.check(); };
    const fecha = async () => { if (await page.isVisible("#dForm")) await page.click("#dForm [data-close]"); if (await page.isVisible("#dOk")) await page.click("#dOk [data-close]"); };
    const cep = async () => { await page.fill("#xCep", "74000000"); await page.locator("#xCep").blur(); await page.waitForTimeout(1500); };
    const end = async () => { await page.fill("#xLog", "Rua Teste"); await page.fill("#xNum", "100"); await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia"); };
    // Envia (ou, no ensaio, só confere que o formulário está pronto) e espera o texto no aviso #msg ou a janela #dOk
    const manda = async (rotulo, re, { ok_dialog = false, tempo = 15000 } = {}) => {
      if (ENSAIO) { ok(`[${nome}] (ensaio) ${rotulo}: formulário preenchido, sem enviar`, (await page.isVisible("#dForm button[type=submit]")) && !(await page.textContent("#fErr"))); await fecha(); return; }
      await page.click("#dForm button[type=submit]");
      await page.waitForTimeout(1500);
      if (/assinatura\.html/.test(page.url())) { // pagamentos ligados: o site leva à tela de pagamento
        ok(`[${nome}] ${rotulo}`, true, "seguiu para a tela de pagamento");
        await page.goto(BASE + "/", { waitUntil: "networkidle" }); await esperaDados(page); return;
      }
      await page.waitForFunction(([src, dlg]) => new RegExp(src).test(document.querySelector("#msg").textContent) || (dlg && document.querySelector("#dOk").open), [re.source, ok_dialog], { timeout: tempo }).catch(() => {});
      const txt = (await page.textContent("#msg")) || "";
      const dlg = ok_dialog && (await page.isVisible("#dOk"));
      ok(`[${nome}] ${rotulo}`, re.test(txt) || dlg, dlg ? "protocolo " + (await page.textContent("#okProt")) : txt || (await page.textContent("#fErr")) || "");
      await fecha();
    };

    // Sugestão de correção (fica pendente; mapa não muda)
    if (rodar("sug")) {
      await abre("sug");
      await page.selectOption("#xCat", "inv");
      await page.fill("#xFab", "Hoymiles"); await page.selectOption("#xCampo", "tel"); await page.fill("#xVal", "(11) 3000-0000"); await page.fill("#xOld", "");
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000");
      await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
      await aceita();
      await manda("enviar sugestão de teste", /Sugestão enviada/);
    }

    // Cadastro de empresa completo (CNPJ + CEP + termos)
    if (rodar("empresa")) {
      await abre("empresa");
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000"); await page.fill("#xEmail", "teste@maptec.test");
      await page.fill("#xDoc", "11222333000181"); await page.locator("#xDoc").blur(); await page.waitForTimeout(1500);
      if (await page.isVisible("#xDocOk")) await page.click('[data-cnpj="nao"]');
      await page.fill("#xEmp", "Empresa Teste Automatizado");
      await cep(); await end();
      await page.selectOption("#xPrin", { index: 1 });
      await aceita();
      await manda("enviar cadastro de empresa (CNPJ + CEP + termos)", /Cadastro recebido/, { ok_dialog: true });
    }

    // Denúncia com prova anexada
    if (rodar("denuncia")) {
      await abre("reclamar");
      await page.fill("#xFab", "Empresa Teste Automatizado"); await page.fill("#xCnpj", "11222333000181");
      await page.fill("#xTxt", "Teste automatizado do fluxo de denúncia: serviço contratado e não entregue no prazo combinado.");
      await page.setInputFiles("#xProvas", `${PRINTS}/prova.pdf`);
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000");
      await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
      await aceita();
      await manda("registrar denúncia com prova (armazenamento privado)", /protocolo/, { tempo: 25000 });
    }

    // Assinante (Licenciado). Com pagamentos ligados o site vai para a tela de pagamento; sem, mostra "Cadastro recebido"
    if (rodar("assinar")) {
      await abre("assinar");
      await page.evaluate(() => { document.querySelector("#xPlano").value = "licenciado_mensal"; }); // 18/12: o seletor de plano ficou escondido (a escolha vem dos botões de plano)
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000"); await page.fill("#xEmail", "teste@maptec.test");
      await page.fill("#xDoc", "52998224725"); await cep(); await end();
      await page.selectOption("#xPrin", { index: 1 });
      await aceita();
      await manda("cadastro Licenciado com CPF (recebido ou segue para pagamento)", /Cadastro recebido/);
    }

    // Mão de obra: cadastro rápido e cadastro completo (mesmo CPF e WhatsApp: cai na mesma pessoa, sem duplicar)
    if (rodar("maodeobra")) {
      await abre("rapido");
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "(62) 99999-0000"); await page.fill("#xEmail", "teste@maptec.test");
      await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
      await aceita();
      await manda("cadastro rápido de mão de obra", /Pronto! Você já está na busca/);
      await abre("disp");
      await page.selectOption("#xCons", { label: "Sem conselho (eletricista)" });
      await page.selectOption("#xProf", { label: "Eletricista" });
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "(62) 99999-0000"); await page.fill("#xEmail", "teste@maptec.test");
      await page.fill("#xDoc", "529.982.247-25"); await cep(); await end();
      await aceita();
      await manda("cadastro completo de mão de obra", /Cadastro recebido/, { ok_dialog: true });
    }

    // Quero anunciar
    if (rodar("anunciar")) {
      await abre("anunciar");
      await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000"); await page.fill("#xEmail", "teste@maptec.test");
      await page.fill("#xEmp", "Empresa Teste Automatizado"); await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
      await page.selectOption("#xPrin", { index: 1 });
      await aceita();
      await manda('enviar "Quero anunciar"', /Você está na lista/);
    }

    // Preciso de um serviço (pedido): o painel #pServ abre por openDoor("serv")
    if (rodar("pedido")) {
      await page.evaluate(() => openDoor("serv"));
      await page.fill("#sv1", "TESTE AUTOMATIZADO: pedido de serviço"); await page.fill("#sv7", "62999990000"); await page.fill("#sv6", "TESTE AUTOMATIZADO");
      await page.selectOption("#sv2u", "GO");
      await page.check("#fServ .aceite input[required]");
      if (ENSAIO) ok(`[${nome}] (ensaio) pedido de serviço: formulário preenchido, sem enviar`, await page.isVisible("#fServ button[type=submit]"));
      else {
        await page.click("#fServ button[type=submit]");
        await page.waitForFunction(() => /Pedido registrado/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
        ok(`[${nome}] enviar pedido de serviço`, /Pedido registrado/.test(await page.textContent("#msg")), await page.textContent("#msg"));
      }
    }

    if (!ENSAIO) {
    if (rodar("minhaassinatura")) {
        await page.goto(BASE + "/assinatura.html", { waitUntil: "networkidle" });
        await page.waitForSelector("#info:not([hidden])", { timeout: 15000 }).catch(() => {});
        ok(`[${nome}] Minha assinatura mostra o plano`, /Licenciado/.test((await page.textContent("#info")) || ""), ((await page.textContent("#info")) || "").slice(0, 120));
        ok(`[${nome}] sem rolagem horizontal (Minha assinatura)`, await semRolagem(page));
        await page.screenshot({ path: `${PRINTS}/${nome}-assinatura.png`, fullPage: true });
      }
    }

  }

  // Admin: tela de login, sem link no app público
  await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
  ok(`[${nome}] /admin abre o login do root`, await page.isVisible("#login"));
  await page.screenshot({ path: `${PRINTS}/${nome}-admin-login.png` });

  const relevantes = erros.filter((e) => !/favicon|ERR_BLOCKED_BY_CLIENT/.test(e));
  ok(`[${nome}] sem erros no console`, relevantes.length === 0, relevantes.slice(0, 3).join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
await rodada(browser, "desktop", { viewport: { width: 1280, height: 900 } });
await rodada(browser, "celular", { ...devices["Pixel 5"], viewport: { width: 390, height: 844 } });
await browser.close();
const falhas = resultados.filter((r) => !r.ok);
writeFileSync(`${PRINTS}/resultado.json`, JSON.stringify({ base: BASE, quando: new Date().toISOString(), resultados }, null, 1));
console.log(`\n${resultados.length - falhas.length}/${resultados.length} testes passaram (${BASE})`);
process.exit(falhas.length ? 1 : 0);
