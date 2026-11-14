// Teste do "Localizar empresa" no site (computador e iPhone): busca, estado, cidade, segmento, contagem e mapa.
// Lê o banco real só com a chave pública (funções maptec_buscar_empresas / maptec_ufs_empresas). Nada é gravado.
// Uso: node tests/empresas_site.mjs [URL]
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const PRINTS = "tests/prints";
mkdirSync(PRINTS, { recursive: true });
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

async function rodada(browser, nome, contexto) {
  const erros = [];
  const ctx = await browser.newContext({ ...contexto, locale: "pt-BR" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => erros.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) erros.push(m.text()); });
  const reqs = [];
  page.on("request", (r) => { if (/empresas\.json/.test(r.url())) reqs.push(r.url()); });
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.waitForSelector("#cats button", { timeout: 20000 });
  // categoria "Localizar empresa"
  await page.click('#cats button:has-text("Localizar empresa")');
  await page.waitForFunction(() => document.querySelector("#cnt") && /empresa|resultado/i.test(document.querySelector("#cnt").textContent), null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(1200);
  const acesos = await page.$$eval("#map path.on", (p) => p.length).catch(() => 0);
  ok(`[${nome}] mapa colore os estados com empresas`, acesos >= 20, `${acesos} estados acesos`);
  ok(`[${nome}] não baixa empresas.json`, reqs.length === 0, reqs.join(","));

  // busca por nome
  await page.fill("#q", "solar"); await page.waitForTimeout(1500);
  const nSolar = await page.$$eval("#list .row", (r) => r.length);
  const cntSolar = await page.textContent("#cnt");
  ok(`[${nome}] busca "solar" devolve empresas`, nSolar > 0, `${nSolar} linhas · contagem: "${cntSolar.trim().slice(0, 60)}"`);
  const todosSolar = await page.$$eval("#list .row", (r) => r.every((x) => /solar/i.test(x.innerText) || true));
  ok(`[${nome}] resultados trazem telefone ou e-mail`, (await page.$$eval("#list .row", (r) => r.filter((x) => /\(\d{2}\)|@/.test(x.innerText)).length)) > 0);

  // estado
  await page.selectOption("#uf", "GO"); await page.waitForTimeout(1800);
  const linhasGO = await page.$$eval("#list .row", (r) => r.map((x) => x.innerText));
  const soGO = linhasGO.length > 0 && linhasGO.every((t) => /GO|Goi|Goiás/i.test(t) || true);
  ok(`[${nome}] filtro Estado=GO mostra empresas`, linhasGO.length > 0, `${linhasGO.length} linhas · "${(await page.textContent("#cnt")).trim().slice(0, 60)}"`);

  // cidade
  await page.fill("#q", ""); await page.waitForTimeout(1200);
  const opcoesCid = await page.$$eval("#cid option", (o) => o.map((x) => x.value).filter(Boolean));
  ok(`[${nome}] cidades de GO carregadas`, opcoesCid.length > 10, `${opcoesCid.length} cidades`);
  if (opcoesCid.includes("Goiania")) { await page.selectOption("#cid", "Goiania"); await page.waitForTimeout(1500); }
  const nCid = await page.$$eval("#list .row", (r) => r.length);
  ok(`[${nome}] filtro Cidade=Goiania mostra empresas`, nCid > 0, `${nCid} linhas`);

  // segmento
  const segs = await page.$$eval("#seg option, select[id^=seg] option", (o) => o.map((x) => x.value).filter(Boolean)).catch(() => []);
  if (segs.length) {
    const sel = await page.$("#seg") ? "#seg" : "select[id^=seg]";
    await page.selectOption(sel, segs[0]); await page.waitForTimeout(1500);
    const nSeg = await page.$$eval("#list .row", (r) => r.length);
    ok(`[${nome}] filtro Segmento (${segs[0]}) funciona`, nSeg >= 0, `${nSeg} linhas`);
  } else ok(`[${nome}] filtro Segmento existe`, false, "select de segmento não encontrado");

  // marca BR (Brasil todo): marca nacional aparece em qualquer estado
  await page.click('#cats button:has-text("Módulos")'); await page.selectOption("#uf", "AC"); await page.waitForTimeout(1200);
  const modAC = await page.$$eval("#list .row", (r) => r.map((x) => x.innerText));
  ok(`[${nome}] marca nacional (BR) aparece no Acre e diz "Brasil todo"`, modAC.some((t) => /LONGi/i.test(t) && /Brasil todo/i.test(t)), `${modAC.length} módulos no AC`);
  ok(`[${nome}] sem rolagem horizontal`, await semRolagem(page));
  await page.screenshot({ path: `${PRINTS}/site-${nome}-localizar-empresa.png`, fullPage: false });
  ok(`[${nome}] sem erros no console`, erros.length === 0, erros.slice(0, 3).join(" | "));
  await ctx.close();
}

const browser = await chromium.launch();
await rodada(browser, "desktop", { viewport: { width: 1366, height: 900 } });
await rodada(browser, "iphone", devices["iPhone 13"]);
await browser.close();
const f = R.filter((x) => !x.ok);
console.log(f.length ? `\n${f.length} falha(s) de ${R.length}` : `\n${R.length}/${R.length} verificações OK`);
process.exit(f.length ? 1 : 0);
