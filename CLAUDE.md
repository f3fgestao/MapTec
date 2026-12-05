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


## REGRA PERMANENTE (05/12/2026): identidade e navegação em TODA página, janela ou painel novo
1. Logo + nome MapTec + slogan "O Network do Setor Elétrico" visíveis no topo (páginas internas, janelas, notícias, avisos, normas, etc.).
2. Botão ✕ fechar/voltar sempre visível: nenhuma tela pode "prender" o visitante.
3. Botão "ir para o topo" com o símbolo do MapTec (flor da vida) em toda página e em toda janela que rola.
4. Implementado por `assets/mt-pagina.js` (carregado em index, assinatura, perfil, convite, privacidade). Página nova = incluir `<script src="/assets/mt-pagina.js" defer></script>` antes de `</body>` e conferir os 3 itens em 390px e 1280px.
5. Normas e Legislação: lista mostra "CÓDIGO | chamada curta"; "+" abre a explicação; "Ler na íntegra" aponta para fonte oficial (Planalto/gov.br). Dados na tabela `maptec_normas` (RPC `maptec_normas_publico`). ABNT é paga: sem link do texto.
