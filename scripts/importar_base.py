"""Importa a BASE de empresas (cnpj/base_energia_completa.csv) para maptec_empresas.

- As empresas que já estão em empresas.json entram como 'aprovada' (lista principal).
- sel.json define a lista principal/reserva de cada UF; o resto entra como 'base'.
- Não muda status já decidido no admin (o upsert só atualiza dados cadastrais).
Uso:  python scripts/importar_base.py      (lê SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY do .env)
"""
import csv, json, os, re, sys, urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
env = {}
for linha in (RAIZ / ".env").read_text(encoding="utf-8").splitlines():
    if "=" in linha and not linha.strip().startswith("#"):
        k, v = linha.split("=", 1)
        env[k.strip()] = v.strip().strip('"')
URL, CHAVE = env["SUPABASE_URL"], env["SUPABASE_SERVICE_ROLE_KEY"]

PEQ = {"de", "da", "do", "das", "dos", "e", "em", "para", "a", "o"}
SIGLAS = {"LTDA", "ME", "EPP", "SA", "S/A", "EIRELI", "PCH", "GD", "BESS"}
def titulo(s):
    out = []
    for i, w in enumerate(s.split()):
        if w.upper() in SIGLAS: out.append(w.upper())
        elif i and w.lower() in PEQ: out.append(w.lower())
        else: out.append(w.capitalize())
    return " ".join(out)

def fone(t):
    d = re.sub(r"\D", "", t or "")
    if len(d) == 10: return f"({d[:2]}) {d[2:6]}-{d[6:]}"
    if len(d) == 11: return f"({d[:2]}) {d[2:7]}-{d[7:]}"
    return None

aprovadas = {e["c"]: e for e in json.load(open(RAIZ / "empresas.json", encoding="utf-8"))}
sel = {s["cnpj"]: s["lista"].lower() for s in json.load(open(RAIZ / "cnpj/sel.json", encoding="utf-8"))}

linhas = []
for r in csv.DictReader(open(RAIZ / "cnpj/base_energia_completa.csv", encoding="utf-8-sig"), delimiter=";"):
    a = aprovadas.get(r["cnpj"])
    linhas.append({
        "cnpj": r["cnpj"], "razao": r["razao"],
        "fantasia": a["n"] if a else titulo(r["fantasia"] or r["razao"]),
        "telefones": a["t"] if a else [x for x in (fone(r["tel"]), fone(r["tel2"])) if x],
        "email": (r["email"] or "").lower() or None,
        "uf": r["uf"], "cidade": a["ci"] if a else titulo(r["cidade"]), "grupo": r["grupo"],
        "ano": r["inicio"][-4:] if r["inicio"] else None, "porte": r["porte"], "capital": r["capital"] or None,
        "cnae": r["cnae"], "cnaes": r["cnaes"], "pontuacao": r["score"] or None,
        "lista": "principal" if a else sel.get(r["cnpj"], "base"),
        "status": "aprovada" if a else "pre_selecionada",
    })

def rpc(lote):
    req = urllib.request.Request(f"{URL}/rest/v1/rpc/maptec_importar_base", data=json.dumps({"p_linhas": lote}).encode(),
        headers={"apikey": CHAVE, "Authorization": f"Bearer {CHAVE}", "Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=120) as r: return json.loads(r.read())

total = 0
for i in range(0, len(linhas), 1000):
    total += rpc(linhas[i:i + 1000])
    print(f"{min(i + 1000, len(linhas))}/{len(linhas)}", file=sys.stderr)
print(f"Importadas/atualizadas: {total} | aprovadas no app: {sum(l['status'] == 'aprovada' for l in linhas)}")
