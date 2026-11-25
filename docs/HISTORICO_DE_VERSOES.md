# MapTec: histórico de versões

Criado em 22/11/2026, reconstruído a partir do histórico do git da pasta `C:\@\MapTec` (`.git/logs/HEAD`) e das datas dos arquivos. Horários em Brasília.

**Regra daqui para frente:** toda mudança no site ou no banco entra neste arquivo no mesmo dia, com o hash do commit, o que mudou e em qual ambiente (local, testes, produção) está. Quem concluir uma tarefa (pessoa ou IA) atualiza este arquivo antes de dizer que terminou.

## Atualização de 23/11/2026

O site no ar (www.maptec.app.br) e o endereço de testes estão na versão `956e93a` (3 cartões menores, ícone novo do BUSCO, barras brancas, logo com slogan único). Tudo o que estava sem versionamento (`.github/`, `brainstorm/`, `juridico/`, `painel-f3f/`, `maptec-alteracoes-cirurgicas/`, `.bat`, docs, migração `20261121`) entrou no git em 23/11. Plano do domínio `maptec.com.br`: `docs/ESPELHO_MAPTEC_COM_BR.md`. Continua sem remoto GitHub configurado (`git remote -v` vazio).

**23/11/2026:** adicionado `.gitattributes` (`*.bat text eol=crlf`). Decisão em andamento: domínio oficial passar a ser `www.maptec.com.br` com `maptec.app.br` virando 301; nada foi trocado no código nem no Cloudflare/Supabase ainda. Ocorrências de `maptec.app.br` mapeadas, aguardando o domínio novo estar ativo.

**24/11/2026 (noite): `www.maptec.com.br` NO AR.** Zona ativa, SSL ativo, Email Routing ativo (contato@maptec.com.br). 301 ativo no .app.br (qualquer caminho e query vão para www.maptec.com.br) e raiz do .com.br vai para www. Pendentes: Site URL e Redirect URLs no Supabase Auth, verificar o domínio no Resend, e trocar contato@maptec.app.br nas respostas do robô no banco (FAQ ordens 5, 18, 23, 29, 36).

**24/11/2026 (domínio .com.br, etapa anterior):** zona `maptec.com.br` criada na conta Maptecadm (pendente: Registro.br já aponta bailey/hal, aguardando propagação). Já feito por API: domínios `www.maptec.com.br` e `maptec.com.br` adicionados ao Pages `maptec`; CNAMEs de www e raiz para `maptec-eim.pages.dev` (proxied); registros MX `.` e SPF `-all` padrão removidos; regra de e-mail `contato@maptec.com.br` → caixa da Maptecadm criada (Email Routing ainda não habilitado: exige zona ativa). Produção (`www.maptec.app.br`) continua na versão antiga; 301 do .app.br ainda não ativado. Atenção: o `.env` agora usa `CLOUDFLARE_API_KEY` + `CLOUDFLARE_EMAIL` (chave global), não `CLOUDFLARE_API_TOKEN`, pois o wrangler tratava a chave global como token e falhava o deploy.

## Estado verificado em 22/11/2026

| Item | Situação | Como foi verificado |
|---|---|---|
| Último commit | `a7d0766` (21/11 13:28): "visual: slogan, logo maior, cartões menores, contrata-se no menu" | histórico do git |
| `index.html` | **alterado depois do último commit** (21/11 19:09). Há mudanças sem commit | data do arquivo x data do commit |
| `dist/index.html` | build de 21/11 13:30, logo após o último commit. Não tem a barra branca de pesquisa no topo | data do arquivo e conteúdo |
| Barra branca "Pesquise aqui o que você precisa" | existe só em `dev1.html` (04/11) e `dev3.html` (05/11), que são cópias antigas de desenvolvimento | busca no texto |
| Versão no ar (www) | **NÃO CONFIRMADA.** O print de 22/11 mostra BUSCO e OFEREÇO grandes com DEU MATCH embaixo e barra branca no topo, que bate com o layout de 18/11 (commit `6302834`) | inferência; precisa ser confirmada |
| Versão no endereço de testes | **NÃO CONFIRMADA** | sem registro |
| Push para o GitHub | **NÃO CONFIRMADO.** O histórico local só registra commits | sem registro |

## Lacuna principal

Não existe registro de qual commit foi publicado em testes e em produção, nem de quando. Por isso não dá para afirmar o que está no ar. A correção é gravar uma linha a cada deploy (ver "Como registrar" abaixo).

## Commits (do mais novo para o mais antigo)

