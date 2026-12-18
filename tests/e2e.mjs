// Testes de ponta a ponta do MapTec (Playwright). Uso: node tests/e2e.mjs [URL] [--enviar]
// Sem --enviar só confere telas; com --enviar também envia formulários de teste (nome "TESTE AUTOMATIZADO").
import { chromium, devices } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const ENVIAR = process.argv.includes("--enviar");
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

  if (ENVIAR && nome === "celular") { // envia só na rodada do celular (limite de envios por IP). ATENÇÃO 18/12: esta parte ainda usa as portas antigas (.door emp/tec/serv) e NÃO foi atualizada para a tela de 3 cartões; revisar antes de usar --enviar
    // Sugestão (fica pendente; mapa não muda)
    await page.click("#bSug");
    await page.selectOption("#xCat", "inv");
    await page.fill("#xFab", "Hoymiles"); await page.fill("#xVal", "(11) 3000-0000"); await page.fill("#xOld", "");
    await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000");
    await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
    await page.check("#dForm .aceite input[required]");
    await page.click("#dForm button[type=submit]");
    await page.waitForFunction(() => /Sugestão enviada/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] enviar sugestão de teste`, /Sugestão enviada/.test(await page.textContent("#msg")), (await page.textContent("#fErr")) || "");

    // Cadastro de empresa completo
    await page.click('#pEmp [data-form="empresa"]');
    await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000"); await page.fill("#xEmail", "teste@maptec.test");
    await page.fill("#xDoc", "11222333000181"); await page.locator("#xDoc").blur(); await page.waitForTimeout(1500);
    if (await page.isVisible("#xDocOk")) await page.click('[data-cnpj="nao"]');
    await page.fill("#xEmp", "Empresa Teste Automatizado");
    await page.fill("#xCep", "74000000"); await page.locator("#xCep").blur(); await page.waitForTimeout(1500);
    await page.fill("#xLog", "Rua Teste"); await page.fill("#xNum", "100"); await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
    await page.selectOption("#xPrin", { index: 1 });
    await page.check("#dForm .aceite input[required]");
    await page.click("#dForm button[type=submit]");
    await page.waitForFunction(() => /Cadastro recebido/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] enviar cadastro de empresa (CNPJ + CEP + termos)`, /Cadastro recebido/.test(await page.textContent("#msg")), (await page.textContent("#fErr")) || "");

    // Reclamação com prova anexada
    await page.click('[data-form="reclamar"]');
    await page.fill("#xFab", "Empresa Teste Automatizado"); await page.fill("#xCnpj", "11222333000181");
    await page.fill("#xTxt", "Teste automatizado do fluxo de reclamação: serviço contratado e não entregue no prazo combinado.");
    await page.setInputFiles("#xProvas", `${PRINTS}/prova.pdf`);
    await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000");
    await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
    for (const c of await page.$$("#dForm .aceite input[required]")) await c.check();
    await page.click("#dForm button[type=submit]");
    await page.waitForFunction(() => /protocolo/.test(document.querySelector("#msg").textContent), null, { timeout: 20000 }).catch(() => {});
    ok(`[${nome}] registrar reclamação com prova (armazenamento privado)`, /protocolo/.test(await page.textContent("#msg")), (await page.textContent("#msg")) || (await page.textContent("#fErr")));

    // Licenciado (pagamentos desligados = vaga garantida) e Minha assinatura
    await page.click('.door[data-d="tec"]');
    await page.click('#pTec [data-form="assinar"]');
    await page.selectOption("#xPlano", "licenciado_mensal");
    await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000"); await page.fill("#xEmail", "teste@maptec.test");
    await page.fill("#xDoc", "52998224725"); await page.fill("#xCep", "74000000"); await page.locator("#xCep").blur(); await page.waitForTimeout(1500);
    await page.fill("#xLog", "Rua Teste"); await page.fill("#xNum", "10"); await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
    await page.selectOption("#xPrin", { index: 1 });
    await page.check("#dForm .aceite input[required]");
    await page.click("#dForm button[type=submit]");
    await page.waitForFunction(() => /Cadastro recebido/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] cadastro Licenciado com CPF (pagamentos desligados)`, /Cadastro recebido/.test(await page.textContent("#msg")), (await page.textContent("#fErr")) || "");
    // Mão de obra (mesmo CPF e WhatsApp do Licenciado: tem de cair na mesma pessoa, sem duplicar)
    await page.click('#pTec [data-form="disp"]');
    await page.selectOption("#xCons", { label: "Sem conselho (eletricista)" });
    await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "(62) 99999-0000"); await page.fill("#xEmail", "teste@maptec.test");
    await page.fill("#xDoc", "529.982.247-25"); await page.fill("#xCep", "74000000"); await page.locator("#xCep").blur(); await page.waitForTimeout(1500);
    await page.fill("#xLog", "Rua Teste"); await page.fill("#xNum", "10"); await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
    await page.selectOption("#xPrin", { index: 1 });
    for (const c of await page.$$("#dForm .aceite input[required]")) await c.check();
    await page.click("#dForm button[type=submit]");
    await page.waitForFunction(() => /Conferimos seus documentos/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] enviar cadastro de mão de obra`, /Conferimos seus documentos/.test(await page.textContent("#msg")), (await page.textContent("#fErr")) || "");
    if (await page.isVisible("#dForm")) await page.click("#dForm [data-close]");

    // Quero anunciar
    await page.click('.door[data-d="emp"]');
    await page.click('#pEmp [data-form="anunciar"]');
    await page.fill("#xNome", "TESTE AUTOMATIZADO"); await page.fill("#xZap", "62999990000"); await page.fill("#xEmail", "teste@maptec.test");
    await page.fill("#xEmp", "Empresa Teste Automatizado"); await page.selectOption("#xUF", "GO"); await page.fill("#xCid", "Goiânia");
    await page.selectOption("#xPrin", { index: 1 });
    for (const c of await page.$$("#dForm .aceite input[required]")) await c.check();
    await page.click("#dForm button[type=submit]");
    await page.waitForFunction(() => /Você está na lista/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] enviar "Quero anunciar"`, /Você está na lista/.test(await page.textContent("#msg")), (await page.textContent("#fErr")) || "");
    if (await page.isVisible("#dForm")) await page.click("#dForm [data-close]");

    // Preciso de um serviço (pedido)
    await page.click('.door[data-d="serv"]');
    await page.fill("#sv1", "TESTE AUTOMATIZADO: pedido de serviço"); await page.fill("#sv7", "62999990000"); await page.fill("#sv6", "TESTE AUTOMATIZADO");
    await page.selectOption("#sv2u", "GO");
    await page.check("#fServ .aceite input[required]");
    await page.click("#fServ button[type=submit]");
    await page.waitForFunction(() => /Pedido registrado/.test(document.querySelector("#msg").textContent), null, { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] enviar pedido de serviço`, /Pedido registrado/.test(await page.textContent("#msg")), await page.textContent("#msg"));

    await page.goto(BASE + "/assinatura.html", { waitUntil: "networkidle" });
    await page.waitForSelector("#info:not([hidden])", { timeout: 15000 }).catch(() => {});
    ok(`[${nome}] Minha assinatura mostra o plano`, /Licenciado/.test((await page.textContent("#info")) || ""), ((await page.textContent("#info")) || "").slice(0, 120));
    ok(`[${nome}] sem rolagem horizontal (Minha assinatura)`, await semRolagem(page));
    await page.screenshot({ path: `${PRINTS}/${nome}-assinatura.png`, fullPage: true });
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
