// Busca local do Mapbot (sem IA, custo zero). Módulo puro: não usa Deno nem rede, para poder ser testado com tests/mapbot_busca.mjs.
// 18/12/2026: casamento por PALAVRA (antes era por trecho de texto: "dia" casava com "média" e qualquer pergunta fora do
// assunto devolvia itens de "Média tensão"). Agora palavras curtas só casam inteiras, as demais casam pelo começo da palavra,
// e o glossário só entra se a palavra bater no TERMO ou no SINÔNIMO (categoria e definição sozinhas não bastam).

export const semAc = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export const PARADA = new Set("para como qual quais isso esse essa sobre fazer serve quero onde quando porque muito mais tem uma uns umas voce voces pode posso preciso saber significa significado".split(" "));
export const PARADA2 = new Set("de da do das dos com sem que por em no na nos nas ao aos ou um uma uns umas meu minha seu sua ver mim tenho ha me favor ajuda queria gostaria procuro procurar achar acho falar fala explica explique conta quem existe existem".split(" "));
export const stem = (w: string) => (w.length > 5 ? w.replace(/(es|s)$/, "") : w);
export const corta = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "…");

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// palavra de até 3 letras (sem número): só inteira. Demais: pelo começo da palavra ("inversor" acha "inversores").
export const regexPalavra = (t: string) => new RegExp(/\d/.test(t) || t.length >= 4 ? `(^|[^a-z0-9])${esc(t)}` : `(^|[^a-z0-9])${esc(t)}($|[^a-z0-9])`);

export type Base = { gl: any[]; faq: any[]; fab: any[]; emp: any[] };

export function prepara(gl: any[], faq: any[], fab: any[], emp: any[]): Base {
  return {
    gl: (gl ?? []).map((g: any) => ({ ...g, _t: semAc(g.termo ?? ""), _s: semAc(g.sinonimos ?? ""), _c: semAc(g.categoria ?? ""), _d: semAc(g.definicao ?? "") })),
    faq: (faq ?? []).map((f: any) => ({ ...f, _p: semAc(f.pergunta ?? ""), _g: semAc(f.gatilhos ?? ""), _r: semAc(f.resposta ?? "") })),
    fab: (fab ?? []).map((f: any) => ({ ...f, _n: semAc(f.nome ?? ""), _s: semAc(String(f.segmento ?? "")) })),
    emp: (emp ?? []).map((e: any) => ({ ...e, _n: semAc(e.nome ?? ""), _s: semAc(String(e.segmentos ?? "")), _c: semAc(e.cidade ?? "") })),
  };
}

export function respostaLocal(pergunta: string, B: Base): string | null {
  const nq = semAc(pergunta).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  const toks = [...new Set(nq.split(" ").filter((w) => (w.length >= 3 || /\d/.test(w)) && !PARADA.has(w) && !PARADA2.has(w)).map(stem))].slice(0, 8);
  if (!toks.length) return null;
  const re = toks.map(regexPalavra);
  const tem = (campo: string, i: number) => re[i].test(campo);
  const pont = (campo: string, i: number, peso: number) => (tem(campo, i) ? peso : 0);
  const frase = nq.length >= 4 ? regexPalavra(nq) : null; // a pergunta inteira aparece no campo

  const G = B.gl.map((g: any) => {
    let s = 0, achou = 0, forte = 0;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      const pt = pont(g._t, i, g._t === t ? 12 : 7), ps = pont(g._s, i, 5);
      const p = pt + ps + pont(g._c, i, 3) + pont(g._d, i, 1.5);
      if (p) achou++;
      if (pt || ps) forte++;
      s += p;
    }
    if (achou === toks.length && toks.length > 1) s += 6;
    if (frase && frase.test(g._t)) s += 10;
    // só vale se alguma palavra bateu no termo/sinônimo, ou se TODAS as palavras (2 ou mais) apareceram no verbete
    const vale = forte > 0 || (achou === toks.length && toks.length > 1);
    return [g, vale ? s : 0] as [any, number];
  }).filter((x) => x[1] >= 3).sort((a, b) => b[1] - a[1]);

  const F = B.faq.map((f: any) => {
    let s = 0, naPergunta = 0;
    for (let i = 0; i < toks.length; i++) {
      const p = pont(f._p, i, 4) + pont(f._g, i, 4);
      if (p) naPergunta++;
      s += p + pont(f._r, i, 1);
    }
    if (frase && frase.test(f._g)) s += 10;
    return [f, naPergunta || (frase && frase.test(f._g)) ? s : 0] as [any, number];
  }).filter((x) => x[1] >= 4).sort((a, b) => b[1] - a[1]);

  const FB = B.fab.map((f: any) => {
    let s = 0;
    for (let i = 0; i < toks.length; i++) s += pont(f._n, i, 8) + pont(f._s, i, 3);
    return [f, s] as [any, number];
  }).filter((x) => x[1] >= 3).sort((a, b) => b[1] - a[1]);

  const EM = B.emp.map((e: any) => {
    let s = 0;
    for (let i = 0; i < toks.length; i++) s += pont(e._n, i, 8) + pont(e._s, i, 3) + pont(e._c, i, 4);
    return [e, s] as [any, number];
  }).filter((x) => x[1] >= 3).sort((a, b) => b[1] - a[1]);

  const gTop = G[0]?.[1] ?? 0, fTop = F[0]?.[1] ?? 0;
  if (!gTop && !fTop && !FB.length && !EM.length) return null;
  if (fTop >= 10 && fTop >= gTop * 0.8 && !FB.length) return String(F[0][0].resposta).slice(0, 1000);
  const partes: string[] = [`Sobre “${pergunta.slice(0, 60)}” encontrei isto no MapTec:`];
  if (G.length) partes.push(G.slice(0, 3).map((x) => `• ${x[0].termo} (${x[0].categoria}): ${corta(String(x[0].definicao), 230)}`).join("\n"));
  const rel = G.slice(3, 15).map((x) => x[0].termo);
  if (rel.length) partes.push(`Termos relacionados: ${rel.join(", ")}.`);
  if (FB.length) partes.push(`Fabricantes: ${FB.slice(0, 4).map((x) => x[0].nome).join(", ")}${FB.length > 4 ? ` (+${FB.length - 4})` : ""}. Veja o suporte pelo mapa.`);
  if (EM.length) partes.push(`Empresas e profissionais (${EM.length}): ${EM.slice(0, 3).map((x) => `${x[0].nome}${x[0].cidade ? " - " + x[0].cidade + "/" + (x[0].uf ?? "") : ""}`).join("; ")}. Use “Localizar empresa” para ver todos.`);
  if (F.length && fTop >= 6) partes.push(`Veja também: ${F.slice(0, 2).map((x) => x[0].pergunta).join(" · ")}`);
  if (G.length) partes.push(`Para a explicação completa de um termo, pergunte “o que é” e o nome dele.`);
  return partes.join("\n\n");
}
