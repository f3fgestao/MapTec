// Adaptadores de gateway Pix do MapTec. Hoje só o "simulado" (sandbox) funciona de ponta a ponta;
// o gateway real (Asaas, Efí ou API Pix de banco PJ) entra aqui quando o FC escolher.
// Chaves reais: secrets das Edge Functions (painel do Supabase). Nunca no front nem no repositório.

export type Autorizacao = { gateway_id: string; qr_payload: string; expira_em: string };
export type Cobranca = { gateway_id: string; txid: string; qr_payload: string; expira_em: string | null };
export type Evento = { evento_id: string; tipo: string; ref: string; payload: Record<string, unknown> };

export interface Gateway {
  nome: string;
  criarAutorizacao(a: { id: string; valor: number; dia: number; descricao: string }): Promise<Autorizacao>;
  criarCobranca(c: { id: string; valor: number; descricao: string; vencimento?: string | null; minutos?: number }): Promise<Cobranca>;
  verificar(req: Request, bruto: string, segredo: string): Promise<boolean>;
  normalizar(corpo: Record<string, unknown>): Evento[];
}

// ---------- BR Code (EMV) para o QR do sandbox ----------
const campo = (id: string, v: string) => id + String(v.length).padStart(2, "0") + v;
function crc16(s: string) {
  let c = 0xffff;
  for (const ch of new TextEncoder().encode(s)) {
    c ^= ch << 8;
    for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff;
  }
  return c.toString(16).toUpperCase().padStart(4, "0");
}
export function brcode(chave: string, valor: number, txid: string, recorrente = false) {
  const mai = campo("00", "br.gov.bcb.pix") + campo("01", chave) + (recorrente ? campo("02", "Autorizacao Pix Automatico") : "");
  const corpo = campo("00", "01") + campo("01", "12") + campo("26", mai) + campo("52", "0000") + campo("53", "986") +
    campo("54", valor.toFixed(2)) + campo("58", "BR") + campo("59", "MAPTEC SANDBOX") + campo("60", "GOIANIA") +
    campo("62", campo("05", txid.replace(/[^A-Za-z0-9]/g, "").slice(0, 25) || "***")) + "6304";
  return corpo + crc16(corpo);
}

export async function hmac(segredo: string, texto: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(texto));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

const simulado: Gateway = {
  nome: "simulado",
  async criarAutorizacao(a) {
    const id = "aut_" + crypto.randomUUID().replaceAll("-", "").slice(0, 20);
    return { gateway_id: id, qr_payload: brcode("sandbox@maptec.app.br", a.valor, id, true), expira_em: new Date(Date.now() + 864e5).toISOString() };
  },
  async criarCobranca(c) {
    const id = "cob_" + crypto.randomUUID().replaceAll("-", "").slice(0, 20);
    const expira = c.vencimento ? null : new Date(Date.now() + (c.minutos ?? 30) * 6e4).toISOString();
    return { gateway_id: id, txid: id, qr_payload: brcode("sandbox@maptec.app.br", c.valor, id), expira_em: expira };
  },
  async verificar(req, bruto, segredo) {
    const sig = req.headers.get("x-maptec-assinatura") ?? "";
    return !!segredo && iguais(sig, await hmac(segredo, bruto));
  },
  normalizar(corpo) {
    return [{ evento_id: String(corpo.id), tipo: String(corpo.tipo), ref: String(corpo.ref ?? ""), payload: (corpo.dados as Record<string, unknown>) ?? {} }];
  },
};

const pendente = (nome: string): Gateway => {
  const erro = () => { throw new Error(`Gateway ${nome} ainda não configurado: aguardando escolha do FC e o CNPJ do responsável legal`); };
  return { nome, criarAutorizacao: erro, criarCobranca: erro, verificar: async () => false, normalizar: () => [] };
};

export function gateway(nome: string): Gateway {
  if (nome === "simulado") return simulado;
  return pendente(nome); // "asaas" | "efi" | "banco": implementar após a escolha
}
