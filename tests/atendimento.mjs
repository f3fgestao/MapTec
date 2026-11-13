// Testes do atendimento no site (botão de WhatsApp + robô Tira-dúvidas) e da busca por etiquetas.
// Uso: node tests/atendimento.mjs [URL]. Lê o banco real com a chave pública; o número de WhatsApp é simulado
// só dentro do navegador do teste (nada é gravado).
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const PRINTS = "tests/prints";
mkdirSync(PRINTS, { recursive: true });
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const espera = (p) => p.waitForFunction(() => document.querySelectorAll("#fabs option").length > 3, null, { timeout: 30000 });

async function rodada(browser, nome, contexto) {
  const erros = [];
  // 1) número real do banco (hoje vazio): botão não aparece
  let ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
  let page = await ctx.newPage();
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(BASE + "/", { waitUntil: "networkidle" }); await espera(page);
  const real = await page.evaluate(async () => { const { data } = await window.supabase.createClient(MAPTEC.url, MAPTEC.key).from("maptec_config").select("valor").eq("chave", "whatsapp_atendimento").maybeSingle(); return String(data?.valor || ""); });
  ok(`[${nome}] sem número, botão de WhatsApp escondido`, real.replace(/\D/g, "") ? true : !(await page.isVisible("#wz")), real ? "há número no banco" : "número vazio no banco");
  // busca por etiqueta
  const temEtq = await page.evaluate(async () => { const r = await window.supabase.createClient(MAPTEC.url, MAPTEC.key).from("maptec_fabricante_etiquetas").select("fabricante_id").limit(1); return !r.error; });
  ok(`[${nome}] tabela de etiquetas por empresa no banco`, temEtq, temEtq ? "" : "migração 20261108 pendente");
  if (temEtq) {
    await page.fill("#q", "instrumentos de medição"); await page.waitForTimeout(400);
    const n = await page.$$eval("#list .row", (r) => r.length);
    ok(`[${nome}] busca pelo nome da etiqueta acha fabricantes`, n > 0, `${n} resultado(s)`);
    await page.fill("#q", ""); await page.waitForTimeout(200);
  }
  await ctx.close();

  // 2) número simulado: botão aparece com wa.me e a mensagem certa; robô responde
  ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
  await ctx.route("**/rest/v1/maptec_config*", async (route) => {
    const res = await route.fetch(); const j = await res.json().catch(() => []);
    const lst = (Array.isArray(j) ? j : []).filter((x) => x.chave !== "whatsapp_atendimento").concat([{ chave: "whatsapp_atendimento", valor: "62999990000" }]);
    route.fulfill({ response: res, json: lst });
  });
  page = await ctx.newPage();
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto(BASE + "/", { waitUntil: "networkidle" }); await espera(page);
  await page.waitForSelector("#wz:not([hidden])", { timeout: 10000 }).catch(() => {});
  const href = await page.getAttribute("#wz", "href");
  ok(`[${nome}] com número, botão de WhatsApp aparece`, await page.isVisible("#wz"));
  ok(`[${nome}] link wa.me com "Olá, vim pelo MapTec"`, href === "https://wa.me/5562999990000?text=" + encodeURIComponent("Olá, vim pelo MapTec"), href);
  const temFaq = await page.isVisible("#botBtn");
  ok(`[${nome}] botão do robô Tira-dúvidas`, temFaq, temFaq ? "" : "tabela maptec_faq ainda não existe (migração pendente)");
  if (temFaq) {
    await page.click("#botBtn");
    ok(`[${nome}] robô abre com perguntas prontas`, (await page.$$("#botQs button")).length >= 5);
    const pergunta = async (t) => { await page.fill("#botIn", t); await page.press("#botIn", "Enter"); await page.waitForTimeout(150); return page.$eval("#botMsgs .ele:last-child", (e) => e.innerText); };
    const p = await pergunta("quanto custa?");
    ok(`[${nome}] preços`, /19,90/.test(p) && /199/.test(p) && /39,90/.test(p) && /399/.test(p) && /9,90/.test(p) && /30 dias/.test(p), p.slice(0, 80));
    ok(`[${nome}] como funciona`, /network da energia/i.test(await pergunta("como funciona o site")));
    ok(`[${nome}] deu match`, /match/i.test(await pergunta("o que é deu match")));
    ok(`[${nome}] cadastro e selo`, /selo/i.test(await pergunta("como ganho o selo de documentos")));
    const l = await pergunta("e a lgpd, meus dados?");
    ok(`[${nome}] LGPD (item 7 + e-mail)`, /item 7/.test(l) && /contato@maptec\.app\.br/.test(l));
    ok(`[${nome}] não intermediamos pagamento`, /não intermedeia pagamentos/i.test(await pergunta("vocês intermediam o pagamento?")));
    ok(`[${nome}] pergunta sem resposta oferece WhatsApp e e-mail`, /contato@maptec\.app\.br/.test(await pergunta("qual a previsão do tempo")));
    await page.screenshot({ path: `${PRINTS}/site-${nome}-robo.png` });
    await pergunta("quero sugerir um contato");
    await page.click("#botMsgs .ele:last-child [data-form]");
    ok(`[${nome}] botão da resposta abre o formulário de sugestão`, await page.isVisible("#fForm, dialog[open]"));
    await page.keyboard.press("Escape");
    await pergunta("quero reclamar de uma empresa").catch(() => {});
  }
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  ok(`[${nome}] sem rolagem horizontal com os botões`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/site-${nome}-whatsapp.png` });
  ok(`[${nome}] sem erros de script`, erros.length === 0, erros.slice(0, 3).join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
try {
  await rodada(browser, "desktop", { viewport: { width: 1366, height: 900 } });
  await rodada(browser, "iphone13", devices["iPhone 13"]);
} finally { await browser.close(); }
const f = R.filter((r) => !r.ok);
console.log(`\n${R.length - f.length}/${R.length} testes de atendimento passaram.`);
process.exit(f.length ? 1 : 0);
