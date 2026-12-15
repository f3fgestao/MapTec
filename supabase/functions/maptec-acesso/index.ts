// Login do assinante (itens 65 e 66).
// acao "preparar" (padrao): o site chama com o e-mail; deixa o login pronto (só para quem tem assinatura, em qualquer situação:
//   assim quem não pagou também consegue voltar). Depois o navegador pede o código: signInWithOtp({shouldCreateUser:false}) e verifyOtp.
//   Resposta SEMPRE {ok:true}, exista ou não cadastro: ninguém descobre quem é assinante. Leitor (sem assinatura) não tem login.
// acao "senha" (opcional): quem tem o link pessoal (token) cria uma senha de acesso. Só vale para logins criados pelo MapTec
//   (user_metadata.assinante = true e fora de maptec_admins): nunca altera a conta que já existia (ex.: administrador).
// Nunca devolve token, telefone nem e-mail de ninguém.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Pessoa = { id: string; email: string | null; user_id: string | null };

// Garante o login (auth.users) de uma pessoa que tem assinatura e grava maptec_pessoas.user_id. Devolve o id ou null.
async function garantirLogin(p: Pessoa): Promise<string | null> {
  if (p.user_id) return p.user_id;
  const email = (p.email ?? "").trim().toLowerCase();
  if (!email) return null;
  const { data: ass } = await db.from("maptec_assinaturas").select("id").eq("pessoa_id", p.id).limit(1);
  if (!ass || ass.length === 0) return null;
  let uid: string | null = null;
  const { data: ex } = await db.rpc("maptec_auth_id_por_email", { p_email: email });
  if (typeof ex === "string") uid = ex;
  else {
    const r = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { assinante: true } });
    uid = r.data?.user?.id ?? null;
  }
  if (!uid) return null;
  // user_id é único: se este login já estiver ligado a outra pessoa, a gravação falha e nada muda.
  const { error } = await db.from("maptec_pessoas").update({ user_id: uid }).eq("id", p.id).is("user_id", null);
  return error ? null : uid;
}

async function preparar(b: Record<string, unknown>) {
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) return json({ erro: "Digite um e-mail válido." }, 400);
  try {
    // ilike só afunila; a igualdade exata é conferida abaixo (curingas % e _ escapados).
    const padrao = email.replace(/[\\%_]/g, (c) => "\\" + c);
    const { data: ps } = await db.from("maptec_pessoas").select("id,email,user_id").ilike("email", padrao).limit(5);
    const p = (ps ?? []).find((x) => (x.email ?? "").trim().toLowerCase() === email);
    if (p) await garantirLogin(p as Pessoa);
  } catch (_) { /* nunca revela o motivo */ }
  return json({ ok: true });
}

async function senha(b: Record<string, unknown>) {
  const token = String(b.token ?? "");
  const nova = String(b.senha ?? "");
  if (!UUID.test(token)) return json({ erro: "Seu link não é mais válido." }, 400);
  if (nova.length < 10 || nova.length > 72) return json({ erro: "A senha precisa ter de 10 a 72 caracteres." }, 400);
  const { data: p } = await db.from("maptec_pessoas").select("id,email,user_id").eq("token", token).maybeSingle();
  if (!p) return json({ erro: "Seu link não é mais válido." }, 400);
  const uid = await garantirLogin(p as Pessoa);
  if (!uid) return json({ erro: "A senha de acesso é para quem tem assinatura. Assine um plano para ter login." }, 400);
  const { data: u } = await db.auth.admin.getUserById(uid);
  const { data: adm } = await db.from("maptec_admins").select("user_id").eq("user_id", uid).maybeSingle();
  if (!u?.user || u.user.user_metadata?.assinante !== true || adm) {
    return json({ erro: "Este e-mail já tem outro tipo de acesso. Para criar senha, fale com contato@maptec.com.br." }, 403);
  }
  const r = await db.auth.admin.updateUserById(uid, { password: nova });
  if (r.error) return json({ erro: "Não foi possível salvar essa senha. Use 10 ou mais caracteres e evite senhas muito comuns." }, 400);
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }
  return b.acao === "senha" ? await senha(b) : await preparar(b);
});
