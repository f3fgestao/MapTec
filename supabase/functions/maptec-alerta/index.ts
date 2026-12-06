import { createClient } from "jsr:@supabase/supabase-js@2";

const SB = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const CODIGO = Deno.env.get("ALERTA_CODIGO") ?? "";
const ADMIN_URL = "https://www.maptec.com.br/admin.html";
const SELF_URL = "https://nmzifhqivuhdfwlelmxp.supabase.co/functions/v1/maptec-alerta";
const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });

async function tg(method: string, body: Record<string, unknown>) {
  if (!TOKEN) return { ok: false, description: "sem TELEGRAM_BOT_TOKEN" };
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return await r.json();
}
async function admins(): Promise<number[]> {
  const { data } = await SB.from("maptec_bot_admins").select("chat_id").eq("ativo", true);
  return (data ?? []).map((a: { chat_id: number }) => a.chat_id);
}
const esc = (s: unknown) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]!));
const CANAIS: Record<string, string> = { site: "🌐 Site", whatsapp: "💬 WhatsApp", email: "✉️ E-mail", instagram: "📸 Instagram", facebook: "👍 Facebook", telegram: "✈️ Telegram", mapbot: "🤖 Robô" };

function formata(m: any, prefixo: string) {
  const wa = m.contato ? String(m.contato).replace(/\D/g, "") : "";
  return `${prefixo}<b>${esc(CANAIS[m.canal] ?? m.canal)}</b> · ${esc(m.tipo ?? "")}\n` +
    (m.nome ? `<b>${esc(m.nome)}</b>\n` : "") +
    (m.contato ? `📞 ${esc(m.contato)}\n` : "") +
    `\n${esc(String(m.texto ?? m.assunto ?? "").slice(0, 700))}` +
    (wa ? `\n\nhttps://wa.me/${wa.length <= 11 ? "55" + wa : wa}` : "");
}
function teclado(id: string) {
  return { inline_keyboard: [[{ text: "Abrir no admin", url: ADMIN_URL }, { text: "✅ Tratada", callback_data: `ok:${id}` }]] };
}
async function enviar(m: any, prefixo: string) {
  const chats = await admins();
  let enviou = 0;
  for (const c of chats) {
    const r = await tg("sendMessage", { chat_id: c, text: formata(m, prefixo), parse_mode: "HTML", reply_markup: teclado(m.id), disable_web_page_preview: true });
    if (r.ok) enviou++;
  }
  await SB.from("maptec_mensagens").update({ alertas_enviados: (m.alertas_enviados ?? 0) + 1, ultimo_alerta_em: new Date().toISOString() }).eq("id", m.id);
  await SB.from("maptec_mensagens_eventos").insert({ mensagem_id: m.id, evento: "alerta", detalhe: { destinos: chats.length, enviados: enviou, prefixo } });
  return enviou;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ ok: true });
  let b: any = {};
  try { b = await req.json(); } catch { /* vazio */ }

  // Liga o webhook do bot a esta função (idempotente; usa os secrets, nada passa pelo chat)
  if (b.setup) {
    if (!CODIGO) return json({ ok: false, erro: "sem ALERTA_CODIGO" });
    const r = await tg("setWebhook", { url: SELF_URL, secret_token: CODIGO, allowed_updates: ["message", "callback_query"] });
    const me = await tg("getMe", {});
    return json({ ok: !!r.ok, webhook: r.description ?? null, bot: me?.result?.username ?? null });
  }

  // Webhook do Telegram (/start <código>, botão Tratada)
  if (b.update_id !== undefined) {
    if (!CODIGO || req.headers.get("x-telegram-bot-api-secret-token") !== CODIGO) return json({ ok: false }, 401);
    const msg = b.message;
    if (msg?.text?.startsWith("/start")) {
      const cod = msg.text.split(/\s+/)[1] ?? "";
      if (cod === CODIGO) {
        await SB.from("maptec_bot_admins").upsert({ chat_id: msg.chat.id, nome: msg.from?.first_name ?? "admin", ativo: true }, { onConflict: "chat_id" });
        await tg("sendMessage", { chat_id: msg.chat.id, text: "✅ Pronto! Você vai receber aqui os alertas do MapTec na hora." });
      } else {
        await tg("sendMessage", { chat_id: msg.chat.id, text: "Código inválido." });
      }
    } else if (b.callback_query?.data?.startsWith("ok:")) {
      const cq = b.callback_query;
      if ((await admins()).includes(cq.from.id)) {
        const id = cq.data.slice(3);
        await SB.from("maptec_mensagens").update({ status: "tratada", tratada_em: new Date().toISOString(), tratada_por: "telegram" }).eq("id", id);
        await SB.from("maptec_mensagens_eventos").insert({ mensagem_id: id, evento: "status", detalhe: { status: "tratada", via: "telegram" } });
        await tg("answerCallbackQuery", { callback_query_id: cq.id, text: "Marcada como tratada" });
        await tg("editMessageReplyMarkup", { chat_id: cq.message.chat.id, message_id: cq.message.message_id, reply_markup: { inline_keyboard: [[{ text: "✅ Tratada", callback_data: "x" }]] } });
      }
    }
    return json({ ok: true });
  }

  // Alerta imediato de uma mensagem nova
  if (b.id) {
    const { data: m } = await SB.from("maptec_mensagens").select("*").eq("id", b.id).maybeSingle();
    if (!m || m.status !== "nova" || m.alertas_enviados > 0 || m.canal === "mapbot") return json({ ok: true, ignorado: true });
    return json({ ok: true, enviados: await enviar(m, "🔔 ") });
  }

  // Varredura de repetição: >15 min sem tratar (1 repetição), >2 h (2ª repetição)
  if (b.varrer) {
    const agora = Date.now();
    const { data } = await SB.from("maptec_mensagens").select("*").eq("status", "nova").neq("canal", "mapbot").gt("criado_em", new Date(agora - 3 * 86400e3).toISOString());
    let n = 0;
    for (const m of data ?? []) {
      const idade = (agora - new Date(m.criado_em).getTime()) / 60000;
      if (m.alertas_enviados === 1 && idade > 15) { await enviar(m, "⏰ AINDA SEM RESPOSTA (15 min) · "); n++; }
      else if (m.alertas_enviados === 2 && idade > 120) { await enviar(m, "🚨 SEM RESPOSTA HÁ MAIS DE 2 h · "); n++; }
    }
    return json({ ok: true, repetidos: n });
  }

  // Resumo diário
  if (b.resumo) {
    const { data } = await SB.from("maptec_mensagens").select("canal,status,tipo").in("status", ["nova", "em_andamento"]);
    const { count } = await SB.from("maptec_mensagens").select("id", { count: "exact", head: true }).eq("canal", "mapbot").eq("status", "nova");
    const abertas = (data ?? []).filter((x: any) => x.canal !== "mapbot");
    const texto = `☀️ <b>Resumo MapTec</b>\nMensagens em aberto: <b>${abertas.length}</b>\nPerguntas que o robô não soube responder: <b>${count ?? 0}</b>\n\n${ADMIN_URL}`;
    for (const c of await admins()) await tg("sendMessage", { chat_id: c, text: texto, parse_mode: "HTML", disable_web_page_preview: true });
    return json({ ok: true });
  }
  return json({ ok: true });
});
