// Login do assinante (item 65). Passo 1: o site chama esta função com o e-mail; ela deixa o login pronto
// (só para quem tem assinatura, em qualquer situação: assim quem não pagou também consegue voltar).
// Passo 2 é no navegador: supabase.auth.signInWithOtp({ email, shouldCreateUser:false }) e verifyOtp(código).
// Resposta SEMPRE igual ({ok:true}), exista ou não cadastro: ninguém descobre quem é assinante.
// Leitor (sem assinatura) não tem login. Nunca devolve token, telefone nem e-mail de ninguém.
import { createClient } from "jsr:@supabase/supabase-js@2";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Método não permitido." }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* corpo vazio */ }
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 120) return json({ erro: "Digite um e-mail válido." }, 400);
  try {
    // ilike só afunila; a igualdade exata é conferida abaixo (curingas % e _ escapados).
    const padrao = email.replace(/[\\%_]/g, (c) => "\\" + c);
    const { data: ps } = await db.from("maptec_pessoas").select("id,email,user_id").ilike("email", padrao).limit(5);
    const p = (ps ?? []).find((x) => (x.email ?? "").trim().toLowerCase() === email);
    if (p) {
      const { data: ass } = await db.from("maptec_assinaturas").select("id").eq("pessoa_id", p.id).limit(1);
      if (ass && ass.length > 0 && !p.user_id) {
        let uid: string | null = null;
        const { data: ex } = await db.rpc("maptec_auth_id_por_email", { p_email: email });
        if (typeof ex === "string") uid = ex;
        else {
          const r = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { assinante: true } });
          uid = r.data?.user?.id ?? null;
        }
        // user_id é único: se este login já estiver ligado a outra pessoa, a gravação falha e nada muda.
        if (uid) await db.from("maptec_pessoas").update({ user_id: uid }).eq("id", p.id).is("user_id", null);
      }
    }
  } catch (_) { /* nunca revela o motivo */ }
  return json({ ok: true });
});
