// Teste do robô Mapbot com perguntas reais (lê o FAQ e os fabricantes do banco real). Uso: node tests/robo.mjs [URL]
import { chromium, devices } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
mkdirSync("tests/prints", { recursive: true });
let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };

// pergunta → trecho que a resposta precisa ter
const CASOS = [
  ["o que é o maptec?", /network da energia/i],
  ["para que serve isso", /network da energia/i],
  ["oi", /Mapbot/i],
  ["bom dia", /Mapbot/i],
  ["quanto custa", /Licenciado: R\$/],
  ["é grátis?", /grátis/i],
  ["sou eletricista como me cadastro", /Sou mão de obra/i],
  ["tenho uma empresa de energia solar", /Sou empresa ou fornecedor/i],
  ["quero anunciar", /anúncio|destaque/i],
  ["o que é NR-35", /altura/i],
  ["vocês vendem inversor?", /não vende/i],
  ["quero apagar meus dados", /LGPD/],
  ["como falo com vocês", /e-mail|WhatsApp/i],
  ["telefone da Growatt", /Growatt/],
  ["suporte weg", /WEG/i],
  ["preciso de um técnico", /Preciso de um serviço|deu match/i],
  ["que dia é hoje", /Não achei|WhatsApp|contato@maptec/i],
  ["obrigado", /Por nada/],
];

const browser = await chromium.launch();
for (const [nome, ctxo] of [["computador", { viewport: { width: 1280, height: 800 } }], ["celular", { ...devices["Pixel 7"] }]]) {
  const ctx = await browser.newContext({ ...ctxo, locale: "pt-BR" }), p = await ctx.newPage();
  const erros = []; p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  await p.waitForFunction(() => document.querySelectorAll("#fabs option").length > 3, null, { timeout: 30000 });
  await p.waitForSelector("#botBtn:not([hidden])", { timeout: 15000 });
  await p.click("#botBtn");
  const intro = await p.textContent("#botMsgs");
  ok(`[${nome}] abertura explica o que é o MapTec`, /network da energia/i.test(intro) && /setor elétrico/i.test(intro));
  ok(`[${nome}] só algumas perguntas em botão`, (await p.$$eval("#botQs button", (b) => b.length)) <= 7);
  if (nome === "computador") {
    for (const [q, re] of CASOS) {
      await p.fill("#botIn", q); await p.press("#botIn", "Enter");
      // 18/12/2026: perguntas sem regra vão à função maptec-mapbot e a resposta chega depois de "Pensando…"
      await p.waitForFunction(() => { const e = document.querySelectorAll("#botMsgs .ele"); return e.length && !/Pensando/.test(e[e.length - 1].textContent); }, null, { timeout: 15000 }).catch(() => {});
      const r = await p.$$eval("#botMsgs .ele", (e) => e[e.length - 1].textContent);
      ok(`"${q}"`, re.test(r), r.slice(0, 110).replace(/\s+/g, " "));
    }
  } else {
    await p.fill("#botIn", "telefone da Growatt"); await p.press("#botIn", "Enter");
    ok(`[celular] responde com telefone de fabricante`, /Growatt/.test(await p.$$eval("#botMsgs .ele", (e) => e[e.length - 1].textContent)));
    ok(`[celular] sem rolagem lateral`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  }
  const wz = await p.evaluate(() => ({ vis: !document.querySelector("#wz").hidden, href: document.querySelector("#wz").href }));
  ok(`[${nome}] botão de WhatsApp com o número`, wz.vis && /wa\.me\/5511917505036/.test(wz.href), wz.href);
  await p.screenshot({ path: `tests/prints/robo-${nome}.png` });
  ok(`[${nome}] sem erros de JavaScript`, erros.length === 0, erros.join("; "));
  await ctx.close();
}
await browser.close();
console.log(`\n${total - falhas}/${total} verificações OK`);
process.exit(falhas ? 1 : 0);
