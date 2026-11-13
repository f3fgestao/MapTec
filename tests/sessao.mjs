// Teste da SESSÃO do painel no celular (Playwright, emulando Pixel 7). Uso: node tests/sessao.mjs [URL]
// Supabase Auth simulado: confere que a sessão guardada é reaproveitada ao voltar para a aba, ao recarregar e ao reabrir.
import { chromium, devices } from "playwright";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const SBU = "https://nmzifhqivuhdfwlelmxp.supabase.co";
const CHAVE = "sb-nmzifhqivuhdfwlelmxp-auth-token";
const R = [];
const ok = (n, c, x = "") => { R.push(!!c); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const agora = () => Math.floor(Date.now() / 1000);
const jwt = (aal, exp) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "44444444-4444-4444-8444-444444444444", aud: "authenticated", role: "authenticated", aal, exp, iat: exp - 3600, session_id: "s1" })}.x`;
const USER = { id: "44444444-4444-4444-8444-444444444444", aud: "authenticated", role: "authenticated", email: "admin01@teste.invalid", factors: [{ id: "f1", factor_type: "totp", status: "verified" }], app_metadata: {}, user_metadata: { convidado: true, senha_definida: true } };
const sessao = (aal, exp) => ({ access_token: jwt(aal, exp), token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "rt-" + aal, user: USER });
const PERFIL = { nome: "TESTE", cargo: "Diretora Executiva", papel: "diretora", permissoes: ["geral", "filas"], ativo: true };

function rotas(ctx, e) {
  return ctx.route(`${SBU}/**`, async (route) => {
    const req = route.request(), u = new URL(req.url()), m = req.method(), p = u.pathname;
    const cors = { "access-control-allow-origin": "*" };
    if (m === "OPTIONS") return route.fulfill({ status: 204, headers: { ...cors, "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS" } });
    if (p === "/auth/v1/token") { e.tokens.push(u.searchParams.get("grant_type")); if (e.recusarRefresh) return route.fulfill({ status: 400, json: { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }, headers: cors }); e.nivel = e.nivel || "aal2"; return route.fulfill({ json: sessao(e.nivel, agora() + 3600), headers: cors }); }
    if (p === "/auth/v1/user") return route.fulfill({ json: USER, headers: cors });
    if (p === "/auth/v1/logout") { e.logouts++; return route.fulfill({ status: 204, headers: cors }); }
    if (p === "/auth/v1/factors") return route.fulfill({ json: [], headers: cors });
    if (p === "/rest/v1/rpc/maptec_meu_perfil") { if (e.rede) return route.abort("failed"); return route.fulfill({ json: { ...PERFIL, aal2: true }, headers: cors }); }
    if (p.startsWith("/rest/v1/rpc/")) return route.fulfill({ json: [], headers: cors });
    return route.fulfill({ json: [], headers: { ...cors, "content-range": "0-0/0" } });
  });
}

const browser = await chromium.launch();
const novo = async (e, aal, exp) => {
  const ctx = await browser.newContext({ ...devices["Pixel 7"], locale: "pt-BR" });
  await rotas(ctx, e);
  await ctx.addInitScript(([k, v, marca]) => { if (!localStorage.getItem(marca)) { localStorage.setItem(marca, "1"); if (v) localStorage.setItem(k, v); } }, [CHAVE, aal ? JSON.stringify(sessao(aal, exp)) : "", "teste_semeado"]);
  return ctx;
};
const dentro = (p) => p.locator("#app").isVisible();
const E = () => ({ tokens: [], logouts: 0, rede: false, recusarRefresh: false, nivel: "aal2" });

// 1) Sessão aal2 válida: abre direto no painel, sem senha nem código; recarrega e continua
{
  const e = E(), ctx = await novo(e, "aal2", agora() + 3000), p = await ctx.newPage();
  await p.goto(BASE + "/admin"); await p.waitForTimeout(1500);
  ok("sessão guardada abre direto no painel (sem login)", await dentro(p) && !(await p.locator("#login").isVisible()));
  await p.reload(); await p.waitForTimeout(1500);
  ok("recarregar continua logado", await dentro(p));
  // 2) trocar de aba por 2 min: relógio avança, o token vence; ao voltar deve renovar (refresh_token) e seguir logado
  await p.clock.install?.().catch(() => {});
  const nova = await ctx.newPage(); await nova.goto("about:blank");
  await p.evaluate(() => { const k = "sb-nmzifhqivuhdfwlelmxp-auth-token", s = JSON.parse(localStorage.getItem(k)); s.expires_at = Math.floor(Date.now() / 1000) - 120; localStorage.setItem(k, JSON.stringify(s)); });
  await p.bringToFront();
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await p.waitForTimeout(1500);
  ok("token vencido na volta: sem logout e ainda no painel", e.logouts === 0 && await dentro(p));
  await p.reload(); await p.waitForTimeout(2000);
  ok("token vencido + recarregar: renova com refresh_token e entra direto", e.tokens.includes("refresh_token") && await dentro(p) && !(await p.locator("#login").isVisible()), e.tokens.join(","));
  ok("storage ainda tem a sessão com chave estável", await p.evaluate((k) => !!localStorage.getItem(k), CHAVE));
  // fechar e abrir pelo atalho = novo contexto de página com o mesmo armazenamento
  const p2 = await ctx.newPage(); await p2.goto(BASE + "/admin"); await p2.waitForTimeout(1500);
  ok("fechar e abrir pelo atalho continua logado", await dentro(p2));
  await ctx.close();
}
// 3) Falha de rede ao carregar o perfil: não desloga, mostra "tentar de novo", e entra quando a rede volta
{
  const e = E(); e.rede = true; const ctx = await novo(e, "aal2", agora() + 3000), p = await ctx.newPage();
  await p.goto(BASE + "/admin"); await p.waitForTimeout(5000);
  ok("rede caindo no perfil: não faz signOut", e.logouts === 0 && await p.evaluate((k) => !!localStorage.getItem(k), CHAVE));
  ok("rede caindo: mostra aviso de conexão, não a tela de login", await p.locator("#recarregar").isVisible() && !(await p.locator("#login").isVisible()));
  e.rede = false; await p.click("#recarregarBtn"); await p.waitForTimeout(1500);
  ok("rede volta: um toque e entra no painel", await dentro(p));
  await ctx.close();
}
// 4) Refresh recusado de verdade (token revogado): aí sim vai ao login, sem entrar em loop de recarga
{
  const e = E(); e.recusarRefresh = true; const ctx = await novo(e, "aal2", agora() - 600), p = await ctx.newPage();
  await p.goto(BASE + "/admin"); await p.waitForTimeout(2500);
  ok("sessão revogada: mostra o login", await p.locator("#login").isVisible() && !(await dentro(p)));
  await ctx.close();
}
// 5) Sessão aal1 com TOTP verificado: pede só o código (nada de senha)
{
  const e = E(); e.nivel = "aal1"; const ctx = await novo(e, "aal1", agora() + 3000), p = await ctx.newPage();
  await p.goto(BASE + "/admin"); await p.waitForTimeout(1500);
  ok("aal1 + TOTP: aparece só o código do autenticador", await p.locator("#mfa").isVisible() && !(await p.locator("#login").isVisible()) && !(await dentro(p)));
  await ctx.close();
}
// 6) Sem sessão nenhuma: login
{
  const e = E(), ctx = await novo(e, null), p = await ctx.newPage();
  await p.goto(BASE + "/admin"); await p.waitForTimeout(1200);
  ok("sem sessão: tela de login", await p.locator("#login").isVisible());
  const man = await p.evaluate(async () => { const l = document.querySelector('link[rel=manifest]'); const r = await fetch(l.href); return { href: l.getAttribute("href"), j: await r.json() }; });
  ok("manifest do painel: standalone, start_url /admin, ícones", man.j.display === "standalone" && man.j.start_url === "/admin" && man.j.icons.some((i) => i.sizes === "512x512"), man.href);
  const ic = await p.evaluate(async () => (await fetch("/assets/marca/maptec-icone-192.png")).headers.get("content-type"));
  ok("ícone PNG servido", /image\/png/.test(ic), ic);
  await ctx.close();
}
await browser.close();
const f = R.filter((x) => !x).length;
console.log(`\n${R.length - f}/${R.length} verificações OK`);
process.exit(f ? 1 : 0);