| Data | Hash | O que mudou |
|---|---|---|
| 22/11 17:57 | `956e93a` | Logo sem o "Network da energia" embutido; slogan único "O Network do Setor Elétrico" (inclui og-image) |
| 22/11 17:51 | `309faf1` | Home: ícone do BUSCO de perfil com binóculo olhando para o OFEREÇO; barras de pesquisa brancas |
| 22/11 17:32 | `e468c5b` | Teste do robô: preço sem valor fixo |
| 22/11 17:32 | `3cd32a1` | Home: 3 cartões menores na mesma linha; DEU MATCH desencaixado até a busca achar algo, depois encaixa e mostra o número |
| 21/11 13:28 | `a7d0766` | Visual: slogan, logo maior, cartões menores, "contrata-se" no menu |
| 21/11 13:02 | `fd1673e` | Binóculo olhando para o OFEREÇO; quebra-cabeça do DEU MATCH se encaixa quando a busca acha itens |
| 21/11 12:51 | `d17c9ca` | Monitor no admin, CONTRATA-SE em destaque, Mapbot registra perguntas; backup no roadmap |
| 21/11 08:18 | `cdecce1` | Home com 3 cartões, painel "Editar dados", cadastro de profissional enxuto, gateway InfinitePay |
| 18/11 20:00 | `6302834` | Home: BUSCO e OFEREÇO maiores e centralizados; mãos do DEU MATCH apagadas até a busca achar algo |
| 18/11 19:55 | `f997ece` | DEU MATCH: quebra-cabeça apagado à esquerda e aperto de mãos iluminado à direita |
| 18/11 18:31 | `1255bd8` | Home (celular): os 3 cartões com a mesma altura e o mesmo layout |
| 18/11 18:21 | `8aa58db` | Home: cartões BUSCO / OFEREÇO / DEU MATCH no layout neon aprovado |
| 17/11 19:00 | `3b3b84b` | Fabricantes: campo Observação. Empresas: formulário completo |
| 17/11 18:55 | `5eb1741` | Fabricantes: botão "Puxar contatos do site" (função maptec-contato-site) |
| 17/11 18:26 | `9f0a233` | Home: botões BUSCO / OFEREÇO / DEU MATCH e exemplos da busca editáveis na Gestão |
| 15/11 22:24 | `069330f` | Correção: abas do painel em várias linhas e aviso de conta desativada |
| 14/11 03:56 | `e2aa16a` | Teste: print da tela "Localizar empresa" |
| 14/11 03:53 | `e20ca34` | Painel com placar animado, aprovação rápida e rosquinhas; robô vira Mapbot; rodapé |
| 13/11 20:44 | `2f43054` | Botão Reclamar explica para que serve |
| 13/11 20:22 | `4213644` | Texto "O que é o MapTec?" no robô e bloco na página inicial |
| 13/11 19:53 | `9125eb2` | Robô Tira-dúvidas: FAQ ampliada, consulta fabricantes do site |
| 13/11 17:14 | `be8abc7` | Nova identidade visual: logo, favicon, ícones, manifests e og-image |
| 13/11 16:35 | `2496cc2` | Gestão: link do site de cada fabricante |
| 12/11 16:13 | `e6638d3` | Painel: sessão persistente no celular; manifest do app |
| 12/11 10:31 | `663776d` | Papéis de admin (root e diretora), aba Equipe, primeiro acesso por convite |
| 11/11 20:33 | `3b07827` | Regra anti-duplicata, convites na base de contatos, docs sem Vercel |
| 11/11 19:26 | `65697de` | Fluxo de convite, aba Convites e endereço de testes |
| 11/11 14:30 | `18c159f` | Faxina da pasta |
| 11/11 14:29 | `0085cf6` | Antes da faxina |
| 02/11 00:33 | `42e20f5` | MapTec v2: app público, admin root com 2FA, financeiro Pix em sandbox |

## Banco de dados (migrações em `supabase/migrations`)

Última migração na pasta: `20261121_maptec_robo_faq_v2.sql` (21/11 19:09), junto com as alterações do `index.html` ainda sem commit. **Conferida em 23/11/2026:** já está aplicada no Supabase F3F (maptec_faq: ordens 2, 19, 20 e 23 com atualizado_em 21/11 22:08; entradas 30 a 38 existem; preços e Fundador de 1.000 vagas batem com a migração).

## Como registrar a cada deploy (preencher)

| Data/hora | Ambiente | Commit | Arquivos com mudança sem commit? | Quem publicou | Conferido por |
|---|---|---|---|---|---|
| 22/11 ~18:00 | testes | `956e93a` | não | Claude | conferido no endereço de testes |
| 22/11 ~19:00 | produção (www) | `956e93a` | não (só arquivos novos fora do dist) | Claude, a pedido do FC | texto da página conferido: slogan único, cartão DEU MATCH, logo (200) |
| 23/11 | testes e produção | commit "Versiona tudo" (ver git log) | não | Claude, a pedido do FC | ver abaixo |
| 24/11 ~20:15 | testes | `a9bb3c6` + testes ajustados | não | Claude | testes.maptec-eim.pages.dev com canonical .com.br; sessao 14/14, robo 28/28, atendimento 34/34 |
| 24/11 ~21:00 | produção (www.maptec.com.br e www.maptec.app.br) | `b70050b` | não | FC (rodou o deploy) | canonical .com.br no ar; sessão 14/14, robô 28/28, atendimento 34/34; home e /admin sem erro no PC e no celular |
| (a preencher no próximo deploy) | testes ou produção | hash | sim ou não | | |
