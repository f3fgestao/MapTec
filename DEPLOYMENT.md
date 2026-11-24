# Deploy do MapTec

> **24/11/2026:** o domínio oficial e único passou a ser **www.maptec.com.br** (seção 20 do PROMPT). O roteiro abaixo é o histórico do `.app.br`, que agora só redireciona 301. Passos do `.com.br`: `docs/ESPELHO_MAPTEC_COM_BR.md`.

## Cloudflare Pages (Free)
- Projeto: `maptec`, ligado ao GitHub privado `maptec` (deploy a cada push na `main`).
- Build: comando `node scripts/build.mjs`, pasta de saída `dist`.
- Manual (sem GitHub): `npx wrangler pages deploy dist --project-name maptec --branch main` (precisa de `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no ambiente).
- Domínios personalizados: `www.maptec.app.br` (principal) e `maptec.app.br` → redireciona 301 para `www` (Regra de redirecionamento da zona).

## DNS (Registro.br → Cloudflare)
1. Cloudflare → Add a domain → `maptec.app.br` → plano Free. Ela mostra 2 nameservers (ex.: `xxx.ns.cloudflare.com`).
2. Registro.br → Domínios → `maptec.app.br` → DNS → "Alterar servidores DNS" → trocar `a.auto.dns.br` / `b.auto.dns.br` pelos 2 da Cloudflare → Salvar.
3. Esperar a Cloudflare marcar o domínio como "Active" (minutos a algumas horas).
4. Pages → maptec → Custom domains → adicionar `www.maptec.app.br` e `maptec.app.br` (a Cloudflare cria os CNAME sozinha).

## Supabase
- Migrações em `supabase/migrations/` (aplicadas pelo conector do Supabase).
- Edge Functions: `maptec-pagamentos` e `maptec-webhook` (verify_jwt desligado; elas mesmas conferem token, root com 2FA ou assinatura do webhook).
- Secrets das Edge Functions (painel → Edge Functions → Secrets): chaves do gateway quando escolhido; `RESEND_API_KEY` para e-mails.
- Segredo do webhook do sandbox: no Vault (`maptec_webhook_simulado`).
- Plano grátis pausa por inatividade: o Worker `maptec-cron` faz o ping diário.

## Worker diário
```bash
cd cloudflare/maptec-cron && npx wrangler deploy
```
Roda todo dia às 06h (Brasília): `maptec_ping` + régua de cobrança + envio da fila de e-mails.

## Importar a BASE
Coloque `SUPABASE_SERVICE_ROLE_KEY` no `.env` e rode `python scripts/importar_base.py` (ou use Empresas e BASE → Importar no admin).
