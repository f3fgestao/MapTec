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


// ---- imagem da manchete: resolve o link do Google Notícias e lê og:image da matéria ----
const UA = "Mozilla/5.0 (compatible; MapTecBot/1.0; +https://www.maptec.com.br)";
async function resolveGoogle(u: string): Promise<string | null> {
  try {
    const id = new URL(u).pathname.split("/").pop()!;
    const page = await fetch(`https://news.google.com/rss/articles/${id}?hl=pt-BR&gl=BR&ceid=BR:pt-419`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    const html = await page.text();
    const sg = html.match(/data-n-a-sg="([^"]+)"/)?.[1], ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sg || !ts) return null;
    const inner = JSON.stringify(["garturlreq", [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0], id, Number(ts), sg]);
    const body = "f.req=" + encodeURIComponent(JSON.stringify([[["Fbv4je", inner, null, "generic"]]]));
    const r = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded;charset=UTF-8", "User-Agent": UA }, body, signal: AbortSignal.timeout(8000) });
    const t = await r.text();
    const arr = JSON.parse(t.split("\n\n")[1]);
    const res = JSON.parse(arr[0][2]);
    const url = String(res[1] ?? "");
    return /^https?:\/\//.test(url) ? url : null;
  } catch { return null; }
}
async function ogImage(u: string): Promise<string | null> {
  try {
    const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (compatible; MapTecBot/1.0; +https://www.maptec.com.br)", Accept: "text/html" }, redirect: "follow", signal: AbortSignal.timeout(9000) });
    if (!r.ok) return null;
    const html = (await r.text()).slice(0, 200000);
    const metas = html.match(/<meta[^>]+>/gi) ?? [];
    for (const key of ["og:image", "twitter:image"]) {
      for (const m of metas) {
        if (!new RegExp(`(property|name)=["']${key}["']`, "i").test(m)) continue;
        const c = m.match(/content=["']([^"']+)["']/i)?.[1];
        if (!c) continue;
        const abs = new URL(ent(c), r.url).toString();
        if (/^https:\/\//.test(abs) && abs.length <= 600 && !/googleusercontent\.com\/.*=w\d+$/.test(abs)) return abs;
      }
    }
    return null;
  } catch { return null; }
}
async function fazImagens(sb: ReturnType<typeof createClient>, max: number, orcamentoMs: number) {
  const ini = Date.now(), rel: Record<string, unknown>[] = [];
  const { data } = await sb.from("maptec_noticias").select("id,url,url_final,img_tentativas").is("imagem", null).lt("img_tentativas", 2)
    .gt("publicado_em", new Date(Date.now() - 3 * 864e5).toISOString()).order("publicado_em", { ascending: false }).limit(max);
  const fila = [...(data ?? [])];
  const trabalha = async () => {
    while (fila.length && Date.now() - ini < orcamentoMs) {
      const n = fila.shift()!;
      let final = n.url_final as string | null;
      if (!final) final = n.url.startsWith("https://news.google.com/") ? await resolveGoogle(n.url) : n.url;
      const img = final ? await ogImage(final) : null;
      await sb.from("maptec_noticias").update({ imagem: img, url_final: final, img_tentativas: img ? n.img_tentativas : n.img_tentativas + 1 }).eq("id", n.id)
        .then(() => {}, () => {});
      rel.push({ id: n.id, final: final?.slice(0, 70), img: img ? img.slice(0, 70) : null });
    }
  };
  await Promise.all([trabalha(), trabalha(), trabalha(), trabalha()]);
  return rel;
}

Deno.serve(async (req) => {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const debug = new URL(req.url).searchParams.get("debug") === "1";
  if (new URL(req.url).searchParams.get("img") === "1") { const n = Math.min(40, Number(new URL(req.url).searchParams.get("n") ?? 6)); return new Response(JSON.stringify({ imagens: await fazImagens(sb, n, 100000) }), { headers: { "content-type": "application/json" } }); }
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
  const imgs = await fazImagens(sb, 24, 80000);
  return new Response(JSON.stringify({ ok: true, imagens: imgs.length, lidas: todas.length, unicas: unicas.length, gravadas, fontes: debug ? rel : undefined }), { headers: { "content-type": "application/json" } });
});
