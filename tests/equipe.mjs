// Teste de ponta a ponta de papéis, permissões e primeiro acesso, contra o Supabase REAL.
// Uso: TEST_ROOT_EMAIL=... TEST_ROOT_PW=... node tests/equipe.mjs [URL do painel]
// Precisa de um root DE TESTE (usuário fictício criado só para este teste e apagado no fim: veja supabase/tests/equipe_fixture.sql).
// Fluxo coberto: root com MFA -> convida uma diretora (link) -> primeiro acesso no navegador (senha, MFA) ->
// só vê as abas permitidas -> chamadas diretas à API de config/equipe/financeiro são recusadas -> root edita, desativa,
// gera novo link e zera o MFA. Nada de pessoa real é usada; os e-mails são @maptec.test.
import { chromium } from "playwright";
import crypto from "node:crypto";

const BASE = (process.argv.find((a) => a.startsWith("http")) || "http://localhost:8788").replace(/\/$/, "");
const SBU = "https://nmzifhqivuhdfwlelmxp.supabase.co", KEY = "sb_publishable_GxUpz4jXiJ-j6QwmZFJJ0g_55uHUN9e";
const ROOT_EMAIL = process.env.TEST_ROOT_EMAIL, ROOT_PW = process.env.TEST_ROOT_PW;
if (!ROOT_EMAIL || !ROOT_PW) { console.error("Faltam TEST_ROOT_EMAIL e TEST_ROOT_PW."); process.exit(2); }
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };

