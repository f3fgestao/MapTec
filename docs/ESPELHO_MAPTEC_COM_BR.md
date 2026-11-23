# Espelho: www.maptec.app.br → www.maptec.com.br

Criado em 23/11/2026. Descreve como o site oficial (`www.maptec.app.br`) é montado e publicado, para que o endereço `www.maptec.com.br` seja um espelho idêntico dele.

**Situação em 23/11/2026:** o domínio `maptec.com.br` ainda **não está configurado** em lugar nenhum (nem no código, nem no Cloudflare, até onde há registro). Este arquivo documenta o caminho; a ligação do domínio depende de ações na conta do Cloudflare e no Registro.br (ver "Passos").

## O que é espelhado

Um só projeto Cloudflare Pages (`maptec`, endereço técnico `maptec-eim.pages.dev`) serve o site. Espelhar = ligar um segundo domínio **ao mesmo projeto**, sem copiar código. Assim os dois endereços mostram sempre a mesma versão.

| Peça | Onde está | Espelha sozinha? |
|---|---|---|
| Site (HTML, imagens, `assets/marca`) | pasta `dist/`, gerada por `scripts/build.mjs` e publicada por `npm run deploy` | Sim, é o mesmo deploy |
| Banco e funções (Supabase `nmzifhqivuhdfwlelmxp`) | `supabase/` | Sim, o site chama a mesma URL do Supabase |
| Painel `/admin` | `admin.html` (noindex, no-store) | Sim; ver "Cuidados" |
| Cron (Worker) | `cloudflare/` | Não depende do domínio |
| E-mail `contato@maptec.app.br` | Cloudflare Email Routing | **Não.** O domínio novo precisa do próprio e-mail |

## Passos (ações fora do código)

1. **Titularidade:** confirmar que `maptec.com.br` está registrado no Registro.br e em nome de quem (hoje o `.app.br` é PF da Raquel).
2. **Zona no Cloudflare:** adicionar `maptec.com.br` na conta Maptecadm e trocar os servidores de nomes no Registro.br pelos que o Cloudflare indicar.
3. **Pages → projeto `maptec` → Domínios personalizados:** adicionar `www.maptec.com.br`. O Cloudflare cria o CNAME e o certificado HTTPS sozinho.
4. **Raiz:** regra de redirecionamento `maptec.com.br` → `https://www.maptec.com.br` (igual à que existe para o `.app.br`).
5. **Supabase → Authentication → URL Configuration:** incluir `https://www.maptec.com.br/**` nas Redirect URLs e como origem permitida, senão o login do painel e o convite falham no domínio novo.
6. **E-mail:** configurar `contato@maptec.com.br` no Email Routing (ou manter só o `.app.br` nos textos).
7. **Conferir:** abrir os dois endereços e comparar com `curl -s URL | md5sum` (devem ser iguais).

## Decisão pendente: espelho puro ou redirecionamento

Dois endereços com o mesmo conteúdo, sem marcação, fazem o Google tratar um como cópia do outro e dividem a posição na busca. Escolher:

- **Espelho com canônico (recomendado se os dois devem abrir o site):** o `.app.br` é o canônico. Colocar `<link rel="canonical" href="https://www.maptec.app.br/...">` no `index.html`. Hoje o código não tem canônico nem referência ao `.com.br`.
- **Redirecionamento 301** de `maptec.com.br` para `www.maptec.app.br`: mais simples, mas deixa de ser um espelho.
- **Trocar o canônico para o `.com.br`:** só se a marca migrar de vez; exige mexer em `index.html` (7 ocorrências de `maptec.app.br`) e `admin.html` (3).

## Como publicar (vale para os dois endereços)

```
set -a; . ./.env; set +a
npm run deploy          # produção (www.maptec.app.br e, depois do passo 3, www.maptec.com.br)
npm run deploy:testes   # testes.maptec-eim.pages.dev (noindex)
npm run deploy:admin    # volta o www para "Em breve" + painel
```

Também há `Deploy TESTE.bat` e `Deploy PRODUCAO.bat` (pedem confirmação) e o fluxo manual do GitHub Actions `.github/workflows/deploy.yml` (produção só com a palavra PUBLICAR; precisa dos segredos `CLOUDFLARE_API_TOKEN` e `CLOUDFLARE_ACCOUNT_ID` no GitHub).

## Cuidados

- O `/admin` passaria a existir nos dois domínios. Se o painel só deve abrir no `.app.br`, bloquear `/admin` no `.com.br` com regra do Cloudflare.
- Trocar de endereço **não** apaga a sessão do painel por engano: o login é guardado por domínio, então no `.com.br` a diretora entra de novo uma vez.
- Nada do espelho usa `_arquivo/` nem `_dados/` (ignorados pelo git e pelo site).
