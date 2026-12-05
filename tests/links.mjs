// Página /links e atalhos (computador e celular). Uso: node tests/links.mjs [URL]
import { chromium } from "playwright";
const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const R = []; const ok = (n, c, x = "") => { R.push(!!c); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const b = await chromium.launch();
for (const [nome, w, h] of [["desktop", 1280, 900], ["celular", 390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  const larg = () => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  ok(`[${nome}] home tem os 4 atalhos no topo`, (await p.$$eval("header .atalhos a", (a) => a.filter((x) => x.getClientRects().length).length)) === 4);
  ok(`[${nome}] home sem rolagem horizontal`, await larg());
  await p.screenshot({ path: `tests/prints/atalhos-home-${nome}.png` });
  await p.click('header .atalhos a[href="/links#distribuidoras"]'); await p.waitForURL(/\/links/); await p.waitForSelector("#distribuidoras a");
  ok(`[${nome}] atalho abre /links nas distribuidoras`, /#distribuidoras/.test(p.url()));
  ok(`[${nome}] 5 seções e logo no topo`, (await p.$$eval("#lista section", (s) => s.length)) === 5 && await p.isVisible(".mtBar .mkNome"));
  await p.selectOption("#uf", "GO");
  const go = await p.$$eval("#lista a b", (a) => a.map((x) => x.textContent));
  ok(`[${nome}] estado GO mostra CREA-GO, CRT-01 e Equatorial Goiás`, ["CREA-GO", "CRT-01", "Equatorial Goiás", "Chesp"].every((n) => go.includes(n)) && !go.includes("CREA-SP") && !go.includes("Cemig"), `${go.length} links`);
  const faltam = [];
  for (const u of await p.$$eval("#uf option", (o) => o.map((x) => x.value).filter(Boolean))) {
    await p.selectOption("#uf", u);
    const n = await p.$$eval("#crea a b, #cft a b, #distribuidoras a b", (a) => a.map((x) => x.textContent));
    if (!(n.includes("CREA-" + u) && n.some((x) => /^CRT-/.test(x)) && n.filter((x) => !/^(CREA|CRT|CONFEA|CAU|CFT|ANEEL|Resolu|Registro|Contatos)/.test(x)).length)) faltam.push(u);
  }
  ok(`[${nome}] os 27 estados têm CREA, CRT e distribuidora`, faltam.length === 0, faltam.join(" "));
  await p.selectOption("#uf", ""); await p.fill("#q", "validar");
  ok(`[${nome}] busca "validar" acha o TRT`, (await p.$$eval("#lista a b", (a) => a.map((x) => x.textContent))).includes("Validar um TRT"));
  await p.fill("#q", "");
  ok(`[${nome}] links externos abrem em outra aba`, await p.$$eval("#lista a", (a) => a.every((x) => x.target === "_blank" && x.rel.includes("noopener") && x.protocol === "https:")));
  ok(`[${nome}] /links sem rolagem horizontal`, await larg());
  await p.screenshot({ path: `tests/prints/links-${nome}.png` });
  await p.goto(BASE + "/normas#trt", { waitUntil: "networkidle" }); await p.waitForSelector("#trt[open] .lks a", { timeout: 15000 }).catch(() => {});
  ok(`[${nome}] tópico TRT tem links rápidos`, (await p.$$eval("#trt .lks a", (a) => a.length)) >= 4);
  ok(`[${nome}] os 4 tópicos de profissionais têm links`, await p.evaluate(() => ["cft-crt", "tecnico-eletrotecnica", "trt", "trt-x-art"].every((i) => document.querySelector(`#${i} .lks a`))));
  ok(`[${nome}] /normas com atalhos e sem rolagem horizontal`, (await p.$$eval("main .atalhos a", (a) => a.length)) === 4 && await larg());
  ok(`[${nome}] sem erros`, erros.length === 0, erros.join(" | "));
  await p.close();
}
await b.close();
const f = R.filter((x) => !x).length; console.log(f ? `\n${f} falha(s) de ${R.length}` : `\n${R.length}/${R.length} verificações OK`); process.exit(f ? 1 : 0);
