// Pagamentos do MapTec: QR de autorização (Pix Automático), Pix imediato, cobrança avulsa do root,
// simulação de webhook no sandbox e a rotina diária (régua de cobrança + fila de e-mails).
import { createClient } from "jsr:@supabase/supabase-js@2";
import { gateway, hmac } from "../_shared/gateway.ts";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const db = createClient(URL_SB, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

async function cfg(chave: string) {
  const { data } = await db.from("maptec_config").select("valor").eq("chave", chave).maybeSingle();
  return data?.valor;
}
// Root com 2FA (aal2), conferido pelo próprio banco com o token de quem chamou.
async function ehRoot(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return false;
  if (auth.slice(7) === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")) return true;
  const u = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await u.rpc("maptec_eh_admin");
  return data === true;
}
async function pessoaPorToken(token: string) {
  if (!/^[0-9a-f-]{36}$/.test(token ?? "")) return null;
  const { data } = await db.from("maptec_pessoas").select("id,nome,email,uf").eq("token", token).maybeSingle();
  return data;
}

async function checkout(b: Record<string, string>, root: boolean) {
  const pagamentos = (await cfg("FEATURE_PAGAMENTOS")) === true;
  if (!pagamentos && !root) return json({ erro: "Pagamentos ainda não estão abertos. Avisaremos você no lançamento." }, 403);
  const p = await pessoaPorToken(b.token);
  if (!p) return json({ erro: "Link inválido" }, 404);
  const { data: a } = await db.from("maptec_assinaturas").select("id,status,valor,dia_cobranca,produto_id,maptec_produtos(nome,periodo)")
    .eq("id", b.assinatura).eq("pessoa_id", p.id).maybeSingle();
  if (!a) return json({ erro: "Assinatura não encontrada" }, 404);
  if (a.status !== "aguardando_pagamento") return json({ erro: "Esta assinatura não está aguardando pagamento" }, 409);
  const prod = a.maptec_produtos as unknown as { nome: string; periodo: string };
  const gw = gateway(String((await cfg("gateway")) ?? "simulado"));
  if (prod.periodo === "mensal" && gw.nome !== "infinitepay") { // InfinitePay: mensal vira link de cobrança
    const z = await gw.criarAutorizacao({ id: a.id, valor: Number(a.valor), dia: a.dia_cobranca, descricao: prod.nome });
    await db.rpc("maptec_fin_guardar_autorizacao", { p: { assinatura_id: a.id, provedor: gw.nome, ...z } });
    return json({ tipo: "autorizacao", qr: z.qr_payload, expira_em: z.expira_em, ref: z.gateway_id });
  }
  const min = Number((await cfg("qr_minutos")) ?? 30);
  const c = await gw.criarCobranca({ id: a.id, valor: Number(a.valor), descricao: prod.nome, minutos: min });
  const { data: id } = await db.rpc("maptec_fin_guardar_cobranca", { p: { pessoa_id: p.id, assinatura_id: a.id, produto_id: a.produto_id, descricao: prod.nome, tipo: "imediata", valor: a.valor, provedor: gw.nome, ...c } });
  return json({ tipo: "cobranca", id, qr: c.qr_payload, expira_em: c.expira_em, ref: c.gateway_id });
}

// QR expirado: cancela o antigo e gera outro igual.
async function novoQr(b: Record<string, string>, root: boolean) {
  const p = root && !b.token ? null : await pessoaPorToken(b.token);
  if (!p && !root) return json({ erro: "Link inválido" }, 404);
  let q = db.from("maptec_cobrancas").select("*").eq("id", b.cobranca);
  if (p) q = q.eq("pessoa_id", p.id);
  const { data: c } = await q.maybeSingle();
  if (!c || !["pendente", "vencida"].includes(c.status)) return json({ erro: "Cobrança não está em aberto" }, 409);
  if (c.tipo === "imediata" && c.expira_em && new Date(c.expira_em) > new Date()) return json({ erro: "O QR atual ainda vale", qr: c.qr_payload, expira_em: c.expira_em }, 409);
  const gw = gateway(c.provedor ?? String(await cfg("gateway")));
  const n = await gw.criarCobranca({ id: c.id, valor: Number(c.valor), descricao: c.descricao, vencimento: c.vencimento, minutos: Number((await cfg("qr_minutos")) ?? 30) });
  if (c.tipo === "imediata") {
    await db.from("maptec_cobrancas").update({ status: "cancelada", atualizado_em: new Date().toISOString() }).eq("id", c.id);
    const { data: id } = await db.rpc("maptec_fin_guardar_cobranca", { p: { pessoa_id: c.pessoa_id, assinatura_id: c.assinatura_id, produto_id: c.produto_id, descricao: c.descricao, tipo: "imediata", valor: c.valor, provedor: gw.nome, ...n } });
    return json({ id, qr: n.qr_payload, expira_em: n.expira_em });
  }
  await db.rpc("maptec_fin_guardar_cobranca", { p: { id: c.id, provedor: gw.nome, ...n } });
  return json({ id: c.id, qr: n.qr_payload, expira_em: n.expira_em });
}

async function avulsa(req: Request, b: Record<string, unknown>) {
  const u = createClient(URL_SB, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("authorization")! } }, auth: { persistSession: false } });
  const cli = req.headers.get("authorization")?.slice(7) === Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ? db : u;
  const { data: id, error } = await cli.rpc("maptec_fin_nova_cobranca", { p: b });
  if (error) return json({ erro: error.message }, 400);
  const { data: c } = await db.from("maptec_cobrancas").select("*").eq("id", id).single();
  const gw = gateway(String((await cfg("gateway")) ?? "simulado"));
  const n = await gw.criarCobranca({ id, valor: Number(c.valor), descricao: c.descricao, vencimento: c.vencimento });
  await db.rpc("maptec_fin_guardar_cobranca", { p: { id, provedor: gw.nome, ...n } });
  return json({ id, qr: n.qr_payload, expira_em: n.expira_em, ref: n.gateway_id });
}

