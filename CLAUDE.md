# Instruções do projeto

- Responda sempre em português do Brasil, inclusive planos, perguntas, resumos e mensagens de commit.
- O pedido completo deste projeto está em PROMPT_CLAUDE_CODE.md.

## Segundo cérebro

- As decisões e a gestão do MapTec estão em `C:\@\_SegundoCerebro-FC\Prancheta\MapTec.md` e `C:\@\_SegundoCerebro-FC\Prancheta\MapTec - Gestão do portal.md`. Leia os dois antes de qualquer tarefa grande.
- Nunca altere nada no segundo cérebro (`C:\@\_SegundoCerebro-FC`) sem pedido explícito do usuário.

## Estrutura de pastas

- App na raiz; código auxiliar em `scripts/`, `supabase/`, `cloudflare/` e `tests/`; base filtrada em `cnpj/`. Detalhes em COMECE_AQUI.md ("Estrutura de pastas").
- `_arquivo/AAAA-MM-DD/` guarda o que saiu nas faxinas, e `_dados/` guarda as bases pesadas. Os dois ficam no .gitignore: nunca vão ao git nem ao site, e nada do app pode depender deles.

## Onde trabalhar e onde publicar

- Trabalhe somente dentro de `C:\@\MapTec` (e só leitura em `C:\@\_SegundoCerebro-FC`). Não mexa em nenhuma outra pasta de `C:\@`.
- O deploy é no Cloudflare (Pages para o site, Workers para o cron), nunca em outra hospedagem: `npm run deploy:admin` (www em "Em breve" + painel + convite), `npm run deploy:testes` (site completo no endereço de testes) e `npm run deploy` (reabre o site completo no www; só a pedido).
