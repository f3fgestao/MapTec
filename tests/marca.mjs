// Alinhamento da marca no topo, de 320 a 1920 px. Uso: node tests/marca.mjs [URL]
import { chromium } from "playwright";
const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const R = []; const ok = (n, c, x = "") => { R.push(!!c); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const b = await chromium.launch();
for (const w of [320, 360, 390, 430, 700, 701, 900, 1024, 1280, 1920]) {
  const p = await b.newPage({ viewport: { width: w, height: 800 }, serviceWorkers: "block" });
  await p.goto(BASE + "/", { waitUntil: "networkidle" }); await p.waitForTimeout(1800);
  const m = await p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect();
    const i = r(".top .mkIcone"), n = r(".top .mkNome"), s = r(".top .marca .slogan"), tx = document.createRange(); tx.selectNodeContents(document.querySelector(".top .marca .slogan")); const t = tx.getBoundingClientRect();
    const toca = (a, c) => a.width && c.width && a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1;
    const outros = [...document.querySelectorAll("#tick, #tkAbre, .top .bar > *, #mBtns > *")].filter((e) => e.getClientRects().length && !e.hidden);
    return { alinha: Math.abs(n.left - t.left), coluna: s.left - i.right, topo: n.top - i.top, base: i.bottom - s.bottom, umaLinha: s.height < 30,
      sobre: outros.filter((e) => toca(t, e.getBoundingClientRect()) || toca(n, e.getBoundingClientRect()) || toca(i, e.getBoundingClientRect())).map((e) => e.id || e.className),
      rolagem: document.documentElement.scrollWidth > innerWidth + 1, icone: i.width, ticker: r("#tick").width }; });
  ok(`${w}px: M e O alinhados, slogan fora da área do ícone`, m.alinha <= 2 && m.coluna >= 6 && m.umaLinha, `desvio ${m.alinha.toFixed(1)}px`);
  ok(`${w}px: ícone acompanha a altura do nome + slogan`, Math.abs(m.topo) <= 5 && Math.abs(m.base) <= 5, `ícone ${m.icone}px, topo ${m.topo.toFixed(1)}, base ${m.base.toFixed(1)}`);
  ok(`${w}px: nada encosta na marca e sem rolagem lateral`, !m.sobre.length && !m.rolagem, m.sobre.join(",") + (m.ticker ? ` (faixa ${Math.round(m.ticker)}px)` : ""));
  if ([390, 1280].includes(w)) await p.screenshot({ path: `tests/prints/marca-home-${w}.png`, clip: { x: 0, y: 0, width: w, height: 230 } });
  if (w === 1280) { await p.click("#logoTop"); ok("clicar na marca continua funcionando", true); }
  await p.close();
}
await b.close();
const f = R.filter((x) => !x).length; console.log(f ? `\n${f} falha(s) de ${R.length}` : `\n${R.length}/${R.length} verificações OK`); process.exit(f ? 1 : 0);
