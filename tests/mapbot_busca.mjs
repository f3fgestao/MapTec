// Testa a busca local do Mapbot (supabase/functions/maptec-mapbot/busca.ts), sem IA. Uso: node tests/mapbot_busca.mjs
// Parte 1: dados de exemplo (offline). Parte 2: glossário e FAQ reais, lidos com a chave pública do site (só leitura).
// Criado em 18/12/2026 por causa de "que dia é hoje" devolvendo itens de "Média tensão" ("dia" casava com "média").
import { prepara, respostaLocal } from "../supabase/functions/maptec-mapbot/busca.ts";

let falhas = 0, total = 0;
const ok = (n, c, x = "") => { total++; if (!c) falhas++; console.log(`${c ? "✔" : "✘"} ${n}${x ? " — " + x : ""}`); };

// ===== Parte 1: dados de exemplo =====
const gl = [
  { termo: "Chave seccionadora", sinonimos: "seccionadora, faca", categoria: "Média tensão", definicao: "Chave usada para isolar partes da rede de média tensão e garantir o seccionamento visível." },
  { termo: "Cabo isolado de média tensão", sinonimos: "cabo mt", categoria: "Média tensão", definicao: "Cabo com isolação sólida, em geral de XLPE ou EPR." },
  { termo: "Média tensão", sinonimos: "mt", categoria: "Conceitos", definicao: "Faixa de tensão entre 1 kV e 36 kV na distribuição." },
  { termo: "Inversor", sinonimos: "inversor solar, inversor fotovoltaico", categoria: "Solar", definicao: "Converte a corrente contínua dos módulos em alternada." },
  { termo: "NR-35", sinonimos: "nr35, trabalho em altura", categoria: "Normas", definicao: "Norma regulamentadora do trabalho em altura." },
  { termo: "Diagrama unifilar", sinonimos: "unifilar", categoria: "Projeto", definicao: "Representação simplificada de uma instalação elétrica." },
  { termo: "Demanda", sinonimos: "", categoria: "Tarifação", definicao: "Potência média solicitada, medida em kW, e cobrada hoje conforme a modalidade." },
];
const faq = [{ pergunta: "Quanto custa?", gatilhos: "quanto custa, preco, valor", resposta: "O Leitor é grátis; os planos pagos estão na página de assinatura." }];
const fab = [{ nome: "Growatt", segmento: "inversores", ufs: ["SP"], site: "" }];
const B = prepara(gl, faq, fab, []);

const R = (q) => respostaLocal(q, B);
ok('"que dia é hoje" NÃO devolve glossário (era o erro)', R("que dia é hoje") === null, String(R("que dia é hoje")).slice(0, 80));
ok('"qual o dia da semana" NÃO devolve glossário', R("qual o dia da semana") === null);
ok('"mês que vem" NÃO devolve glossário', R("mês que vem") === null);
ok('"o que é média tensão" acha Média tensão', /Média tensão/.test(R("o que é média tensão") || ""));
ok('"cabo mt" acha o cabo de média tensão', /Cabo isolado/.test(R("cabo mt") || ""));
ok('"inversores" acha Inversor (começo da palavra)', /Inversor/.test(R("inversores") || ""));
ok('"nr35" acha NR-35', /NR-35/.test(R("nr35") || ""));
ok('"o que é NR-35" acha NR-35', /NR-35/.test(R("o que é NR-35") || ""));
ok('"unifilar" acha o diagrama', /Diagrama unifilar/.test(R("unifilar") || ""));
ok('"quanto custa" responde pelo FAQ', /Leitor é grátis/.test(R("quanto custa") || ""));
ok('"telefone da Growatt" acha o fabricante', /Growatt/.test(R("telefone da Growatt") || ""));
ok('"diagrama" não traz itens só porque a definição tem "dia" dentro de outra palavra', !/Chave seccionadora/.test(R("diagrama") || ""));
ok('"hoje" sozinho (só aparece numa definição) não devolve nada', R("hoje") === null);

