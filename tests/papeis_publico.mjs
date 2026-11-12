// Negações contra o Supabase REAL usando só a chave pública (a do site): o visitante não pode nada de gestão.
// Não cria conta, não grava nada. Uso: node tests/papeis_publico.mjs
const SBU = "https://nmzifhqivuhdfwlelmxp.supabase.co", KEY = "sb_publishable_GxUpz4jXiJ-j6QwmZFJJ0g_55uHUN9e";
const R = [];
const ok = (n, c, x = "") => { R.push({ n, ok: !!c }); console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };
async function api(path, { method = "GET", body, headers = {}, auth = KEY } = {}) {
  const r = await fetch(SBU + path, { method, headers: { apikey: KEY, ...(auth ? { Authorization: "Bearer " + auth } : {}), "Content-Type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined });
  let j = null; try { j = await r.json(); } catch (_) {}
  return { status: r.status, ok: r.ok, j };
}
const rpc = (f, body = {}) => api(`/rest/v1/rpc/${f}`, { method: "POST", body });
const recusado = (r) => !r.ok;
const vazioOuNegado = (r) => !r.ok || (Array.isArray(r.j) && r.j.length === 0);

for (const f of ["maptec_equipe_listar", "maptec_meu_perfil", "maptec_sou_root"]) ok(`visitante não executa ${f}`, recusado(await rpc(f)), `status ${(await rpc(f)).status}`);
for (const [f, b] of [["maptec_equipe_salvar", { p_user: "00000000-0000-0000-0000-000000000000", p_nome: "X Y", p_cargo: "x", p_permissoes: [], p_ativo: true }], ["maptec_salvar_whatsapp_atendimento", { p_numero: "5562999990000" }], ["maptec_importar_base", { p_linhas: [] }], ["maptec_decidir_empresas", { p_ids: [], p_acao: "aprovar" }], ["maptec_decidir_cadastro", { p_id: "00000000-0000-0000-0000-000000000000", p_acao: "aprovar" }], ["maptec_mover_reclamacao", { p_id: "00000000-0000-0000-0000-000000000000", p_status: "recusada", p_motivo: "x" }], ["maptec_fin_resumo", { p_mes: "2026-11-01" }], ["maptec_convites_importar", { p_linhas: [] }]]) {
  ok(`visitante não executa ${f}`, recusado(await rpc(f, b)));
}
const pode = await rpc("maptec_pode", { p_area: "geral" });
ok("maptec_pode devolve falso para o visitante (as políticas dependem disso)", pode.ok && pode.j === false);
ok("maptec_pode também é falso para configuracoes e equipe", (await rpc("maptec_pode", { p_area: "configuracoes" })).j === false && (await rpc("maptec_pode", { p_area: "equipe" })).j === false);
for (const t of ["maptec_admins", "maptec_auditoria", "maptec_convites", "maptec_pessoas", "maptec_profissionais", "maptec_cadastros", "maptec_assinaturas", "maptec_cobrancas", "maptec_tecnicos"]) {
  ok(`visitante não lê ${t}`, vazioOuNegado(await api(`/rest/v1/${t}?select=*&limit=5`)));
}
const cfg = await api("/rest/v1/maptec_config?select=chave,publico");
ok("visitante só lê configuração pública", cfg.ok && cfg.j.length > 0 && cfg.j.every((x) => x.publico), `${cfg.j?.length} chaves`);
ok("visitante não grava nem altera configuração", recusado(await api("/rest/v1/maptec_config", { method: "POST", body: { chave: "TESTE_NAO_PODE", valor: true, publico: true } })) && vazioOuNegado(await api("/rest/v1/maptec_config?chave=eq.FEATURE_PAGAMENTOS", { method: "PATCH", body: { valor: true }, headers: { Prefer: "return=representation" } })));
ok("visitante não cria nem promove admin", recusado(await api("/rest/v1/maptec_admins", { method: "POST", body: { user_id: "00000000-0000-0000-0000-000000000000", papel: "root" } })) && vazioOuNegado(await api("/rest/v1/maptec_admins?papel=eq.diretora", { method: "PATCH", body: { papel: "root" }, headers: { Prefer: "return=representation" } })));
ok("função de equipe recusa quem só tem a chave pública", [401, 403].includes((await api("/functions/v1/maptec-equipe", { method: "POST", body: { acao: "convidar", email: "a@maptec.test", nome: "A A" } })).status) && [401, 403].includes((await api("/functions/v1/maptec-equipe", { method: "POST", auth: null, body: { acao: "zerar_mfa" } })).status));
ok("o site continua funcionando para o visitante (busca de empresas e fabricantes)", (await rpc("maptec_buscar_empresas", { p_q: "energia", p_uf: "", p_cidade: "" })).ok && (await api("/rest/v1/maptec_fabricantes?select=id&limit=1")).ok);
const f = R.filter((r) => !r.ok);
console.log(`\n${R.length - f.length}/${R.length} negações do visitante passaram.`);
process.exit(f.length ? 1 : 0);