async function reenviar(b: Record<string, string>) {
  const { data: c } = await db.from("maptec_cobrancas").select("descricao,valor,vencimento,qr_payload,maptec_pessoas(email,nome)").eq("id", b.cobranca).single();
  const p = c?.maptec_pessoas as unknown as { email: string; nome: string } | null;
  if (!p?.email) return json({ erro: "Pessoa sem e-mail" }, 400);
  await db.from("maptec_emails").insert({ para: p.email, assunto: "Sua cobrança MapTec", corpo: `Olá, ${p.nome.split(" ")[0]}! ${c!.descricao}: R$ ${Number(c!.valor).toFixed(2).replace(".", ",")}. Pix copia e cola: ${c!.qr_payload ?? "veja em Minha assinatura"}` });
  return json({ ok: true });
}

// Sandbox: monta um evento como o gateway mandaria, assina e entrega no webhook.
async function simular(b: Record<string, unknown>) {
  if ((await cfg("gateway")) !== "simulado") return json({ erro: "Simulação só no gateway simulado" }, 400);
  const corpo = JSON.stringify({ id: b.id ?? "sim_" + crypto.randomUUID(), tipo: b.tipo, ref: b.ref, dados: b.dados ?? {} });
  const segredo = b.assinatura_falsa ? "errado" : (await db.rpc("maptec_segredo", { p_nome: "maptec_webhook_simulado" })).data;
  const r = await fetch(`${URL_SB}/functions/v1/maptec-webhook?p=simulado`, { method: "POST", headers: { "Content-Type": "application/json", "x-maptec-assinatura": await hmac(segredo, corpo) }, body: corpo });
  return json({ status: r.status, resposta: await r.json() });
}

async function enviarEmails() {
  const chave = Deno.env.get("RESEND_API_KEY");
  if (!chave) return { enviados: 0, motivo: "sem RESEND_API_KEY (fila guardada)" };
  const { data: fila } = await db.from("maptec_emails").select("*").eq("status", "fila").lt("tentativas", 5).limit(50);
  let ok = 0;
  for (const m of fila ?? []) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: "MapTec <contato@maptec.app.br>", to: [m.para], subject: m.assunto, text: m.corpo + "\n\n— MapTec · www.maptec.app.br" }) });
    await db.from("maptec_emails").update(r.ok ? { status: "enviado", enviado_em: new Date().toISOString() } : { tentativas: m.tentativas + 1, erro: (await r.text()).slice(0, 300), status: m.tentativas >= 4 ? "erro" : "fila" }).eq("id", m.id);
    if (r.ok) ok++;
  }
  return { enviados: ok };
}

// Rotina diária (chamada pelo Worker da Cloudflare). Idempotente e com trava de 1 hora.
async function cron() {
  const { data: pode } = await db.rpc("maptec_cron_pode");
  if (!pode) return json({ ok: true, rodou: false });
  const { data: regua, error } = await db.rpc("maptec_fin_regua", {});
  if (error) return json({ erro: error.message }, 500);
  return json({ ok: true, rodou: true, regua, emails: await enviarEmails() });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "método" }, 405);
  let b: Record<string, string>;
  try { b = await req.json(); } catch { return json({ erro: "json" }, 400); }
  try {
    const root = await ehRoot(req);
    switch (b.acao) {
      case "checkout": return await checkout(b, root);
      case "novo_qr": return await novoQr(b, root);
      case "cron": return await cron();
      case "avulsa": return root ? await avulsa(req, b) : json({ erro: "Sem permissão" }, 403);
      case "reenviar": return root ? await reenviar(b) : json({ erro: "Sem permissão" }, 403);
      case "simular": return root ? await simular(b) : json({ erro: "Sem permissão" }, 403);
      default: return json({ erro: "ação desconhecida" }, 400);
    }
  } catch (e) {
    return json({ erro: (e as Error).message }, 500);
  }
});
