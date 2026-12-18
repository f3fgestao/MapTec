// Testes do PRIMEIRO ACESSO no painel (Playwright). Uso: node tests/primeiro-acesso.mjs [URL]
// As respostas do Supabase Auth são simuladas (nenhum usuário real, nenhuma escrita no banco), para testar a tela:
//   link do convite -> "Defina sua senha" -> ativação obrigatória do MFA (QR + código) -> painel só com as abas permitidas.
// A parte contra o Supabase real está em tests/equipe.mjs (precisa de um root de teste) e em supabase/tests/papeis.sql.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const SBU = "https://nmzifhqivuhdfwlelmxp.supabase.co";
mkdirSync("tests/prints", { recursive: true });
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const agora = () => Math.floor(Date.now() / 1000);
const jwt = (aal) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "33333333-3333-4333-8333-333333333333", aud: "authenticated", role: "authenticated", aal, amr: [{ method: aal === "aal2" ? "totp" : "otp", timestamp: agora() }], exp: agora() + 3600, iat: agora(), session_id: "s9" })}.assinatura-falsa`;
const PERFIL = { nome: "TESTE DIRETORA", cargo: "Diretora Executiva", papel: "diretora", permissoes: ["geral", "filas", "convites"], ativo: true };
const semRolagem = (p) => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

async function montar(browser, { verifyOk = true, perfil = PERFIL, senhaJaDefinida = false } = {}) {
  const e = { senha: senhaJaDefinida, nivel: "aal1", puts: [], codigos: [], verifies: [], perfil };
  const ctx = await browser.newContext({ locale: "pt-BR", viewport: { width: 1280, height: 900 } });
  const user = () => ({ id: "33333333-3333-4333-8333-333333333333", aud: "authenticated", role: "authenticated", email: "admin01@teste.invalid", factors: [], app_metadata: {}, user_metadata: { convidado: true, nome: "TESTE DIRETORA", ...(e.senha ? { senha_definida: true } : {}) } });
  const sessao = () => { const aal = e.nivel; return { access_token: jwt(aal), token_type: "bearer", expires_in: 3600, expires_at: agora() + 3600, refresh_token: "r" + aal, user: user() }; };
  await ctx.route(`${SBU}/**`, async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method(), p = u.pathname;
    let corpo = null; try { corpo = req.postDataJSON(); } catch (_) {}
    const cors = { "access-control-allow-origin": "*" };
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" } });
    if (p === "/auth/v1/verify") { e.verifies.push(corpo); return verifyOk ? route.fulfill({ json: sessao(), headers: cors }) : route.fulfill({ status: 403, json: { code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" }, headers: cors }); }
    if (p === "/auth/v1/user" && m === "GET") return route.fulfill({ json: user(), headers: cors });
    if (p === "/auth/v1/user" && m === "PUT") { e.puts.push(corpo); e.senha = true; return route.fulfill({ json: user(), headers: cors }); }
    if (p === "/auth/v1/factors" && m === "POST") return route.fulfill({ json: { id: "f1", type: "totp", friendly_name: corpo?.friendly_name, totp: { qr_code: "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>", secret: "JBSWY3DPEHPK3PXP", uri: "otpauth://totp/MapTec" } }, headers: cors });
    if (/\/auth\/v1\/factors\/f1\/challenge/.test(p)) return route.fulfill({ json: { id: "c1", expires_at: agora() + 300 }, headers: cors });
    if (/\/auth\/v1\/factors\/f1\/verify/.test(p)) { e.codigos.push(corpo?.code); if (corpo?.code === "123456") { e.nivel = "aal2"; return route.fulfill({ json: sessao(), headers: cors }); } return route.fulfill({ status: 400, json: { code: 400, error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" }, headers: cors }); }
    if (p.startsWith("/auth/v1/token")) return route.fulfill({ json: sessao(), headers: cors });
    if (p.startsWith("/auth/v1/")) return route.fulfill({ json: {}, headers: cors });
    if (p === "/rest/v1/rpc/maptec_meu_perfil") return route.fulfill({ json: e.perfil === null ? null : { ...e.perfil, aal2: e.nivel === "aal2" }, headers: cors });
    if (p.startsWith("/rest/v1/rpc/")) return route.fulfill({ json: [], headers: cors });
    return route.fulfill({ json: [], headers: { ...cors, "content-range": "0-0/0" } });
  });
  const page = await ctx.newPage();
  const erros = []; page.on("pageerror", (x) => erros.push(x.message)); page.on("console", (x) => { if (x.type() === "error" && !/Failed to load resource|favicon/.test(x.text())) erros.push(x.text()); });
  return { ctx, page, e, erros };
}

const browser = await chromium.launch();
try {
  // ---- 1) convite: senha -> MFA -> painel ----
  {
    const { ctx, page, e, erros } = await montar(browser);
    await page.goto(`${BASE}/admin?token_hash=hash-do-convite&type=invite`, { waitUntil: "networkidle" });
    await page.waitForSelector("#senha:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok("link do convite: o código é trocado por sessão e abre \"Defina sua senha\"", e.verifies.length === 1 && e.verifies[0].type === "invite" && e.verifies[0].token_hash === "hash-do-convite" && await page.isVisible("#senha"));
    ok("o login, o MFA e o painel continuam fechados", !(await page.isVisible("#login")) && !(await page.isVisible("#mfa")) && !(await page.isVisible("#app")));
    ok("o código do link sai do endereço do navegador", !/token_hash/.test(page.url()), page.url());
    ok("campo de e-mail escondido ajuda o gerenciador de senhas", (await page.inputValue("#snU")) === "admin01@teste.invalid");
    await page.screenshot({ path: "tests/prints/primeiro-acesso-senha.png" });
    await page.fill("#sn1", "curta1"); await page.fill("#sn2", "curta1"); await page.click("#senha .btn");
    ok("senha com menos de 10 caracteres é recusada (o campo exige 10 e nada é enviado)", !(await page.$eval("#sn1", (i) => i.checkValidity())) && e.puts.length === 0 && await page.isVisible("#senha"));
    await page.fill("#sn1", "");
    ok("indicador: vazio", /Digite a senha/.test(await page.textContent("#sForcaT")));
    await page.fill("#sn1", "abc"); ok("indicador: curta demais", /Curta demais/.test(await page.textContent("#sForcaT")));
    await page.fill("#sn1", "abcdefghijkl"); ok("indicador: fraca", /Fraca/.test(await page.textContent("#sForcaT")));
    await page.fill("#sn1", "Abcdefghij12"); ok("indicador: média ou boa", /Média|Boa/.test(await page.textContent("#sForcaT")));
    await page.fill("#sn1", "Moinho!Azul-7421-Serra"); ok("indicador: forte", /Forte/.test(await page.textContent("#sForcaT")));
    await page.fill("#sn2", "Moinho!Azul-7421-Serrx"); await page.click("#senha .btn");
    ok("senhas diferentes são recusadas", /não são iguais/.test(await page.textContent("#msg")) && e.puts.length === 0);
    await page.fill("#sn1", "admin01@teste.invalid"); await page.fill("#sn2", "admin01@teste.invalid"); await page.click("#senha .btn");
    ok("senha igual ao e-mail é recusada", /menos óbvia/.test(await page.textContent("#msg")) && e.puts.length === 0);
    await page.fill("#sn1", "Moinho!Azul-7421-Serra"); await page.fill("#sn2", "Moinho!Azul-7421-Serra"); await page.click("#senha .btn");
    await page.waitForSelector("#mfa:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok("senha salva (com a marca de que já foi definida) e o MFA vira obrigatório", e.puts.length === 1 && e.puts[0].password === "Moinho!Azul-7421-Serra" && e.puts[0].data?.senha_definida === true && await page.isVisible("#mfa") && await page.isVisible("#mfaQR") && !(await page.isVisible("#app")));
    ok("QR e chave do autenticador aparecem", (await page.getAttribute("#mfaImg", "src")).startsWith("data:image") && (await page.textContent("#mfaSec")).trim() === "JBSWY3DPEHPK3PXP");
    ok("a tela de senha some depois de salvar", !(await page.isVisible("#senha")));
    await page.screenshot({ path: "tests/prints/primeiro-acesso-mfa.png" });
    await page.fill("#mfaCod", "000000"); await page.click("#mfa .btn");
    await page.waitForFunction(() => /inválido/i.test(document.querySelector("#msg").textContent), null, { timeout: 8000 }).catch(() => {});
    ok("código de MFA errado: o painel não abre", /inválido/i.test(await page.textContent("#msg")) && !(await page.isVisible("#app")));
    await page.fill("#mfaCod", "123456"); await page.click("#mfa .btn");
    await page.waitForSelector("#app:not([hidden]) .tab", { timeout: 20000 }).catch(() => {});
    ok("código certo: o painel abre", await page.isVisible("#app") && !(await page.isVisible("#mfa")));
    ok("topo: nome e cargo", (await page.textContent("#quem")).trim() === "TESTE DIRETORA · Diretora Executiva");
    const abas = await page.$$eval("#tabs .tab", (t) => t.map((x) => x.textContent));
    // 18/12/2026: Monitor pertence à área "geral"; Mensagens e Aprender do robô pertencem à área "filas" (criadas depois do teste)
    ok("só as abas permitidas (áreas geral, filas e convites)", JSON.stringify(abas) === JSON.stringify(["Visão geral", "Monitor", "Filas", "Mensagens", "Aprender do robô", "Convites"]), abas.join(" | "));
    ok("sem rolagem horizontal", await semRolagem(page));
    await page.screenshot({ path: "tests/prints/primeiro-acesso-painel.png" });
    ok("sem erros de script", erros.length === 0, erros.slice(0, 2).join(" | "));
    await ctx.close();
  }
  // ---- 2) link vencido ou já usado ----
  {
    const { ctx, page, e } = await montar(browser, { verifyOk: false });
    await page.goto(`${BASE}/admin?token_hash=velho&type=invite`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => /inválido ou já usado/.test(document.querySelector("#msg").textContent), null, { timeout: 10000 }).catch(() => {});
    ok("link vencido ou já usado: avisa, mostra o login e não abre nada", /inválido ou já usado/.test(await page.textContent("#msg")) && await page.isVisible("#login") && !(await page.isVisible("#senha")) && !(await page.isVisible("#app")));
    ok("tipo de link desconhecido é ignorado (nenhuma chamada de verificação)", await (async () => { await page.goto(`${BASE}/admin?token_hash=x&type=signup`, { waitUntil: "networkidle" }); return e.verifies.length === 1; })());
    await ctx.close();
  }
  // ---- 3) recuperação de senha de quem já usa o painel ----
  {
    const { ctx, page, e } = await montar(browser, { senhaJaDefinida: true });
    await page.goto(`${BASE}/admin?token_hash=recup&type=recovery`, { waitUntil: "networkidle" });
    await page.waitForSelector("#senha:not([hidden])", { timeout: 20000 }).catch(() => {});
    ok("recuperação de senha também pede uma senha nova (mesmo com a conta já ativada)", e.verifies[0]?.type === "recovery" && await page.isVisible("#senha") && !(await page.isVisible("#app")));
    await ctx.close();
  }
  // ---- 4) conta sem acesso e conta desativada ----
  for (const [rotulo, perfil, texto] of [["conta sem cadastro na equipe", null, /não tem acesso à gestão/], ["conta desativada", { ...PERFIL, ativo: false }, /desativada/]]) {
    const { ctx, page } = await montar(browser, { perfil, senhaJaDefinida: true });
    await ctx.addInitScript(() => {});
    await page.goto(`${BASE}/admin?token_hash=ok&type=magiclink`, { waitUntil: "networkidle" });
    await page.waitForFunction((t) => new RegExp(t).test(document.querySelector("#msg").textContent), texto.source, { timeout: 10000 }).catch(() => {});
    ok(`${rotulo}: não entra no painel`, texto.test(await page.textContent("#msg")) && !(await page.isVisible("#app")) && !(await page.isVisible("#senha")));
    await ctx.close();
  }
  // ---- 5) tela de entrada: "Esqueci minha senha" ----
  {
    const { ctx, page } = await montar(browser);
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    ok("entrada: tem \"Esqueci minha senha\" e o botão tem 44px ou mais", await page.isVisible("#esqueci") && (await page.$eval("#esqueci", (b) => b.getBoundingClientRect().height)) >= 44);
    await page.click("#esqueci");
    ok("sem e-mail digitado, pede o e-mail", /Digite o seu e-mail/.test(await page.textContent("#msg")));
    await page.fill("#em", "admin01@teste.invalid"); await page.click("#esqueci");
    await page.waitForFunction(() => /Se este e-mail/.test(document.querySelector("#msg").textContent), null, { timeout: 8000 }).catch(() => {});
    ok("com e-mail: resposta neutra (não revela se a conta existe)", /Se este e-mail tiver acesso/.test(await page.textContent("#msg")));
    await page.screenshot({ path: "tests/prints/primeiro-acesso-entrada.png" });
    await ctx.close();
  }
} finally { await browser.close(); }
const f = R.filter((r) => !r.ok);
console.log(`\n${R.length - f.length}/${R.length} testes de primeiro acesso passaram.`);
process.exit(f.length ? 1 : 0);
