// Confere se os endereços de assets/links-dados.js respondem. Uso: node scripts/conferir_links.mjs
// "protegido" = o site existe, mas barra robôs (403/429); "FALHOU" = conferir no navegador.
import "../assets/links-dados.js";

const urls = [...new Map(globalThis.MT_LINKS.secoes.flatMap((s) => s.itens).map((i) => [i.url, i.nome])).entries()];
const ver = async ([url, nome]) => {
  try {
    const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(25000), headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36", "Accept-Language": "pt-BR" } });
    return { nome, url, st: r.ok ? "ok" : [403, 429].includes(r.status) ? "protegido" : "FALHOU", info: r.status, final: r.url };
  } catch (e) { return { nome, url, st: "FALHOU", info: e.cause?.code || e.name }; }
};
const R = [];
for (let i = 0; i < urls.length; i += 8) R.push(...(await Promise.all(urls.slice(i, i + 8).map(ver))));
for (const r of R.filter((x) => x.st !== "ok")) console.log(`${r.st.padEnd(9)} ${r.info} ${r.nome} — ${r.url}`);
const n = (s) => R.filter((r) => r.st === s).length;
console.log(`\n${R.length} endereços: ${n("ok")} ok, ${n("protegido")} protegidos contra robô, ${n("FALHOU")} com falha`);
process.exit(n("FALHOU") ? 1 : 0);
