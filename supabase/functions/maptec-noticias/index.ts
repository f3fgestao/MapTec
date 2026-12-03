// Coleta manchetes do setor elétrico (só título, fonte, data e link) e grava em maptec_noticias.
// Chamada a cada 30 min pelo pg_cron (ver supabase/migrations/20261203_maptec_noticias.sql). verify_jwt=false (trava de 10 min contra abuso).
import { createClient } from "jsr:@supabase/supabase-js@2";

const gn = (q: string) => `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=pt-BR&gl=BR&ceid=BR:pt-419`;
const FONTES: { nome: string; url: string; google?: boolean }[] = [
  { nome: "Google Notícias", url: gn('"setor elétrico" when:3d'), google: true },
  { nome: "ANEEL", url: gn('ANEEL when:3d'), google: true },
  { nome: "ANEEL", url: gn('site:gov.br/aneel when:10d'), google: true },
  { nome: "Google Notícias", url: gn('"geração distribuída" OR "mercado livre de energia" OR "bandeira tarifária" OR "tarifa de energia" when:3d'), google: true },
  { nome: "Canal Energia", url: gn('site:canalenergia.com.br when:3d'), google: true },
  { nome: "Setor Elétrico", url: gn('site:osetoreletrico.com.br when:5d'), google: true },
  { nome: "O Setor Elétrico", url: "https://www.osetoreletrico.com.br/feed/" },
];

const ent = (s: string) =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&").replace(/<[^>]+>/g, "").trim();
const tag = (b: string, t: string) => {
  const m = b.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, "i"));
  return m ? ent(m[1]) : "";
};

async function baixa(f: { nome: string; url: string; google?: boolean }) {
  const r = await fetch(f.url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MapTecBot/1.0; +https://www.maptec.com.br)", Accept: "application/rss+xml, application/xml, text/xml" }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error(`${f.url} -> ${r.status}`);
  const xml = await r.text();
  const out: { fonte: string; titulo: string; url: string; publicado_em: string }[] = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const b = m[0];
    let titulo = tag(b, "title");
    const link = tag(b, "link") || (b.match(/<link[^>]*href="([^"]+)"/i)?.[1] ?? "");
    let fonte = f.nome;
    if (f.google) {
      const src = tag(b, "source");
      if (src) fonte = src;
      if (src && titulo.endsWith(" - " + src)) titulo = titulo.slice(0, -(src.length + 3));
    }
    const d = Date.parse(tag(b, "pubDate") || tag(b, "dc:date") || tag(b, "updated"));
    if (!titulo || !/^https?:\/\//.test(link) || titulo.length < 15) continue;
    out.push({ fonte: fonte.slice(0, 60), titulo: titulo.slice(0, 220), url: link.slice(0, 600), publicado_em: new Date(isNaN(d) ? Date.now() : Math.min(d, Date.now())).toISOString() });
  }
  return out;
}

const chave = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim().slice(0, 70);

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const debug = new URL(req.url).searchParams.get("debug") === "1";
  const { data: ult } = await sb.from("maptec_config").select("valor").eq("chave", "noticias_ultima_coleta").maybeSingle();
  const t0 = ult?.valor ? Date.parse(String(ult.valor).replace(/"/g, "")) : 0;
  if (!debug && Date.now() - t0 < 10 * 60 * 1000) return new Response(JSON.stringify({ ok: true, pulou: true }), { headers: { "content-type": "application/json" } });
  await sb.from("maptec_config").upsert({ chave: "noticias_ultima_coleta", valor: JSON.stringify(new Date().toISOString()), publico: false });

  const rel: Record<string, unknown>[] = [];
  const todas: { fonte: string; titulo: string; url: string; publicado_em: string }[] = [];
  await Promise.all(FONTES.map(async (f) => {
    try { const l = await baixa(f); todas.push(...l); rel.push({ fonte: f.nome, url: f.url.slice(0, 80), itens: l.length }); }
    catch (e) { rel.push({ fonte: f.nome, url: f.url.slice(0, 80), erro: String(e).slice(0, 120) }); }
  }));
  const vistos = new Set<string>(); const unicas = [];
  for (const n of todas.sort((a, b) => b.publicado_em.localeCompare(a.publicado_em))) {
    const k = chave(n.titulo); if (vistos.has(k)) continue; vistos.add(k); unicas.push(n);
  }
  let gravadas = 0;
  if (unicas.length) {
    const { error, count } = await sb.from("maptec_noticias").upsert(unicas, { onConflict: "url", ignoreDuplicates: true, count: "exact" });
    if (error) rel.push({ erro_gravar: error.message }); else gravadas = count ?? 0;
  }
  await sb.from("maptec_noticias").delete().lt("publicado_em", new Date(Date.now() - 30 * 864e5).toISOString());
  return new Response(JSON.stringify({ ok: true, lidas: todas.length, unicas: unicas.length, gravadas, fontes: debug ? rel : undefined }), { headers: { "content-type": "application/json" } });
});