// siglas curtas (21/12/2026)
const sg = (termo, sinonimos, definicao = "x") => ({ termo, sinonimos, categoria: "Siglas", definicao });
const BS = prepara([
  sg("DR", "idr, dispositivo dr"), sg("TC", "transformador de corrente"), sg("TE", "tarifa de energia"),
  sg("TP", "transformador de potencial"), sg("PT", "permissao de trabalho"), sg("GD I", "gd1, gd i"),
  sg("GD II", "gd2, gd ii"), sg("O&M", "operacao e manutencao, om"),
  sg("Média tensão", "mt"), sg("Setpoint", "sp"), sg("Corrente nominal", "in"), sg("Saída digital", "do"),
  sg("Drenagem", "", "Escoamento de água."),
], [], [], []);
const S = (q) => respostaLocal(q, BS) || "";
const primeiro = (q) => S(q).match(/• (.+?) \(/)?.[1];
for (const t of ["DR", "TC", "TE", "TP", "PT", "GD I", "GD II", "O&M"]) {
  for (const q of [t, `o que é ${t}`, `o que significa ${t}?`]) ok(`"${q}" acha ${t} primeiro`, primeiro(q) === t, String(primeiro(q)));
}
ok('"o que é O & M" (com espaços) acha O&M', primeiro("o que é O & M") === "O&M");
ok('"como instalar um DR" acha DR', /• DR /.test(S("como instalar um DR")));
ok('"regra da GD II" acha GD II', primeiro("regra da GD II") === "GD II");
ok('"DR" não casa por começo de palavra (Drenagem)', !/Drenagem/.test(S("DR")));
ok('"o que é MT" acha pelo sinônimo', primeiro("o que é MT") === "Média tensão");
ok('sigla que é só sinônimo não entra em frase com outro assunto', !/Setpoint/.test(S("instalador em SP")));
ok('"vou te ligar" não vira TE', !/• TE /.test(S("vou te ligar")));
for (const q of ["de", "da", "em", "no", "ou", "os", "as", "um", "do", "o que é do", "que dia é hoje", "qual o dia da semana"]) ok(`"${q}" não devolve nada`, S(q) === "", S(q).slice(0, 60));

// ===== Parte 2: dados reais (só leitura, chave pública do site) =====
const SBU = "https://nmzifhqivuhdfwlelmxp.supabase.co", KEY = "sb_publishable_GxUpz4jXiJ-j6QwmZFJJ0g_55uHUN9e";
const H = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
try {
  let glR = [];
  for (let off = 0; off < 5000; off += 1000) {
    const r = await fetch(`${SBU}/rest/v1/rpc/maptec_glossario_publico`, { method: "POST", headers: H, body: JSON.stringify({ p_offset: off, p_limit: 1000 }) });
    const j = await r.json(); if (!Array.isArray(j) || !j.length) break; glR = glR.concat(j); if (j.length < 1000) break;
  }
  const faqR = await (await fetch(`${SBU}/rest/v1/maptec_faq?select=pergunta,gatilhos,resposta&ativo=eq.true`, { headers: H })).json();
  const fabR = await (await fetch(`${SBU}/rest/v1/maptec_fabricantes?select=nome,segmento,ufs,site&ativo=eq.true&limit=1000`, { headers: H })).json();
  ok(`dados reais lidos (${glR.length} termos, ${faqR.length} perguntas, ${fabR.length} fabricantes)`, glR.length > 100 && Array.isArray(faqR) && Array.isArray(fabR));
  const BR = prepara(glR, faqR, fabR, []);
  const RR = (q) => respostaLocal(q, BR);
  ok('[real] "que dia é hoje" não devolve nada', RR("que dia é hoje") === null, String(RR("que dia é hoje")).slice(0, 100));
  for (const t of ["DR", "TC", "TE", "TP", "PT", "GD I", "GD II", "O&M"]) {
    const a = RR(t) || "", b = RR(`o que é ${t}`) || "";
    ok(`[real] "${t}" e "o que é ${t}" trazem o termo primeiro`, [a, b].every((x) => x.match(/• (.+?) \(/)?.[1] === t), (b.match(/• (.+?) \(/)?.[1]) ?? "sem resultado");
  }
  for (const q of ["qual o dia da semana", "de", "em", "no", "ou", "os", "as", "um"]) ok(`[real] "${q}" não devolve nada`, RR(q) === null, String(RR(q)).slice(0, 80));
  ok('[real] "o que é média tensão" responde', /m[ée]dia tens/i.test(RR("o que é média tensão") || ""));
  ok('[real] "megômetro" responde', (RR("o que é megômetro") || "").length > 20);
  ok('[real] "inversor" responde', /nversor/.test(RR("inversor") || ""));
  ok('[real] "telefone da Growatt" cita Growatt', /Growatt/.test(RR("telefone da Growatt") || ""));
} catch (e) { ok("dados reais lidos", false, String(e).slice(0, 120)); }

console.log(`\n${total - falhas}/${total} verificações OK`);
process.exit(falhas ? 1 : 0);
