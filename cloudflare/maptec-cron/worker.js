// Worker diário do MapTec (plano Free): mantém o Supabase grátis ativo (ping) e roda a régua de cobrança.
export default {
  async scheduled(_evento, env, ctx) { ctx.waitUntil(rodar(env)); },
  async fetch(_req, env) { return new Response(JSON.stringify(await rodar(env)), { headers: { "Content-Type": "application/json" } }); },
};
async function rodar(env) {
  const h = { apikey: env.SUPABASE_KEY, "Content-Type": "application/json" };
  const ping = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/maptec_ping`, { method: "POST", headers: h, body: "{}" }).then((r) => r.text());
  const cron = await fetch(`${env.SUPABASE_URL}/functions/v1/maptec-pagamentos`, { method: "POST", headers: h, body: JSON.stringify({ acao: "cron" }) }).then((r) => r.json());
  return { ping, cron };
}
