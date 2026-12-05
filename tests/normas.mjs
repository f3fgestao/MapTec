// Teste da página /normas (computador 1280px e celular 390px). Só leitura: usa a função pública maptec_normas_publico.
// Uso: node tests/normas.mjs [URL]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
mkdirSync("tests/prints", { recursive: true });
const R = [];
const ok = (n, c, x = "") => { R.push(!!c); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };

const browser = await chromium.launch();
for (const [nome, largura, altura] of [["desktop", 1280, 900], ["celular", 390, 844]]) {
  const ctx = await browser.newContext({ viewport: { width: largura, height: altura }, locale: "pt-BR", serviceWorkers: "block" });
  const page = await ctx.newPage();
  const erros = [];
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  await page.goto(BASE + "/normas", { waitUntil: "networkidle" });
  await page.waitForSelector("#lista details", { timeout: 20000 }).catch(() => {});
  const total = await page.$$eval("#lista details", (d) => d.length);
  ok(`[${nome}] lista carrega do banco`, total >= 25, `${total} itens`);
  ok(`[${nome}] 5 grupos`, (await page.$$eval("#lista h2", (h) => h.length)) === 5);
  ok(`[${nome}] seção Profissionais com os 4 cards`, (await page.$$eval("#cft-crt, #tecnico-eletrotecnica, #trt, #trt-x-art", (d) => d.length)) === 4);
  await page.click('.chip[data-g="rt"]'); await page.click("#trt-x-art summary");
  ok(`[${nome}] TRT x ART tem a tabela e cabe na tela`, (await page.$$eval("#trt-x-art .cmp tbody tr", (r) => r.length)) === 5 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.querySelector("#trt-x-art .cmp").scrollWidth <= document.querySelector("#trt-x-art .cmpBox").clientWidth + 1));
  await page.locator("#trt-x-art").screenshot({ path: `tests/prints/profissionais-${nome}.png` });
  await page.click('.chip[data-g="todos"]');
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  ok(`[${nome}] logo e slogan no topo`, await page.isVisible(".mtBar .mkNome") && /O Network do Setor Elétrico/.test(await page.textContent(".mtBar")));
  { const cx = (s) => page.locator(s).boundingBox(); const i = await cx(".mtBar .mkIcone"), n = await cx(".mtBar .mkNome"), s = await cx(".mtBar .mtSlo");
    ok(`[${nome}] slogan embaixo do nome, alinhado, ao lado da flor da vida`, s.y >= n.y + n.height - 1 && Math.abs(s.x - n.x) <= 2 && s.x >= i.x + i.width + 6, `nome x=${n.x} slogan x=${s.x}`); }
  ok(`[${nome}] botão ✕ voltar visível`, await page.isVisible("a.mtX"));
  await page.screenshot({ path: `tests/prints/normas-${nome}.png` });
  await page.fill("#q", "NR-10");
  const achou = await page.$$eval("#lista details", (d) => d.length);
  ok(`[${nome}] busca "NR-10" filtra`, achou >= 1 && achou < total, `${achou} itens`);
  await page.click("#lista details summary");
  ok(`[${nome}] "+" abre a explicação`, /Objetivo e escopo/.test(await page.textContent("#lista details[open] .body")));
  await page.fill("#q", "");
  await page.click('.chip[data-g="abnt"]');
  ok(`[${nome}] filtro ABNT sem link do texto pago`, (await page.$$eval("#lista details", (d) => d.length)) > 0 && (await page.$$eval("#lista a.ler", (a) => a.length)) === 0);
  await page.click('.chip[data-g="lei"]');
  const links = await page.$$eval("#lista a.ler", (a) => a.map((x) => new URL(x.href).hostname));
  ok(`[${nome}] leis apontam para fonte oficial (gov.br)`, links.length > 0 && links.every((h) => /\.gov\.br$/.test(h)), [...new Set(links)].join(", "));
  await page.click('.chip[data-g="todos"]');
  const semAssunto = [];
  let somaOk = true;
  for (const a of ["fv", "bt", "mt", "ate", "seg", "rede", "mercado", "prof", "efi"]) {
    await page.click(`#assuntos [data-a="${a}"]`);
    const n = await page.$$eval("#lista details", (d) => d.length);
    if (!(n > 0 && n < total)) { somaOk = false; semAssunto.push(`${a}=${n}`); }
  }
  ok(`[${nome}] cada etiqueta de assunto filtra a lista`, somaOk, semAssunto.join(" "));
  await page.click('#assuntos [data-a="fv"]'); await page.click('.chip[data-g="nr"]');
  ok(`[${nome}] assunto combina com o tipo (Fotovoltaico + NR)`, (await page.$$eval("#lista details", (d) => d.map((x) => x.id).join(","))) === "nr-35");
  await page.click('#assuntos [data-a=""]'); await page.click('.chip[data-g="todos"]');
  const orfas = await page.evaluate(async () => {
    const vistos = new Set();
    for (const b of document.querySelectorAll('#assuntos [data-a]:not([data-a=""])')) {
      document.querySelector(`#assuntos [data-a="${b.dataset.a}"]`).click();
      document.querySelectorAll("#lista details").forEach((d) => vistos.add(d.id));
    }
    document.querySelector('#assuntos [data-a=""]').click();
    return [...document.querySelectorAll("#lista details")].map((d) => d.id).filter((i) => !vistos.has(i));
  });
  ok(`[${nome}] todo item tem pelo menos um assunto`, orfas.length === 0, orfas.join(","));
  await page.goto(BASE + "/normas?x=1#nr-10", { waitUntil: "networkidle" });
  ok(`[${nome}] link direto abre o item`, await page.waitForSelector("details#nr-10[open]", { timeout: 15000 }).then(() => true).catch(() => false));
  await page.mouse.wheel(0, 3000); await page.waitForTimeout(800);
  ok(`[${nome}] botão ir ao topo aparece`, await page.isVisible(".mtTopo.on"));
  { const f = await page.locator(".mtTopo.on").boundingBox(); ok(`[${nome}] flor da vida do lado direito`, f.x + f.width > largura - 40, `x=${f.x}`); }
  ok(`[${nome}] sem rolagem horizontal`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  ok(`[${nome}] sem erros no console`, erros.length === 0, erros.slice(0, 3).join(" | "));
  // ida e volta: chip da home abre /normas; "Perguntar ao Mapbot" volta para a home com o robô aberto
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.click("#cats [data-normas]").catch(() => {});
  await page.goBack().catch(() => {}); await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.mouse.wheel(0, 3000); await page.waitForTimeout(900);
  { const flores = await page.$$eval("#toTop, body > .mtTopo", (b) => b.filter((x) => x.getClientRects().length).map((x) => ({ id: x.id || x.className, x: x.getBoundingClientRect().right })));
    ok(`[${nome}] home: uma só flor da vida, à direita`, flores.length === 1 && flores[0].x > largura - 40, JSON.stringify(flores)); }
  await page.evaluate(() => scrollTo(0, 0));
  await page.click("#cats [data-normas]").catch(() => {});
  ok(`[${nome}] chip "Normas e Legislação" da home abre /normas`, await page.waitForURL(/\/normas/, { timeout: 10000 }).then(() => true).catch(() => false), page.url());
  await page.waitForSelector("#lista details", { timeout: 15000 }).catch(() => {});
  await page.click("#lista details summary").catch(() => {});
  await page.click("#lista details[open] a.bot").catch(() => {});
  ok(`[${nome}] "Perguntar ao Mapbot" abre o robô na home`, await page.waitForSelector("#bot:not([hidden])", { timeout: 15000 }).then(() => true).catch(() => false), page.url());
  await ctx.close();
}
await browser.close();
const f = R.filter((x) => !x).length;
console.log(f ? `\n${f} falha(s) de ${R.length}` : `\n${R.length}/${R.length} verificações OK`);
process.exit(f ? 1 : 0);
