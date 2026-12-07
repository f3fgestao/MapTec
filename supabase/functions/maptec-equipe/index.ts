// Equipe do painel (só root com 2FA): convidar admin, gerar novo link de acesso e zerar o MFA de alguém.
// O que mexe em usuários do Supabase Auth precisa da chave de servidor, que só existe aqui dentro.
// Quem chama é conferido pelo banco com o token da própria pessoa (maptec_sou_root = papel root + ativo + aal2).
// O convite NÃO precisa de e-mail: por padrão devolve um link de primeiro acesso para o root enviar por onde quiser.
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const SITE = "https://www.maptec.com.br";
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
// "configuracoes" e "equipe" nunca entram aqui: são só do root.
const AREAS = ["geral", "fabricantes", "etiquetas", "filas", "convites", "reclamacoes", "empresas_base", "atendimento", "contatos", "anuncios", "financeiro", "lgpd", "auditoria", "normas"];

type Ator = { id: string; nome: string };
async function quemChama(req: Request): Promise<Ator | null> {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return null;
  const u = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data: root } = await u.rpc("maptec_sou_root");
  if (root !== true) return null;
  const { data: { user } } = await u.auth.getUser(auth.slice(7));
  if (!user) return null;
  const { data: a } = await db.from("maptec_admins").select("nome").eq("user_id", user.id).maybeSingle();
  return { id: user.id, nome: a?.nome ?? "root" };
}
async function audita(ator: Ator, acao: string, registro: string, detalhes: unknown) {
  await db.from("maptec_auditoria").insert({ quem: ator.id, quem_nome: ator.nome, acao, tabela: "maptec_admins", registro, detalhes });
}
const traduz = (m: string) =>
  /already been registered|already registered|email_exists/i.test(m) ? "Este e-mail já tem cadastro."
  : /rate limit/i.test(m) ? "Limite de e-mails do Supabase atingido. Use o link em vez do e-mail."
  : /not authorized|not allowed|smtp|sending/i.test(m) ? "O envio de e-mail não está liberado neste projeto (falta configurar o SMTP). Use o link."
  : m;
const uuid = (s: unknown) => typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);

async function convidar(b: Record<string, unknown>, ator: Ator) {
  const email = String(b.email ?? "").trim().toLowerCase();
  const nome = String(b.nome ?? "").trim().replace(/\s+/g, " ");
  const cargo = String(b.cargo ?? "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) return json({ erro: "E-mail inválido." }, 400);
  if (nome.length < 2 || nome.length > 80) return json({ erro: "Informe o nome (2 a 80 letras)." }, 400);
  if (cargo.length > 80) return json({ erro: "Cargo grande demais." }, 400);
  const permissoes = [...new Set((Array.isArray(b.permissoes) ? b.permissoes : []).map(String))];
  if (permissoes.some((p) => !AREAS.includes(p))) return json({ erro: "Área inválida. Configurações e Equipe são só do root." }, 400);
  const meta = { convidado: true, nome };
  let userId: string; let link: string | null = null;
  if (b.enviar_email === true) {
    const r = await db.auth.admin.inviteUserByEmail(email, { redirectTo: `${SITE}/admin`, data: meta });
    if (r.error || !r.data.user) return json({ erro: traduz(r.error?.message ?? "Não foi possível convidar.") }, 400);
    userId = r.data.user.id;
  } else {
    const r = await db.auth.admin.generateLink({ type: "invite", email, options: { redirectTo: `${SITE}/admin`, data: meta } });
    if (r.error || !r.data.user) return json({ erro: traduz(r.error?.message ?? "Não foi possível convidar.") }, 400);
    userId = r.data.user.id;
    link = `${SITE}/admin?token_hash=${r.data.properties.hashed_token}&type=invite`;
  }
  const { error } = await db.from("maptec_admins").insert({ user_id: userId, nome, cargo: cargo || null, papel: "diretora", permissoes, ativo: true });
  if (error) { await db.auth.admin.deleteUser(userId); return json({ erro: "Não foi possível cadastrar: " + error.message }, 400); }
  await audita(ator, "equipe_convidar", userId, { nome, cargo, permissoes, por_email: b.enviar_email === true });
  return json({ ok: true, user_id: userId, link });
}

// Link novo de acesso: convite que ainda não foi usado → "magiclink"; quem já entrou antes → recuperação de senha.
async function novoLink(b: Record<string, unknown>, ator: Ator) {
  if (!uuid(b.user_id)) return json({ erro: "Pessoa inválida." }, 400);
  const { data: a } = await db.from("maptec_admins").select("user_id,ativo").eq("user_id", b.user_id as string).maybeSingle();
  if (!a) return json({ erro: "Pessoa não encontrada na equipe." }, 404);
  const { data: u } = await db.auth.admin.getUserById(b.user_id as string);
  if (!u?.user?.email) return json({ erro: "Usuário não encontrado." }, 404);
  const tipo = u.user.last_sign_in_at ? "recovery" : "magiclink";
  const r = await db.auth.admin.generateLink({ type: tipo, email: u.user.email, options: { redirectTo: `${SITE}/admin` } });
  if (r.error) return json({ erro: traduz(r.error.message) }, 400);
  await audita(ator, "equipe_novo_link", b.user_id as string, { tipo });
  return json({ ok: true, link: `${SITE}/admin?token_hash=${r.data.properties.hashed_token}&type=${tipo}` });
}

// Zerar MFA: apaga os fatores da pessoa. No próximo acesso ela cadastra um novo app autenticador (QR + código).
async function zerarMfa(b: Record<string, unknown>, ator: Ator) {
  if (!uuid(b.user_id)) return json({ erro: "Pessoa inválida." }, 400);
  if (b.user_id === ator.id) return json({ erro: "Você não pode zerar o seu próprio MFA por aqui." }, 400);
  const { data: a } = await db.from("maptec_admins").select("user_id").eq("user_id", b.user_id as string).maybeSingle();
  if (!a) return json({ erro: "Pessoa não encontrada na equipe." }, 404);
  const l = await db.auth.admin.mfa.listFactors({ userId: b.user_id as string });
  if (l.error) return json({ erro: l.error.message }, 400);
  let n = 0;
  for (const f of l.data.factors) {
    const d = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: b.user_id as string });
    if (d.error) return json({ erro: d.error.message }, 400);
    n++;
  }
  await audita(ator, "equipe_zerar_mfa", b.user_id as string, { fatores_removidos: n });
  return json({ ok: true, removidos: n });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido" }, 405);
  const ator = await quemChama(req);
  if (!ator) return json({ erro: "Somente o root, com o segundo fator, pode fazer isto." }, 403);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ erro: "Pedido inválido." }, 400); }
  try {
    if (b.acao === "convidar") return await convidar(b, ator);
    if (b.acao === "novo_link") return await novoLink(b, ator);
    if (b.acao === "zerar_mfa") return await zerarMfa(b, ator);
    return json({ erro: "Ação desconhecida." }, 400);
  } catch (e) {
    return json({ erro: "Erro inesperado: " + (e instanceof Error ? e.message : String(e)) }, 500);
  }
});
