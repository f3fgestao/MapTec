# Domínio oficial: www.maptec.com.br

Atualizado em 24/11/2026 (seção 20 do `PROMPT_CLAUDE_CODE.md`, que vale sobre a versão de 23/11 deste arquivo, quando o plano era um espelho).

**Decisão do FC:** `www.maptec.com.br` é o endereço **oficial e único** do MapTec. O `maptec.app.br` fica só de **contingência**: redireciona 301 para o `.com.br` e não aparece em nenhum texto, link, e-mail, metadado, manifest, Open Graph ou canônico. Não apagar a zona nem o registro do `.app.br` sem decisão do FC.

## Como fica

| Peça | Situação |
|---|---|
| Site (`dist/`, gerado por `scripts/build.mjs`) | Um só projeto Pages `maptec` (`maptec-eim.pages.dev`) ligado a `www.maptec.com.br` |
| Canônico | `https://www.maptec.com.br/...` no `index.html` e em `privacidade.html` (as páginas `noindex` não precisam) |
| `sitemap.xml` / `robots.txt` | Já apontam para o `.com.br` |
| `maptec.com.br` (raiz) | 301 → `https://www.maptec.com.br` (mesmo caminho) |
| `maptec.app.br` e `www.maptec.app.br` | 301 → mesmo caminho em `https://www.maptec.com.br` (inclusive `/admin` e `/convite/...`) |
| E-mail | `contato@maptec.com.br` no Email Routing, mesmo destino do atual. `contato@maptec.app.br` continua encaminhando, mas não aparece mais |
| Banco e funções (Supabase `nmzifhqivuhdfwlelmxp`) | Sem mudança no código; só a configuração de Auth (abaixo) |
| Cron (Worker em `cloudflare/`) | Não depende do domínio |
| "Em breve" | Continua valendo até o FC mandar abrir; o `.com.br` também mostra "Em breve" e o `/admin` segue funcionando |

## Passos fora do código (FC)

1. **Cloudflare:** adicionar `maptec.com.br` na conta Maptecadm (plano Free). O Cloudflare mostra 2 nameservers.
2. **Registro.br:** em `maptec.com.br` → DNS → "Alterar servidores DNS", trocar `a.auto.dns.br` / `b.auto.dns.br` pelos 2 do Cloudflare.
3. **Token da API** (`CLOUDFLARE_API_TOKEN` no `.env` e no GitHub): incluir a zona `maptec.com.br` com as mesmas permissões da zona `.app.br` (DNS, regras de redirecionamento, Email Routing) além do Pages.
4. **Supabase → Authentication → URL Configuration:** Site URL = `https://www.maptec.com.br`; em Redirect URLs, adicionar `https://www.maptec.com.br/**` (manter o `.app.br` só enquanto houver convites antigos pendentes).

## Passos quando a zona estiver ativa (Claude)

1. Pages → `maptec` → Domínios personalizados: adicionar `www.maptec.com.br` (CNAME e HTTPS automáticos).
2. Regra de redirecionamento na zona `.com.br`: raiz → `https://www.maptec.com.br`, mantendo caminho e query.
3. Regra de redirecionamento na zona `.app.br`: raiz e www → `https://www.maptec.com.br` com o mesmo caminho (substitui a regra atual raiz → www do `.app.br`).
4. Email Routing em `maptec.com.br`: `contato@` → mesmo destino do `.app.br`.
5. Publicar ainda em "Em breve" (`npm run deploy:admin`) e conferir no ar: `https://www.maptec.com.br`, `https://maptec.com.br`, `https://www.maptec.app.br/qualquer` (deve dar 301 para o `.com.br`) e `/admin`.

## Como publicar

```
set -a; . ./.env; set +a
npm run deploy:admin    # www em "Em breve" + painel + convite
npm run deploy:testes   # site completo no endereço de testes (noindex)
npm run deploy          # reabre o site completo no www (só a pedido do FC)
```

## Cuidados

- O login do painel é guardado por domínio: no `.com.br` a diretora entra de novo uma vez.
- Convites enviados com link `.app.br` continuam funcionando pelo 301, desde que o Supabase ainda aceite o `.app.br` nas Redirect URLs.
- Nada do site usa `_arquivo/` nem `_dados/` (ignorados pelo git e pelo site).
