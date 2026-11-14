// Print da tela "Localizar empresa" no site publicado (computador e iPhone).
import { chromium, devices } from "playwright";
const BASE = process.argv[2] || "https://www.maptec.app.br";
const b = await chromium.launch();
for (const [n, c] of [["desktop", { viewport: { width: 1366, height: 900 } }], ["iphone", devices["iPhone 13"]]]) {
  const p = await (await b.newContext({ ...c, locale: "pt-BR" })).newPage();
  await p.goto(BASE + "/", { waitUntil: "networkidle" });
  await p.click('#cats button:has-text("Localizar empresa")'); await p.waitForTimeout(1500);
  await p.selectOption("#uf", "SP"); await p.mouse.move(2, 2); await p.waitForSelector("#list .row", { timeout: 15000 }); await p.waitForTimeout(800);
  await p.locator("#list").scrollIntoViewIfNeeded();
  await p.evaluate(() => document.querySelector(".ctl").scrollIntoView());
  await p.waitForTimeout(500);
  await p.screenshot({ path: `tests/prints/localizar-empresa-${n}.png` });
}
await b.close();