// ---- TOTP (RFC 6238: SHA-1, 30 s, 6 dígitos), igual ao app autenticador ----
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32 = (s) => { let bits = ""; for (const c of s.replace(/=+$/, "").toUpperCase()) bits += B32.indexOf(c).toString(2).padStart(5, "0"); const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) o.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(o); };
const totp = (secret, t = Date.now()) => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(Math.floor(t / 30000))); const h = crypto.createHmac("sha1", b32(secret)).update(b).digest(); const o = h[19] & 15; return String((((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000).padStart(6, "0"); };
const novoCodigo = async (secret) => { const c = totp(secret); await new Promise((r) => setTimeout(r, 300)); return c; };

async function api(path, { method = "GET", token, body, headers = {} } = {}) {
  const r = await fetch(SBU + path, { method, headers: { apikey: KEY, "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch (_) {}
  return { status: r.status, ok: r.ok, j };
}
const rpc = (f, token, body = {}) => api(`/rest/v1/rpc/${f}`, { method: "POST", token, body });
const tabela = (t, token, q = "select=*&limit=50") => api(`/rest/v1/${t}?${q}`, { token });
const FN = (token, corpo) => api("/functions/v1/maptec-equipe", { method: "POST", token, body: corpo });
const login = async (email, pw) => { const r = await api("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password: pw } }); return r.ok ? r.j : null; };
async function mfaAtiva(token) { // cadastra um app autenticador e sobe a sessão para aal2
  const e = await api("/auth/v1/factors", { method: "POST", token, body: { factor_type: "totp", friendly_name: "teste " + Date.now() } });
  const ch = await api(`/auth/v1/factors/${e.j.id}/challenge`, { method: "POST", token });
  const v = await api(`/auth/v1/factors/${e.j.id}/verify`, { method: "POST", token, body: { challenge_id: ch.j.id, code: await novoCodigo(e.j.totp.secret) } });
  return { sessao: v.ok ? v.j : null, secret: e.j.totp.secret, fator: e.j.id };
}
async function aal2(email, pw, secret, fator) { // login de quem já tem MFA
  const s = await login(email, pw); if (!s) return null;
  const ch = await api(`/auth/v1/factors/${fator}/challenge`, { method: "POST", token: s.access_token });
  const v = await api(`/auth/v1/factors/${fator}/verify`, { method: "POST", token: s.access_token, body: { challenge_id: ch.j.id, code: await novoCodigo(secret) } });
  return v.ok ? v.j : null;
}
const negado = (r) => !r.ok && /42501|permission|policy|Sem permiss|row-level|403|401/i.test(JSON.stringify(r.j) + r.status);
const vazio = (r) => r.ok && Array.isArray(r.j) && r.j.length === 0;

const sufixo = crypto.randomBytes(3).toString("hex");
const DIR_EMAIL = `teste-diretora-${sufixo}@maptec.test`;
const DIR_PW = "Tst!" + crypto.randomBytes(9).toString("base64url") + "9z";

// ================= 1) ROOT sem MFA (aal1): ninguém entra =================
const s1 = await login(ROOT_EMAIL, ROOT_PW);
ok("root de teste entra com senha (aal1)", !!s1);
const t1 = s1?.access_token;
ok("aal1: maptec_sou_root e maptec_pode são falsos (sem MFA ninguém entra)", (await rpc("maptec_sou_root", t1)).j === false && (await rpc("maptec_pode", t1, { p_area: "geral" })).j === false);
ok("aal1: tabelas de gestão vêm vazias (cadastros, convites, auditoria)", vazio(await tabela("maptec_cadastros", t1)) && vazio(await tabela("maptec_convites", t1)) && vazio(await tabela("maptec_auditoria", t1)));
ok("aal1: listar equipe é recusado", negado(await rpc("maptec_equipe_listar", t1)));
ok("aal1: função de convite é recusada", (await FN(t1, { acao: "convidar", email: "x@maptec.test", nome: "Teste" })).status === 403);
const perfil1 = (await rpc("maptec_meu_perfil", t1)).j;
ok("aal1: o painel consegue ler o próprio perfil (nome e papel) para a tela de entrada", perfil1?.papel === "root" && perfil1?.aal2 === false, JSON.stringify(perfil1));

// ================= 2) ROOT com MFA (aal2) =================
const m = await mfaAtiva(t1);
const rootTok = m.sessao?.access_token;
ok("root ativa o app autenticador e sobe para aal2", !!rootTok);
ok("aal2: root pode tudo, inclusive configuracoes e equipe", (await rpc("maptec_sou_root", rootTok)).j === true && (await rpc("maptec_pode", rootTok, { p_area: "equipe" })).j === true && (await rpc("maptec_pode", rootTok, { p_area: "configuracoes" })).j === true && (await rpc("maptec_pode", rootTok, { p_area: "financeiro" })).j === true);
const cfgRoot = await tabela("maptec_config", rootTok, "select=chave,publico");
const cfgAnon = await tabela("maptec_config", null, "select=chave,publico");
ok("root lê as chaves privadas da configuração (o visitante não)", cfgRoot.j.some((x) => !x.publico) && cfgAnon.j.every((x) => x.publico), `${cfgRoot.j.length} chaves para o root, ${cfgAnon.j.length} para o visitante`);
const eqRoot = await rpc("maptec_equipe_listar", rootTok);
ok("root lista a equipe", eqRoot.ok && eqRoot.j.some((x) => x.email === ROOT_EMAIL && x.papel === "root"));
const prodRoot = await tabela("maptec_produtos", rootTok, "select=id&limit=3");
const audRoot = await tabela("maptec_auditoria", rootTok, "select=id&limit=3");

// ================= 3) ROOT convida a diretora (por link) =================
const permissoesIni = ["geral", "filas", "convites"];
const conv = await FN(rootTok, { acao: "convidar", email: DIR_EMAIL, nome: "TESTE DIRETORA", cargo: "Diretora Executiva", permissoes: permissoesIni, enviar_email: false });
ok("root convida por link (sem e-mail)", conv.ok && /token_hash=/.test(conv.j?.link || ""), conv.ok ? "" : JSON.stringify(conv.j));
const DIR_ID = conv.j?.user_id;
ok("convite com área proibida (configuracoes/equipe) é recusado", (await FN(rootTok, { acao: "convidar", email: `x-${sufixo}@maptec.test`, nome: "X Y", permissoes: ["configuracoes"] })).status === 400 && (await FN(rootTok, { acao: "convidar", email: `y-${sufixo}@maptec.test`, nome: "X Y", permissoes: ["equipe"] })).status === 400);
ok("convite repetido para o mesmo e-mail é recusado", (await FN(rootTok, { acao: "convidar", email: DIR_EMAIL, nome: "TESTE DIRETORA", permissoes: [] })).status === 400);
const antes = (await rpc("maptec_equipe_listar", rootTok)).j.find((x) => x.user_id === DIR_ID);
ok("na lista da equipe a convidada aparece com convite pendente e sem MFA", antes && antes.convite_pendente === true && antes.mfa_ativo === false && antes.papel === "diretora" && antes.ativo === true);
const linkConvite = conv.j.link.replace("https://www.maptec.app.br", BASE);

// ================= 4) Primeiro acesso no navegador =================
const nav = await chromium.launch();
const ctx = await nav.newContext({ locale: "pt-BR", viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const erros = []; page.on("pageerror", (e) => erros.push(e.message));
await page.goto(linkConvite, { waitUntil: "networkidle" });
await page.waitForSelector("#senha:not([hidden])", { timeout: 20000 }).catch(() => {});
ok("o link do convite abre direto na tela \"Defina sua senha\"", await page.isVisible("#senha") && !(await page.isVisible("#login")) && !(await page.isVisible("#app")));
ok("a barra do endereço não guarda mais o código do link", !/token_hash/.test(page.url()), page.url());
await page.fill("#sn1", "curta1"); await page.fill("#sn2", "curta1"); await page.click("#senha .btn");
ok("senha com menos de 10 caracteres é recusada", /pelo menos 10/.test(await page.textContent("#msg")) && await page.isVisible("#senha"));
await page.fill("#sn1", "abcdefghijkl");
const forcaFraca = await page.textContent("#sForcaT");
await page.fill("#sn1", DIR_PW);
ok("indicador de força muda (fraca → forte)", /Fraca/.test(forcaFraca) && /Forte|Boa/.test(await page.textContent("#sForcaT")), `${forcaFraca} → ${await page.textContent("#sForcaT")}`);
await page.fill("#sn2", DIR_PW + "x"); await page.click("#senha .btn");
ok("senhas diferentes são recusadas", /não são iguais/.test(await page.textContent("#msg")));
await page.fill("#sn2", DIR_PW); await page.click("#senha .btn");
await page.waitForSelector("#mfa:not([hidden])", { timeout: 20000 }).catch(() => {});
ok("depois da senha, o MFA é obrigatório (QR e chave)", await page.isVisible("#mfa") && await page.isVisible("#mfaQR") && !(await page.isVisible("#app")) && (await page.textContent("#mfaSec")).length >= 16);
ok("ainda sem MFA: o painel continua fechado e o banco não libera nada", !(await page.isVisible("#app")));
const segredoDir = (await page.textContent("#mfaSec")).trim();
await page.fill("#mfaCod", "000000"); await page.click("#mfa .btn");
await page.waitForTimeout(1200);
ok("código errado de MFA é recusado", /inválido/i.test(await page.textContent("#msg")) && !(await page.isVisible("#app")));
await page.fill("#mfaCod", await novoCodigo(segredoDir)); await page.click("#mfa .btn");
await page.waitForSelector("#app:not([hidden]) .tab", { timeout: 20000 }).catch(() => {});
ok("com o código certo o painel abre", await page.isVisible("#app"));
ok("topo: nome e cargo da diretora", (await page.textContent("#quem")).trim() === "TESTE DIRETORA · Diretora Executiva");
const abas = await page.$$eval("#tabs .tab", (t) => t.map((x) => x.textContent));
ok("ela vê só as abas permitidas (Visão geral, Filas, Convites)", JSON.stringify(abas) === JSON.stringify(["Visão geral", "Filas", "Convites"]), abas.join(" | "));
await page.click('[data-aba="filas"]'); await page.waitForTimeout(1500);
ok("a aba Filas carrega sem erro", !/Erro:/.test(await page.textContent("#view")));
await page.screenshot({ path: "tests/prints/equipe-diretora-painel.png" });
const guardado = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /auth-token/.test(x)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
const dirTok = guardado?.access_token;
ok("o primeiro acesso deixa a sessão em aal2", !!dirTok && JSON.parse(Buffer.from(dirTok.split(".")[1], "base64url").toString()).aal === "aal2");
// link já usado não vale de novo
const reuso = await api("/auth/v1/verify", { method: "POST", body: { type: "invite", token_hash: new URL(linkConvite).searchParams.get("token_hash") } });
ok("o mesmo link não funciona uma segunda vez", !reuso.ok, `status ${reuso.status}`);
// "Esqueci minha senha"
const pg2 = await (await nav.newContext({ locale: "pt-BR" })).newPage();
await pg2.goto(BASE + "/admin", { waitUntil: "networkidle" });
ok("tela de entrada tem o link \"Esqueci minha senha\"", await pg2.isVisible("#esqueci"));
await pg2.click("#esqueci");
ok("\"Esqueci minha senha\" sem e-mail pede o e-mail", /Digite o seu e-mail/.test(await pg2.textContent("#msg")));
await pg2.close();

// ================= 5) Diretora: chamadas diretas à API são recusadas =================
const pode = async (a) => (await rpc("maptec_pode", dirTok, { p_area: a })).j;
ok("diretora: pode filas, convites e geral", (await pode("filas")) === true && (await pode("convites")) === true && (await pode("geral")) === true);
ok("diretora: NÃO pode financeiro, auditoria, configuracoes nem equipe", (await pode("financeiro")) === false && (await pode("auditoria")) === false && (await pode("configuracoes")) === false && (await pode("equipe")) === false);
ok("diretora: root é falso", (await rpc("maptec_sou_root", dirTok)).j === false);
const cfgDir = await tabela("maptec_config", dirTok, "select=chave,publico");
ok("diretora: só lê configuração pública (nada de chaves privadas)", cfgDir.ok && cfgDir.j.every((x) => x.publico), `${cfgDir.j.length} chaves`);
const wr = await api("/rest/v1/maptec_config", { method: "POST", token: dirTok, headers: { Prefer: "resolution=merge-duplicates,return=representation" }, body: { chave: "FEATURE_PAGAMENTOS", valor: true, publico: true } });
const up = await api("/rest/v1/maptec_config?chave=eq.FEATURE_PAGAMENTOS", { method: "PATCH", token: dirTok, headers: { Prefer: "return=representation" }, body: { valor: true } });
const del = await api("/rest/v1/maptec_config?chave=eq.FEATURE_RECLAMACOES", { method: "DELETE", token: dirTok, headers: { Prefer: "return=representation" } });
ok("diretora: gravar, alterar ou apagar configuração é recusado", negado(wr) && (negado(up) || vazio(up)) && (negado(del) || vazio(del)), `${wr.status}/${up.status}/${del.status}`);
ok("diretora: listar equipe é recusado", negado(await rpc("maptec_equipe_listar", dirTok)));
ok("diretora: salvar equipe é recusado", negado(await rpc("maptec_equipe_salvar", dirTok, { p_user: DIR_ID, p_nome: "TESTE DIRETORA", p_cargo: "x", p_permissoes: ["financeiro"], p_ativo: true })));
const adm = await tabela("maptec_admins", dirTok, "select=user_id,papel,permissoes");
ok("diretora: na tabela de admins só enxerga a própria linha", adm.ok && adm.j.length === 1 && adm.j[0].user_id === DIR_ID);
const se = await api(`/rest/v1/maptec_admins?user_id=eq.${DIR_ID}`, { method: "PATCH", token: dirTok, headers: { Prefer: "return=representation" }, body: { papel: "root", permissoes: ["financeiro"] } });
const ins = await api("/rest/v1/maptec_admins", { method: "POST", token: dirTok, body: { user_id: DIR_ID, papel: "root" } });
ok("diretora: não consegue se promover a root nem se dar permissões", (negado(se) || vazio(se)) && !ins.ok);
ok("diretora: financeiro e auditoria vêm vazios (o root vê)", vazio(await tabela("maptec_produtos", dirTok, "select=id&limit=3")) && vazio(await tabela("maptec_auditoria", dirTok, "select=id&limit=3")) && (prodRoot.j.length > 0) && (audRoot.j.length > 0));
ok("diretora: não grava fabricantes (sem a área)", !(await api("/rest/v1/maptec_fabricantes", { method: "POST", token: dirTok, body: { segmento: "inversores", nome: "TESTE NAO PODE " + sufixo } })).ok);
ok("diretora: funções de decidir/importar fora das áreas dela são recusadas", negado(await rpc("maptec_importar_base", dirTok, { p_linhas: [] })) && negado(await rpc("maptec_decidir_empresas", dirTok, { p_ids: [], p_acao: "aprovar" })) && negado(await rpc("maptec_fin_resumo", dirTok, { p_mes: "2026-11-01" })) && negado(await rpc("maptec_salvar_whatsapp_atendimento", dirTok, { p_numero: "5562999990000" })));
ok("diretora: lê filas e convites (áreas dela)", (await tabela("maptec_cadastros", dirTok, "select=id&limit=1")).ok && (await tabela("maptec_convites", dirTok, "select=id&limit=1")).ok);
ok("diretora: as funções de equipe (convidar, zerar MFA, novo link) respondem 403", (await FN(dirTok, { acao: "convidar", email: `z-${sufixo}@maptec.test`, nome: "Z Z" })).status === 403 && (await FN(dirTok, { acao: "zerar_mfa", user_id: antes.user_id })).status === 403 && (await FN(dirTok, { acao: "novo_link", user_id: antes.user_id })).status === 403);
ok("sem login (só a chave pública) a função de equipe responde 401/403", [401, 403].includes((await FN(KEY, { acao: "convidar", email: "a@maptec.test", nome: "A A" })).status) && [401, 403].includes((await api("/functions/v1/maptec-equipe", { method: "POST", body: { acao: "convidar" } })).status));

// ================= 6) Root edita, desativa, novo link e zera MFA =================
const ed = await rpc("maptec_equipe_salvar", rootTok, { p_user: DIR_ID, p_nome: "TESTE DIRETORA", p_cargo: "Diretora Executiva", p_permissoes: ["geral", "filas", "convites", "financeiro"], p_ativo: true });
ok("root libera mais uma área e vale na hora", ed.ok && (await pode("financeiro")) === true);
ok("root não consegue liberar configuracoes/equipe pela API", negado(await rpc("maptec_equipe_salvar", rootTok, { p_user: DIR_ID, p_nome: "TESTE DIRETORA", p_cargo: "x", p_permissoes: ["equipe"], p_ativo: true })) && (await pode("equipe")) === false);
ok("a regra do banco também recusa permissões fora da lista", !(await api(`/rest/v1/maptec_admins?user_id=eq.${DIR_ID}`, { method: "PATCH", token: rootTok, body: { permissoes: ["configuracoes"] } })).ok);
await rpc("maptec_equipe_salvar", rootTok, { p_user: DIR_ID, p_nome: "TESTE DIRETORA", p_cargo: "Diretora Executiva", p_permissoes: ["geral", "filas", "convites"], p_ativo: false });
ok("desativar bloqueia na hora, mesmo com a sessão aberta", (await pode("geral")) === false && vazio(await tabela("maptec_cadastros", dirTok, "select=id&limit=1")) && (await rpc("maptec_meu_perfil", dirTok)).j?.ativo === false);
await rpc("maptec_equipe_salvar", rootTok, { p_user: DIR_ID, p_nome: "TESTE DIRETORA", p_cargo: "Diretora Executiva", p_permissoes: ["geral", "filas", "convites"], p_ativo: true });
ok("reativar devolve o acesso", (await pode("geral")) === true);
const proprio = (await rpc("maptec_equipe_listar", rootTok)).j.find((x) => x.email === ROOT_EMAIL);
await rpc("maptec_equipe_salvar", rootTok, { p_user: proprio.user_id, p_nome: "TESTE ROOT", p_cargo: "Teste", p_permissoes: [], p_ativo: false });
ok("root não consegue desativar a própria conta", (await rpc("maptec_sou_root", rootTok)).j === true);
const nl = await FN(rootTok, { acao: "novo_link", user_id: DIR_ID });
ok("root gera novo link (quem já entrou recebe link de recuperação)", nl.ok && /type=recovery/.test(nl.j.link || ""), JSON.stringify(nl.j));
const rec = await api("/auth/v1/verify", { method: "POST", body: { type: "recovery", token_hash: new URL(nl.j.link).searchParams.get("token_hash") } });
ok("o link de recuperação abre uma sessão (aal1, ainda sem acesso)", rec.ok && JSON.parse(Buffer.from(rec.j.access_token.split(".")[1], "base64url").toString()).aal === "aal1" && (await rpc("maptec_pode", rec.j.access_token, { p_area: "geral" })).j === false);
ok("root não zera o próprio MFA por essa tela", (await FN(rootTok, { acao: "zerar_mfa", user_id: proprio.user_id })).status === 400);
const zm = await FN(rootTok, { acao: "zerar_mfa", user_id: DIR_ID });
ok("root zera o MFA da diretora", zm.ok && zm.j.removidos === 1, JSON.stringify(zm.j));
const depois = (await rpc("maptec_equipe_listar", rootTok)).j.find((x) => x.user_id === DIR_ID);
ok("na equipe o MFA dela aparece como não ativo", depois.mfa_ativo === false);
const relog = await login(DIR_EMAIL, DIR_PW);
ok("depois de zerar, entrar só com a senha (sem MFA) não libera nada", !!relog && (await rpc("maptec_pode", relog.access_token, { p_area: "geral" })).j === false && vazio(await tabela("maptec_cadastros", relog.access_token, "select=id&limit=1")));
const novoMfa = await mfaAtiva(relog.access_token);
ok("ela cadastra um novo app autenticador e volta a entrar", !!novoMfa.sessao && (await rpc("maptec_pode", novoMfa.sessao.access_token, { p_area: "geral" })).j === true);

// ================= 7) Auditoria com o nome de quem fez =================
const aud = await tabela("maptec_auditoria", rootTok, "select=acao,quem_nome,tabela&quem_nome=eq.TESTE ROOT&order=em.desc&limit=100");
const acoes = new Set((aud.j || []).map((a) => a.acao));
ok("Auditoria registra o nome interno de quem fez (convite, MFA, novo link, edição)", ["equipe_convidar", "equipe_zerar_mfa", "equipe_novo_link", "update"].every((a) => acoes.has(a)), [...acoes].join(", "));
ok("erros de script no navegador: nenhum", erros.length === 0, erros.slice(0, 2).join(" | "));
await nav.close();

const f = R.filter((r) => !r.ok);
console.log(`\n${R.length - f.length}/${R.length} testes de papéis e primeiro acesso passaram.`);
console.log(`USUARIOS_DE_TESTE: ${ROOT_EMAIL} ${DIR_EMAIL}`);
process.exit(f.length ? 1 : 0);
