// Selos nos cards dos planos (computador e celular). Uso: node tests/selos.mjs [URL]
import { chromium } from "playwright";
const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const R = []; const ok = (n, c, x = "") => { R.push(!!c); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const b = await chromium.launch();
for (const [nome, w, h] of [["desktop", 1280, 900], ["tablet", 800, 1000], ["celular", 390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  if (!(await p.isVisible("#planBar"))) await p.click("#pbOn");
  await p.locator("#planBar").scrollIntoViewIfNeeded();
  await p.$$eval("img.pbSelo", (i) => i.forEach((x) => (x.loading = "eager")));
  await p.waitForFunction(() => [...document.querySelectorAll("#planBar img")].every((i) => i.complete), null, { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(500);
  const s = await p.$$eval("#planBar .pb", (c) => c.map((x) => { const i = x.querySelector("img.pbSelo"); return i ? [x.dataset.plano, i.getAttribute("src").split("selo-")[1], i.complete && i.naturalWidth > 0, i.getBoundingClientRect().width] : null; }));
  ok(`[${nome}] cada plano pago tem o seu selo carregado`, !s[0] && s.slice(1).map((x) => x && x[1] + x[2]).join() === "assinante.webptrue,membro.webptrue,fundador.webptrue", JSON.stringify(s));
  const l = await p.$$eval("#planBar .pbTopo", (t) => t.map((x) => { const s = x.querySelector(".pbSimb"), e = x.querySelector(".pbSelo"), a = s.getBoundingClientRect(), z = e.getBoundingClientRect(), c = x.parentElement.getBoundingClientRect(); return { ok: s.complete && s.naturalWidth > 0 && a.right <= z.left + 1 && c.right - z.right < 20 && a.left - c.left < 20, simb: Math.round(a.width), selo: Math.round(z.width) }; }));
  ok(`[${nome}] símbolo à esquerda e selo à direita nos 3 cards`, l.length === 3 && l.every((x) => x.ok), JSON.stringify(l));
  ok(`[${nome}] sem rolagem horizontal`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await p.locator("#planBar").screenshot({ path: `tests/prints/selos-${nome}.png` });
  await p.click('#planBar [data-plano="membro_mensal"] img'); await p.waitForTimeout(900);
  ok(`[${nome}] clicar no selo abre o plano`, await p.evaluate(() => !!document.querySelector("dialog[open]") || !!document.querySelector("#form:not([hidden])")));
  ok(`[${nome}] sem erros`, erros.length === 0, erros.join(" | "));
  await p.close();
}
await b.close();
const f = R.filter((x) => !x).length; console.log(f ? `\n${f} falha(s) de ${R.length}` : `\n${R.length}/${R.length} verificações OK`); process.exit(f ? 1 : 0);
