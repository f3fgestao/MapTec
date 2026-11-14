import { chromium, devices } from "playwright";
const b = await chromium.launch();
for (const [n, c] of [["desktop", { viewport: { width: 1280, height: 800 } }], ["iphone", devices["iPhone 13"]]]) {
  const p = await (await b.newContext(c)).newPage();
  await p.goto("http://localhost:8788/", { waitUntil: "networkidle" });
  await p.waitForSelector("#botBtn:not([hidden])", { timeout: 8000 }).catch(() => {});
  await p.hover("#botBtn").catch(() => {}); await p.waitForTimeout(300);
  await p.screenshot({ path: `tests/prints/site-${n}-mapbot-dica.png` });
  await p.locator("footer").scrollIntoViewIfNeeded(); await p.waitForTimeout(200);
  await p.locator("footer").screenshot({ path: `tests/prints/site-${n}-rodape.png` });
}
await b.close();
