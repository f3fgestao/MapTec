// Webhook do gateway Pix. Confere a assinatura, grava o evento bruto e libera/bloqueia pelo banco.
// Idempotente: o mesmo evento repetido não paga duas vezes (único por provedor + id do evento).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { gateway } from "../_shared/gateway.ts";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  const nome = new URL(req.url).searchParams.get("p") ?? "simulado";
  const gw = gateway(nome);
  const bruto = await req.text();
  let corpo: Record<string, unknown>;
  try { corpo = JSON.parse(bruto); } catch { return json({ erro: "json" }, 400); }

  const segredo = Deno.env.get(`MAPTEC_WEBHOOK_${nome.toUpperCase()}`) ??
    (await db.rpc("maptec_segredo", { p_nome: `maptec_webhook_${nome}` })).data ?? "";
  const valido = await gw.verificar(req, bruto, segredo);
  const eventos = gw.normalizar(corpo);
  if (!eventos.length) eventos.push({ evento_id: String(corpo.id ?? crypto.randomUUID()), tipo: String(corpo.tipo ?? "?"), ref: "", payload: {} });

  const resultados = [];
  for (const e of eventos) {
    const { data, error } = await db.rpc("maptec_fin_evento", {
      p_provedor: nome, p_evento_id: e.evento_id, p_tipo: e.tipo, p_ref: e.ref,
      p_payload: valido ? { ...e.payload, _bruto: corpo } : { recusado: true, _bruto: corpo }, p_valido: valido,
    });
    if (error) return json({ erro: error.message }, 500);
    resultados.push(data);
  }
  return json({ ok: valido, resultados }, valido ? 200 : 401);
});
