// Puxa contatos do site oficial de um fabricante para o painel (aba Fabricantes).
// Não grava nada: só devolve sugestões. Quem decide é a pessoa no painel (marca o que aprova e clica em Adicionar).
// Quem chama precisa ter a área "fabricantes" (maptec_pode, conferido no banco com o token da própria pessoa).
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL_SB = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const UA = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36 MapTecBot/1.0 (+https://www.maptec.app.br)";
const MAX = 1_500_000;

async function pode(req: Request) {
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return false;
  const u = createClient(URL_SB, ANON, { global: { headers: { Authorization: auth } }, auth: { persistSession: false } });
  const { data } = await u.rpc("maptec_pode", { p_area: "fabricantes" });
  return data === true;
}

// Bloqueia endereços internos (evita usar a função para acessar a rede do servidor).
function urlSegura(s: string): URL | null {
  let u: URL;
  try { u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s); } catch { return null; }
  if (!["http:", "https:"].includes(u.protocol)) return null;
  const h = u.hostname.toLowerCase();
  if (!h.includes(".") || h === "localhost" || h.endsWith(".local") || h.endsWith(".internal")) return null;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h) || h.includes(":")) return null; // só nomes, nunca IP direto
  u.hash = "";
  return u;
}

async function baixa(u: URL): Promise<string> {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 8000);
  try {
    const r = await fetch(u, { headers: { "User-Agent": UA, "Accept": "text/html,*/*;q=0.5", "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.5" }, redirect: "follow", signal: c.signal });
    if (!r.ok) return "";
    const fim = urlSegura(r.url); if (!fim) return "";
    const ct = r.headers.get("content-type") ?? ""; if (ct && !/html|text/i.test(ct)) return "";
    const rd = r.body?.getReader(); if (!rd) return "";
    const pedacos: Uint8Array[] = []; let n = 0;
    while (true) { const { done, value } = await rd.read(); if (done) break; pedacos.push(value); n += value.length; if (n > MAX) { await rd.cancel(); break; } }
    const buf = new Uint8Array(n); let o = 0; for (const p of pedacos) { buf.set(p.subarray(0, Math.min(p.length, n - o)), o); o += p.length; if (o >= n) break; }
    return new TextDecoder("utf-8", { fatal: false }).decode(buf);
  } catch { return ""; } finally { clearTimeout(t); }
}

const decod = (s: string) => s.replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&").replace(/&#64;|&commat;/g, "@").replace(/&#43;/g, "+").replace(/&quot;/g, '"');
const texto = (h: string) => decod(h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");

function fmtTel(d: string): string | null {
  d = d.replace(/\D/g, "");
  if (/^0[38]00\d{7}$/.test(d)) return `${d.slice(0, 4)} ${d.slice(4, 7)} ${d.slice(7)}`;
  if (/^[34]00\d{5}$/.test(d)) return `${d.slice(0, 4)}-${d.slice(4)}`;
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) d = d.slice(2);
  if (d.startsWith("0") && (d.length === 11 || d.length === 12)) d = d.slice(1);
  if (!/^[1-9][1-9]\d{8,9}$/.test(d)) return null;
  const ddd = d.slice(0, 2), r = d.slice(2);
  if (r.length === 9 && r[0] !== "9") return null;
  if (r.length === 8 && !/^[2-5]/.test(r)) return null;
  return `(${ddd}) ${r.slice(0, r.length - 4)}-${r.slice(-4)}`;
}
const ehCel = (t: string) => /^\(\d\d\) 9\d{4}-\d{4}$/.test(t);

function extrai(html: string, base: URL) {
  const tel = new Set<string>(), wz = new Set<string>(), mail = new Set<string>(), links = new Set<string>();
  for (const m of html.matchAll(/href\s*=\s*["']([^"']+)["']/gi)) {
    const h = decod(m[1]).trim();
    if (/^tel:/i.test(h)) { const t = fmtTel(h.slice(4)); if (t) tel.add(t); continue; }
    if (/^mailto:/i.test(h)) { const e = h.slice(7).split("?")[0].trim().toLowerCase(); if (e) mail.add(decodeURIComponent(e)); continue; }
    const w = h.match(/(?:wa\.me\/|whatsapp\.com\/send\/?\?(?:[^"']*&)?phone=)\+?(\d{10,13})/i);
    if (w) { const t = fmtTel(w[1]); if (t) wz.add(t); continue; }
    try { const u = new URL(h, base); if (u.hostname.replace(/^www\./, "") === base.hostname.replace(/^www\./, "") && /contat|contact|fale|suporte|support|atendimento|assist|sac|onde-comprar|servic/i.test(u.pathname + u.search)) { u.hash = ""; links.add(u.href); } } catch { /* ignora */ }
  }
  const tx = texto(html);
  for (const m of tx.matchAll(/(?:\+?55[\s.-]*)?\(?0?(\d{2})\)?[\s.-]*(9?\s?\d{4})[\s.-]?(\d{4})(?!\d)/g)) { const t = fmtTel(m[1] + m[2].replace(/\s/g, "") + m[3]); if (t) tel.add(t); }
  for (const m of tx.matchAll(/\b0[38]00[\s.-]?\d{3}[\s.-]?\d{4}\b/g)) { const t = fmtTel(m[0]); if (t) tel.add(t); }
  for (const m of tx.matchAll(/\b[34]00\d[\s.-]?\d{4}\b/g)) { const t = fmtTel(m[0]); if (t) tel.add(t); }
  for (const m of tx.matchAll(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi)) mail.add(m[0].toLowerCase());
  return { tel, wz, mail, links };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ erro: "Use POST." }, 405);
  if (!(await pode(req))) return json({ erro: "Sem permissão (área Fabricantes)." }, 403);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { /* vazio */ }
  const u = urlSegura(String(b.url ?? "").trim());
  if (!u) return json({ erro: "Site inválido. Use o endereço público do fabricante (ex.: abb.com.br)." }, 400);

  const lidas: string[] = [];
  const T = new Set<string>(), W = new Set<string>(), M = new Set<string>();
  const junta = (r: ReturnType<typeof extrai>) => { r.tel.forEach((x) => T.add(x)); r.wz.forEach((x) => W.add(x)); r.mail.forEach((x) => M.add(x)); };

  const fila: URL[] = [u];
  if (u.pathname !== "/" ) fila.push(new URL("/", u));
  const vistos = new Set<string>();
  while (fila.length && lidas.length < 5) {
    const x = fila.shift()!; if (vistos.has(x.href)) continue; vistos.add(x.href);
    const h = await baixa(x); if (!h) continue;
    lidas.push(x.href);
    const r = extrai(h, x); junta(r);
    for (const l of r.links) { const v = urlSegura(l); if (v && !vistos.has(v.href) && fila.length < 8) fila.push(v); }
  }
  if (!lidas.length) return json({ erro: "Não consegui abrir o site (fora do ar, bloqueado para robôs ou endereço errado). Confira abrindo o link." }, 422);

  const emails = [...M].filter((e) => !/\.(png|jpe?g|gif|svg|webp)$/i.test(e) && !/sentry|wixpress|example\.|domain\.|seudominio|email\.com$|@2x/i.test(e) && e.length <= 80).slice(0, 10);
  const whatsapp = [...W].slice(0, 5);
  const telefones = [...T].filter((t) => !W.has(t)).sort((a, b2) => Number(ehCel(a)) - Number(ehCel(b2))).slice(0, 12);
  return json({ site: u.href, paginas_lidas: lidas, telefones, whatsapp, emails });
});
