# MapTec: histórico de versões

Criado em 22/11/2026, reconstruído a partir do histórico do git da pasta `C:\@\MapTec` (`.git/logs/HEAD`) e das datas dos arquivos. Horários em Brasília.

**Regra daqui para frente:** toda mudança no site ou no banco entra neste arquivo no mesmo dia, com o hash do commit, o que mudou e em qual ambiente (local, testes, produção) está. Quem concluir uma tarefa (pessoa ou IA) atualiza este arquivo antes de dizer que terminou.

## Atualização de 21/12/2026 (Mapbot acha siglas curtas)

- **Problema:** DR, TC, TE, TP, PT, GD I, GD II e O&M não voltavam na busca local do Mapbot, porque palavras com menos de 3 letras eram descartadas e o `&` virava espaço.
- **Correção (`supabase/functions/maptec-mapbot/busca.ts`):** siglas de 2 letras casam só como palavra inteira, só no glossário (termo ou sinônimo). Quando a pergunta tem outro assunto, só vale a sigla que é o próprio termo ("instalar um DR"; "instalador em SP" não traz Setpoint). "TE" só vale sozinha, por também ser pronome. "O&M" e "O & M" viram uma palavra só. Palavras comuns (de, da, em, no, ou, os, as, um etc.) não viram busca. O termo exato aparece em primeiro.
- **Efeito além dos 8 termos:** perguntas só com sigla que é sinônimo (BT, CA, GD, MT) agora também respondem.
- **Teste:** `node tests/mapbot_busca.mjs` 78/78 (glossário real de 2.281 termos, só leitura).
- **Ambiente:** **produção**. Commit `4d00c52` juntado na `main` e função `maptec-mapbot` publicada no Supabase como versão 9 em 21/12. Conferido no ar: DR, GD II, O&M e TC respondem; "que dia é hoje" e "qual o dia da semana" seguem sem resultado. As 7 perguntas da conferência foram apagadas de `maptec_bot_perguntas`.

## Atualização de 18/12/2026 (banco travado e aviso de Disk IO)

- **Problema:** o painel do Supabase avisou "muitos recursos de E/S e espaço em disco" (94%) e o banco parou de responder (erro 522 no site; Realtime com `queue_timeout`). O banco tinha só 35 MB: o gargalo era Disk IO da instância gratuita, não espaço. FC reiniciou o projeto no painel e o banco voltou.
- **Banco (aplicado direto no Supabase F3F, arquivo `20261218_maptec_disk_io_limpeza_cron.sql`):** apagadas 5.870 linhas de `cron.job_run_details` com mais de 3 dias; `VACUUM FULL` em `maptec_noticias` (6,6 MB para 5,2 MB, 4.407 notícias intactas) e `VACUUM` no histórico do cron; `maptec-msg-varrer` passou de a cada 5 min para a cada 15 min (144 para 48 execuções por dia; mensagem nova pode levar até 15 min para entrar); nova tarefa `maptec-limpar-historico-cron` (jobid 7, todo dia 06:30 UTC) que mantém só 3 dias de histórico.
- **Ambiente:** só banco de produção (sem mudança de código do site). Commit `4b9299d` (histórico e migração).
- **Teste automático (`tests/e2e.mjs`):** atualizado para a tela de 3 cartões (categorias por `setCat`, formulários por `openForm`) e para o relé WEG nacional (busca "WEG" acende os 27 estados). Parte local, sem `--enviar`: 34/34 passaram em 18/12. A parte `--enviar` foi reescrita para a tela nova (sugestão, empresa, denúncia, assinante, mão de obra rápida e completa, anunciar, pedido de serviço) e ganhou o modo `ENSAIO=1` (preenche sem enviar): 42/42 em ensaio. O envio de verdade foi rodado em 18/12 (sete fluxos passaram; o de assinante segue para a tela de pagamento, e o teste trata isso) e os registros de teste foram apagados do banco na sequência (33 linhas em 13 tabelas, só as de "TESTE AUTOMATIZADO"). `SO=chave1,chave2` roda só alguns fluxos. Ficou no armazenamento privado 1 arquivo de prova de teste (`reclamacoes/…/prova.pdf`, uns bytes) que só dá para remover pelo painel do Supabase.
- **Demais testes (18/12):** `test:convite` 46/46, `test:papeis` 27/27 + primeiro acesso 29/29 (teste atualizado: Monitor, Mensagens e Aprender do robô aparecem nas áreas geral/filas), `test:sessao` 14/14, `test:robo` 28/28 (teste passou a esperar o "Pensando…"). O robô grava as perguntas na tabela `maptec_bot_perguntas`; as 30 linhas do teste foram apagadas. Observação: "que dia é hoje" cai na função `maptec-mapbot`, que respondeu com termos de glossário sem relação (e, repetido, com o aviso de limite de perguntas); o teste passa pela palavra "WhatsApp" do aviso.
- **Mapbot corrigido (função `maptec-mapbot`, versão 8 no Supabase, produção):** a busca local casava por trecho de texto, então "que dia é hoje" devolvia itens de "Média tensão" ("dia" dentro de "média"). Agora casa por palavra (palavras de até 3 letras só inteiras; as demais pelo começo da palavra) e o glossário só entra se a palavra bater no termo ou no sinônimo. Perguntas fora do assunto caem em "sem resultado" e o site mostra o aviso padrão (WhatsApp). A busca foi para `supabase/functions/maptec-mapbot/busca.ts` e `index.ts` passou a refletir a versão publicada (antes o repositório estava atrás da v7). Teste novo: `node tests/mapbot_busca.mjs` (19/19, inclui glossário real de 2.281 termos); só 8 termos de 1 a 2 letras ou símbolos (DR, TC, TE, TP, PT, GD I, GD II, O&M) não voltam pela busca local, como já era antes.
- **GitHub (novo):** repositório privado `f3fgestao/MapTec` (conta `f3fgestao`) criado em 18/12/2026; remoto `origin` configurado e `main` enviada com os 124 commits (até `4b9299d`). Login do Git pelo Git Credential Manager (OAuth, com permissão `workflow`, necessária por causa de `.github/workflows/deploy.yml`). O deploy continua pelo Cloudflare, sem depender do GitHub.
- **Pendente:** acompanhar o gráfico de Disk IO no painel; se o aviso persistir, subir o plano da instância. Não há registro desta mudança no 2ndB (a regra do projeto exige pedido explícito para mexer lá).

## Atualização de 06/12/2026 (instrumentos de medição e ensaio)

- **Glossário (só dados):** sinônimos novos em Megôhmetro, TTR, Microhmímetro, Caixa de teste de relés, Terrômetro e Câmera térmica (ex.: "megohmetro", "relacao de espiras", "maleta de teste de rele"). Tela "Aprender do robô" recebeu 12 termos novos para aprovar: SFRA, analisador de disjuntores, resistividade do solo (Wenner), injetor de corrente primária, analisador de TC e TP, traçador de curva I-V, irradiômetro, termômetro infravermelho, detector de ultrassom, teor de água no óleo (Karl Fischer), alicate de fuga e testador de instalações (NBR 5410).
- **Robô (`index.html`):** nas respostas da categoria "Instrumentos de medição" aparece o botão "Procurar para locação ou compra", que fecha o robô e abre a categoria Equipamentos para locação.

## Atualização de 06/12/2026 (Mapbot acha melhor o que a pessoa digita)

- **Robô de regras (`index.html`):** o glossário agora acha números soltos, colados ou com ponto (`14300`, `14.300`, `lei14300`) e frases inteiras iguais a um sinônimo ("marco da energia solar"). Quando não acha exato, mostra até 3 botões "Você quis dizer:" com termos parecidos, em vez de só "Ainda não sei". Essas perguntas continuam registradas como sem resposta para o resumo diário.
- **Banco (só dados):** sinônimos novos em `maptec_glossario` ids 113 e 623 (Lei 14.300): `14300`, `14.300`, `marco da energia solar`, `marco legal da energia solar`, `lei da energia solar`, `lei do sol`, `lei da geracao distribuida`.
- **IA do Mapbot:** a função `maptec-mapbot` só responde quando existir o secret `ANTHROPIC_API_KEY` (não existe hoje; tem custo). Sem ela, vale o robô de regras acima.

## Atualização de 05/12/2026 (Central de Mensagens)

- **Banco (aplicado no Supabase F3F, arquivo `20261205_maptec_central_mensagens.sql`):** tabelas `maptec_mensagens` e `maptec_mensagens_eventos` (RLS por `maptec_pode('filas')`, sem acesso público); gatilhos que copiam cadastros, solicitações e perguntas sem resposta do robô para a central; RPC `maptec_msg_marcar`; `pg_cron` `maptec-msg-varrer` (a cada 5 min) e `maptec-msg-resumo` (8h de Brasília).
- **Edge Function `maptec-alerta`** (`supabase/functions/maptec-alerta`, sem JWT, com guardas próprias): alerta imediato no Telegram (bot @MapTecAlertas_bot) com botões "Abrir no admin" e "Tratada"; repete aos 15 min e às 2 h; resumo diário; `/start <código>` cadastra o chat em `maptec_bot_admins`. Secrets: `TELEGRAM_BOT_TOKEN` e `ALERTA_CODIGO` (no painel do Supabase; nunca no repositório). Webhook ligado por `{"setup":true}`. Testado em 05/12: alerta entregue no Telegram.
- **Admin:** nova aba "Mensagens" (`admin.html`) com filtros por situação e canal, contagem de novas no menu, atualização a cada 30 s, botões Em andamento, Tratada, Ignorar e Reabrir, histórico por mensagem.
- Falta: WhatsApp (11) 97150-5036 (Meta Cloud API em coexistência), e-mail contato@ (Cloudflare Email Worker), Instagram/Facebook, resposta automática de primeiro contato, responder pelo admin, e espelhar no repositório a versão viva de `maptec-noticias`.

## Atualização de 03/12/2026

### Sessão do Claude em 03/12/2026 (tarde, horário de Brasília)

- **Home** `d28bc3e` (só no git local; ainda NÃO publicado em testes nem em produção): botão "Reclamar" vira **Denunciar** (título do formulário e mensagem de sucesso também; tabelas, funções e IDs mantidos); **cotação do dólar** fixa abaixo do botão, na mesma fonte da faixa de notícias ("DÓLAR" dourado, valor em branco), AwesomeAPI `USD-BRL`, atualiza a cada 10 min e some se a consulta falhar (`_headers` ganhou `https://economia.awesomeapi.com.br` no `connect-src`); **Contrata-se vira "📢 Avisos"**, com as vagas sob o subtítulo Contrata-se (só aparecem se houver vagas) e o cartão **Mobilização da categoria** sobre o PL 1.024/2020, com botão para o site oficial do Senado (nova aba, sem coletar assinatura nem dado; texto do alerta atribuído a "colegas da área elétrica"); **"Localizar empresa" saiu do menu** (a visão inicial continua sendo mapa e lista de empresas; "Limpar" volta a ela depois de usar outra aba). Backup em `_arquivo/2026-12-03/`.
- **Banco, só no Supabase e agora também em arquivo:** `20261203_maptec_supervisorio_contatos_solicitacoes.sql` (tabelas `maptec_contatos`, `maptec_solicitacoes`, `maptec_bot_admins`, RLS por `maptec_pode('contatos')`, `maptec_pode('filas')` e `maptec_eh_admin()`, sem acesso público); `20261203_maptec_search_path_auxiliares.sql` (`maptec_sem_acento` e `maptec_txt_arr` com `search_path` fixo); `20261203_maptec_faq_contato_com_br.sql` (FAQ ordens 5, 18, 23, 29, 36 passam a citar `contato@maptec.com.br`).
- **Dados:** apagados os 7 cadastros de teste com status `recusada` (6 de pedido + 1 de mão de obra); não há mais recusados.
- **Revisão de segurança:** as 19 funções `SECURITY DEFINER` executáveis sem login são funções públicas legítimas do site; nenhuma foi fechada. Ainda é do FC: ligar "Prevent use of leaked passwords" (Supabase > Authentication > Sign In / Providers > Email) e o MFA da conta root.
- **Ainda pendentes do domínio:** Site URL e Redirect URLs no Supabase Auth, verificar `maptec.com.br` no Resend e, só depois, redeploy das Edge Functions (o código do repositório já usa `.com.br`, mas as versões publicadas de `maptec-pagamentos` v2, `maptec-equipe` v1, `maptec-contato-site` v1 e `maptec-webhook` v3 ainda citam `.app.br`).
- **Conferido:** o repositório não tem mais `maptec.app.br` em `index.html`, `admin.html`, `assinatura.html` e `convite.html`; o Mapbot com 2ª chance de busca e o novo texto "Ainda não sei responder isso" estão no código desde `3cd32a1` (22/11) e dentro do conteúdo de `de3df32` publicado em produção.
- **Próximo passo:** `2-Deploy-TESTE.bat`, conferir no endereço de testes (Denunciar, dólar, Avisos, Limpar, Mapbot) e só então pedir aprovação do FC para o `1-Deploy-PRODUCAO.bat`.


**Resumo da sessão de 02 e 03/12:** cadastro rápido (freemium), planos na home, cidades oficiais, faixa de notícias e menu agrupado. Horários do git (mesmo padrão da tabela abaixo).

- **Cadastro rápido de profissional (freemium)** `cf7cc5b`: só nome, WhatsApp, e-mail, cidade/UF, raio e aceite curto da LGPD; já entra na busca. O selo "Profissional Qualificado" só vem depois de conferir o registro. Admin mostra se cada profissional aparece na busca. Banco: `20261202_maptec_cadastro_rapido.sql` (busca sem exigir `docs_verificados`; `maptec_cadastrar` com `rapido=1`).
- **OFEREÇO branco** `535d20c`; **botões do Painel F3F (aba Dev)** que abrem Git Bash, pasta e Claude Code `502ef55` (protocolo `f3f://`, rodar `instalar-botoes.bat` uma vez).
- **Cidades oficiais (IBGE)** `362a3fd`, `3823a44`: ao escolher o estado, a lista de cidades vem do IBGE; ao enviar, a cidade é conferida (sem diferenciar acento) e corrigida para a grafia oficial; se o IBGE falhar, o campo aceita texto livre. `_headers` ganhou `https://servicodados.ibge.gov.br` no `connect-src`. Vale para cadastro rápido, empresa, mão de obra e pedido de serviço. "Jatai" corrigido para "Jataí" em `maptec_cadastros` e `maptec_empresas`.
- **Listas em ordem alfabética pelo banco** `260b305`: `maptec_cidades_empresas` e `maptec_ufs_empresas` ordenam a cada consulta, ignorando acento (`20261203_maptec_listas_alfabeticas.sql`). Ainda há cidades antigas sujas no banco (ex.: "Jatai" e "Jataí" juntas em GO, nomes sem acento); padronizar com os nomes do IBGE depende de autorização.
- **Faixa de planos na home** `8205ff7`, `62c39ec`, `7f31020`, `0a94a67`: Leitor (grátis), Assinante R$ 14,90/mês · R$ 149/ano, Membro R$ 39,90/mês · R$ 399/ano e Fundador vitalício R$ 9,90/mês · R$ 99/ano, com descrição completa de cada um. "Prefiro só pesquisar grátis" esconde a faixa e deixa o botão "Entender os planos e ver quanto custa" para reabrir (preferência no navegador). Vagas do Fundador: número editável em `maptec_config.fundador_vagas_restantes` (hoje 45), lido por `maptec_vagas_fundador()` (`20261203_maptec_vagas_fundador.sql`). O limite real continua em `fundador_limite` = 1000, conferido na assinatura.
- **Faixa de notícias do setor elétrico** `8e0d6bf`, `4e70e6b`, `c23589f`: rola da direita para a esquerda ao lado do slogan (20 manchetes, pausa com o mouse, rola mesmo com "reduzir animações"). Só título, fonte, data e link. Coleta a cada 30 min pela Edge Function `maptec-noticias` (Google Notícias, ANEEL, Canal Energia, O Setor Elétrico) via `pg_cron`/`pg_net`; tabela `maptec_noticias`, RPC `maptec_noticias_faixa`; migração `20261203_maptec_noticias.sql`; código em `supabase/functions/maptec-noticias`. Radar 7 ficou de fora (falta o endereço). Admin ainda não tem tela para desligar fonte ou esconder manchete.
- **Menu de categorias agrupado** `f9db108`: Contrata-se, Localizar empresa, Solar e GD (Inversores, Módulos), Materiais e EPI (Fios e cabos, EPI), Redes e subestações (Relés e proteção, Transformadores), Equipamentos para locação (megômetro, termômetro etc.), Cursos e Deu match. A categoria "Equipamentos" passou a se chamar "Equipamentos para locação".
- **Arquivos `.bat` renomeados** `de3df32`: `1-Deploy-PRODUCAO.bat`, `2-Deploy-TESTE.bat`, `3-ClaudeMapTec.bat`, `4-Abrir_painel_admin.bat`.
- **Só no banco (sem migração antiga)**: texto de erro de `maptec_assinar` quando acabam as vagas de Fundador (usa `fundador_limite`); `maptec_decidir_cadastro` publica `anunciar` com "empresa" em `onde`; Innovatis inserida em `maptec_empresas` (falta o CNPJ).

**Estado em 03/12/2026:** testes (`testes.maptec-eim.pages.dev`) em `f9db108`, sem mudança sem commit. Produção (www.maptec.com.br) publicada pelo FC no começo de 03/12 com o conteúdo de `de3df32` (faixa de planos básica, cidades do IBGE); **ainda não estão em produção** a descrição completa dos planos, o botão de reabrir, a faixa de notícias e o menu agrupado (`62c39ec` em diante). Para publicar: `1-Deploy-PRODUCAO.bat`, digitar S e Enter (Claude não consegue digitar). Não há repositório remoto configurado, então o git é só local.

**Pendências:** deploy de produção do que falta; regras do Fundador (queda automática para Membro após 3 meses sem pagar, reajuste IGPM, contrato por plano); testar o pagamento ponta a ponta com a InfinitePay; simplificar o admin (4 números e lista "ação de hoje", resto em "Mais"); investigar o Mapbot que não sabe responder; padronizar cidades antigas com nomes do IBGE; tela no admin para as fontes de notícia; limpar 6 cadastros de teste recusados; versão no rodapé gravada a cada deploy; remoto do git.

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
| Push para o GitHub | **CONFIRMADO em 18/12/2026:** `origin` = `https://github.com/f3fgestao/MapTec.git` (privado), `main` em `4b9299d` | `git ls-remote origin main` |

## Lacuna principal

Não existe registro de qual commit foi publicado em testes e em produção, nem de quando. Por isso não dá para afirmar o que está no ar. A correção é gravar uma linha a cada deploy (ver "Como registrar" abaixo).

## Commits (do mais novo para o mais antigo)

| Data | Hash | O que mudou |
|---|---|---|
| 03/12 12:48 | `f9db108` | Menu de categorias agrupado (Solar e GD, Materiais e EPI, Redes e subestações, Equipamentos para locação) |
| 03/12 12:13 | `c23589f` | Faixa de notícias rola mesmo com redução de movimento ligada |
| 03/12 12:11 | `4e70e6b` | Faixa de notícias não alarga a página |
| 03/12 12:06 | `8e0d6bf` | Faixa de notícias do setor elétrico ao lado do slogan; coleta a cada 30 min |
| 03/12 01:38 | `0a94a67` | Botão para reabrir a faixa de planos depois de fechada |
| 03/12 01:33 | `7f31020` | Faixa de planos: negrito normal nas listas |
| 03/12 01:31 | `62c39ec` | Faixa de planos: descrição completa de cada plano |
| 03/12 01:14 | `260b305` | Listas de cidades e UFs em ordem alfabética pelo banco |
| 03/12 01:13 | `de3df32` | `.bat` de deploy renomeados (1 a 4) |
| 03/12 01:01 | `8205ff7` | Faixa de planos na home com vagas do Fundador editáveis |
| 02/12 23:49 | `3823a44` | Corrige função duplicada na lista de cidades |
| 02/12 23:49 | `362a3fd` | Cidade vem da lista oficial do IBGE por UF, com validação |
| 02/12 13:00 | `502ef55` | Botões do Painel F3F (aba Dev) que abrem programas no PC |
| 02/12 12:04 | `535d20c` | Barra do OFEREÇO branca |
| 02/12 09:43 | `cf7cc5b` | Cadastro rápido (freemium) e busca sem exigir registro conferido |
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

Migrações novas de 02 e 03/12 (aplicadas no Supabase F3F): `20261202_maptec_cadastro_rapido`, `20261203_maptec_vagas_fundador`, `20261203_maptec_listas_alfabeticas`, `20261203_maptec_noticias`. Antes disso, a última migração era `20261121_maptec_robo_faq_v2.sql` (21/11 19:09), junto com as alterações do `index.html` ainda sem commit. **Conferida em 23/11/2026:** já está aplicada no Supabase F3F (maptec_faq: ordens 2, 19, 20 e 23 com atualizado_em 21/11 22:08; entradas 30 a 38 existem; preços e Fundador de 1.000 vagas batem com a migração).

## Como registrar a cada deploy (preencher)

| Data/hora | Ambiente | Commit | Arquivos com mudança sem commit? | Quem publicou | Conferido por |
|---|---|---|---|---|---|
| 22/11 ~18:00 | testes | `956e93a` | não | Claude | conferido no endereço de testes |
| 22/11 ~19:00 | produção (www) | `956e93a` | não (só arquivos novos fora do dist) | Claude, a pedido do FC | texto da página conferido: slogan único, cartão DEU MATCH, logo (200) |
| 23/11 | testes e produção | commit "Versiona tudo" (ver git log) | não | Claude, a pedido do FC | ver abaixo |
| 24/11 ~20:15 | testes | `a9bb3c6` + testes ajustados | não | Claude | testes.maptec-eim.pages.dev com canonical .com.br; sessao 14/14, robo 28/28, atendimento 34/34 |
| 24/11 ~21:00 | produção (www.maptec.com.br e www.maptec.app.br) | `b70050b` | não | FC (rodou o deploy) | canonical .com.br no ar; sessão 14/14, robô 28/28, atendimento 34/34; home e /admin sem erro no PC e no celular |
| 03/12 ~01:15 | produção (www) | `de3df32` | não | FC (rodou o deploy) | faixa de planos e cidades do IBGE conferidas no www por Claude |
| 03/12 ~12:55 | testes | `f9db108` | não | Claude (2-Deploy-TESTE.bat) | faixa de notícias, planos, menu agrupado e vagas "45/1000" conferidos no navegador |
| (a preencher no próximo deploy) | testes ou produção | hash | sim ou não | | |

### Sessão do Claude em 03/12/2026 (noite) — testes e produção
- Rolagem das notícias 2x mais rápida (110 px/s), commit 409f2ea.
- Busca de empresas/profissionais: sem pontuação, ordem alfabética (migração aplicada no banco; arquivo em supabase/migrations/20261203_maptec_busca_ordem_alfabetica.sql).
- Deploy de TESTE rodado (home nova: Denunciar, dólar, Avisos/PL 1.024, rolagem rápida). Produção: FC aprovou "pode subir tudo" às 19:19; publicação depende do S+Enter no 1-Deploy-PRODUCAO.bat.
- 03/12 noite (cont.): texto de locação com instrumentos MT/BT + 8 etiquetas (supabase/migrations/20261203_maptec_etiquetas_instrumentos_mt_bt.sql), botões Mapbot/WhatsApp com mesmo tamanho (c315b0c). Deploy de TESTE rodado às 19:56 (Brasília). Produção: aguardando S+Enter do FC no 1-Deploy-PRODUCAO.bat.

### Alterações numeradas de 03 e 04/12/2026

## Home e menu
1. **Reclamar → Denunciar** (botão, aria-label, formulário "Fazer uma denúncia", mensagem "Denúncia registrada"). Commit d28bc3e.
2. **Cotação do dólar fixa** no cabeçalho (AwesomeAPI, atualiza a cada 10 min; `_headers` ganhou `economia.awesomeapi.com.br` no connect-src). d28bc3e.
3. **"Localizar empresa" removido do menu** de categorias (continua só em lista interna e na opção de anúncio). d28bc3e.
4. **Contrata-se → "📢 Avisos"**, com cartão do PL 1.024/2020 (Lei da Engenharia) e botão para o site oficial do Senado; o MapTec só informa e não coleta assinatura nem dado. d28bc3e.
5. **Redes e subestações → "Infra"** no cartão da home, na lista de notícias e no tipo de serviço. 616f4af.
6. **Locação**: texto do cartão com instrumentos de média e baixa tensão (megômetro, terrômetro, microhmímetro, TTR, câmera térmica, analisador de qualidade de energia). fbe8be1.
7. **[banco] 8 etiquetas novas** em "Equipamentos e materiais": Terrômetro e megômetro; Microhmímetro e TTR; Hipot e VLF; Caixa de teste de relés; Câmera térmica; Analisador de qualidade de energia; Osciloscópio; Detector de tensão e pértiga. Migração `20261203_maptec_etiquetas_instrumentos_mt_bt.sql`.

## Busca
8. **[banco] Busca sem pontuação e em ordem alfabética**: removida a nota fixa (1000/400) dos profissionais que os colocava na frente; só o nome que casa exato com o digitado sobe. Migração `20261203_maptec_busca_ordem_alfabetica.sql`.

## Notícias
9. **Rolagem da faixa 2x mais rápida** (110 px/s). 409f2ea.
10. **Clique na notícia abre em nova aba** sem fechar o MapTec (reforço por script; em app instalado no iPhone o sistema pode abrir por cima). d7f9470.

## Botões flutuantes
11. **Mapbot e WhatsApp com o mesmo tamanho** (150×48 px). c315b0c.
12. **WhatsApp no verde oficial** (#25d366), exceção ao padrão "sem verde", só nesse botão. 3a1c2ac.

## Rodapé
13. **Links (Minha assinatura, Privacidade, Termos de uso, e-mail)** em azul de link, no tamanho do texto de direitos reservados, com linhas mais juntas. 59695ca, 2811d70.
14. **Redes sociais**: Instagram, Facebook, LinkedIn, YouTube, TikTok, Telegram e WhatsApp; ícones brancos em traço, em disco azul-marinho, logo depois do e-mail. Sem Twitter e sem Kwai. 1165d1b, 2644e52, c2ad9c2, 69c1dc5.
15. **Rede sem perfil mostra "🚧 em construção"** ao clicar. 1f07bb8.
16. **[banco] Endereços das redes** na chave `redes_sociais` de `maptec_config` (hoje só Instagram e Facebook preenchidos). Para ativar outra rede basta gravar o link, sem republicar. Migração `20261203_maptec_config_redes_sociais.sql`.

## Celular
17. **Barra do topo no celular**: Denunciar, Som e dólar menores e no canto direito, ao lado da logo. 2de7306.

## Banco e segurança (03/12)
18. **[banco]** FAQ do Mapbot: 37 ativas; código com segunda chance e resposta padrão "Ainda não sei responder isso…".
19. **[banco]** Tabelas do supervisório, contatos e solicitações criadas (sem acesso público); `search_path` fixado em 2 funções auxiliares. Migrações de 03/12 em `supabase/migrations`.

## Pendências
- Publicar em produção (S+Enter no `1-Deploy-PRODUCAO.bat`).
- Rever FAQ ordens 7, 24 e 35 (citam Reclamar e Contrata-se) e mostrar ao FC antes de mudar.
- Links reais de LinkedIn, YouTube, TikTok e Telegram.
- Segurança no Supabase: senha vazada (Auth), MFA da conta root; URL do Auth e Resend para o domínio .com.br; redeploy das Edge Functions do repo.
- Backup (notebook i3) e repositório privado no GitHub.

### 04/12/2026 — Meu perfil do assinante/membro
20. **Meu perfil** (`perfil.html`, acesso pelo link pessoal já existente): dados (nome, WhatsApp, e-mail, CEP), onde atua (estado, cidade, raio, outros estados), serviços (etiquetas do banco), disponibilidade e valores, notícias e novidades. Botão "Gerenciar meu perfil" em Minha assinatura e link "Meu perfil" no rodapé. [banco] tabela `maptec_preferencias` e funções `maptec_perfil_ler` / `maptec_perfil_salvar` (migração `20261204_maptec_meu_perfil_assinante.sql`).
    - Senha própria / login de qualquer aparelho: 2º passo, depende de Auth (URL) e Resend (.com.br).
    - Seções de serviços e disponibilidade só aparecem para quem tem perfil profissional.
21. **Botão ✕ de sair** em janelas e páginas internas; **responsivo** dos formulários (22990c6, f774bbe).

### 04/12/2026 — dólar no banco, comunicação, Mapbot com IA e glossário
22. **[banco] Cotação do dólar protegida**: Edge Function `maptec-cotacao` + cron de 10 min gravam `cotacao_usd` em `maptec_config`; o site tenta a AwesomeAPI e cai para o banco. 8422823.
23. **Confirmação de pedido (passos 1 e 2 da comunicação)**: após cadastro de empresa ou profissional, janela "Pedido recebido" com número `MT-XXXXXXXX`, próximos passos, prazo "até 2 dias úteis" e botão de WhatsApp; `maptec_cadastrar` enfileira e-mail "Recebemos o seu pedido" em `maptec_emails` (envio real depende de Resend .com.br + `RESEND_API_KEY`). 22a97fc. Faltam: e-mails de aprovado/ajuste/recusado (passo 3) e página de acompanhamento (passo 4).
24. **Mapbot com IA**: Edge Function `maptec-mapbot` (FAQ + planos + fabricantes + glossário como contexto; limite 30 perguntas/hora por IP; log em `maptec_bot_perguntas`). Sem `ANTHROPIC_API_KEY` devolve `sem_chave` e o site usa o robô de regras. 928d276.
25. **Glossário técnico**: tabela `maptec_glossario` com 496 termos em 26 categorias; 483 ativos (regulatórios/tarifários sob revisão ficaram inativos); RPC `maptec_glossario_publico`; o Mapbot responde "o que é X" sem IA, com ou sem acento. 115548b, 2fa9b31.

Pendências novas: colocar `ANTHROPIC_API_KEY` nos Secrets (FC); revisar e ativar GD I/II/III, Fio B, Lei 14.300, REN 1000/1059, bandeira, tarifa branca, ponta, abertura do mercado, consumidor livre/especial; passos 3 e 4 da comunicação; produção ainda sem os itens 20 a 25.

## 04/12/2026 (testes) — Notícias com foto + faixa
- 26. Correções Fio B (não vira mais "Sil Fios") e GD I/II/III aceitam "GD I", "gd 1", "GD i" como o mesmo termo.
- 27. Edge Function `maptec-noticias` v2: além das manchetes, busca a foto da matéria (resolve o link do Google Notícias e lê a imagem de capa). Colunas novas `imagem`, `url_final`, `img_tentativas`; RPC `maptec_noticias_do_dia`. Migration doc: `20261204_maptec_noticias_imagem.sql`.
- 28. Novo botão "📰 Notícias" no menu de categorias: manchete principal com foto grande + cards das notícias das últimas 36 h (abrem em nova aba).
- 29. Faixa de notícias do topo: ao voltar da matéria, dá uma pausa de ~1,5 s e volta a rolar (antes ficava congelada por causa do foco no link).
- 30. Glossário NR-10 / NR-35 / SEP / ART (banco, 04/12/2026): +103 termos como RASCUNHO (inativos). NR-10 segue o glossário da nova redação (Portaria MTE 737/2026, parafraseado); NR-35 (altura, ancoragem, talabarte, resgate, telhado solar); SEP (linha viva, manobra, tensão de passo/toque, curso SEP); ART e conselhos (ART obra/serviço, baixa, acervo, CAT, CONFEA, CAU, CFT/TRT, RRT). ART e NR-10 existentes tiveram definição melhorada. Sinônimos genéricos removidos para não gerar resposta errada. Ativação depende do OK do FC.
- 31. Planilha de glossário do FC (glossario_eletrica_nr10_nr35_sep.xlsx, 96 termos): cruzada com o banco; ~70 já existiam. Entraram +21 termos como rascunho (perigo e risco, dispositivo de seccionamento, equipamento segregado, trabalho ao contato, vestimenta condutiva, subestação, elementos do SPIQ, distância de frenagem, força de impacto, suspensão inerte, tempo de resgate etc.). Corrigido conflito de norma: a planilha segue a NR-10 em vigor (AT acima de 1.000 V); a nova NR-10 (Portaria 737/2026) só vale em 01/06/2027. Definições de alta, média, baixa e extrabaixa tensão agora citam o texto em vigor e o que muda em 2027; termos exclusivos da nova redação receberam aviso de vigência.

### 04 e 05/12/2026 — itens 32 a 40 (testes)
32. Glossário ativo (622 termos) + 15 leis do setor elétrico.
33. Topo fixo e alinhado; Som com alto-falante.
34. Planos e Preços com lâmpada (vermelha/azul) e seletor mensal/anual.
35. Chips e cartões BUSCO/OFEREÇO compactados; UF estreito.
36. MapTec Notícias: cadastro de e-mail, 11 filtros por tema, Edge Function `maptec-noticias` v4 (código só no Supabase).
37. Notícias sem repetição (assunto + palavras do título) e porteiro automático a cada 15 min (bloqueio, fora do setor, quase repetidas).
38. Topo responsivo de 320 a 1920 px.
39. Dicas (tooltip) em BUSCO e OFEREÇO.
40. Menu "Normas e Legislação" no lugar de "MapTec Notícias" na linha de categorias; janela com Leis, ABNT, NR e Regulação lidas do glossário.
- Incidente: `convite.html` sumiu e quebrou o deploy; restaurado do git. Produção precisa ser republicada.


### Itens 41–43 (05/12/2026)
41. Regra de identidade/navegação (logo+nome+slogan, ✕, topo com flor da vida) via `assets/mt-pagina.js` em todas as páginas, janelas e painéis (Avisos ganhou ✕; privacidade ganhou faixa com logo e voltar).
42. Normas e Legislação reescrita: tabela `maptec_normas` (26 itens), chamada curta "NR-10 | Segurança elétrica", "+" explica, "Ler na íntegra" para Planalto/gov.br.
43. Regra gravada no CLAUDE.md.

### Itens 44–47 (05/12/2026)
44. Botão "Voltar ao início" nas categorias da home (+ clicar na categoria ativa desliga; ✕ do Avisos reseta); sol/lua (tema) e A/A+/A++ (fonte) nas janelas brancas.
45. Tabela `maptec_normas` ganhou slug, objetivo, onde_aplica e pontos (3 por item): guia técnico autoral de 25 itens (8 ABNT, NR-10, NR-35, 15 leis). RPC `maptec_normas_publico` devolve os campos novos.
46. Nova página pública `/normas` (normas.html): busca, filtro por tipo, acordeão com Objetivo/Onde se aplica/Pontos críticos, "Ler na íntegra", link direto por item (`/normas#nr-10`), fonte ajustável. Chip "Normas e Legislação" da home abre a página; `/?mapbot=pergunta` abre o Mapbot.
47. normas.html incluída no build (PUBLICOS) e no sitemap.
48. Acréscimos em /normas (nada existente foi alterado): grupo "Regulação (ANEEL)" com REN 1.000/2021 e REN 1.059/2023; NR-1, NR-6, NR-12, NR-33; ABNT NBR 14136, 16149, 16150 e ISO/CIE 8995-1; Leis 9.648/1998, 12.783/2013 e 13.203/2015. Todos com objetivo, onde se aplica e 3 pontos críticos.

### 05/12/2026 10:40 (Brasília) — commit 7cafda7
- Commit dos itens 32 a 48, que estavam sem commit, e do teste `tests/normas.mjs`.
- Local: `/normas` 28/28 (1280px e 390px). Testes (testes.maptec-eim.pages.dev): publicado; 26/28, as 2 falhas são o contador de visitas da Cloudflare bloqueado por CORS.
- Produção (www.maptec.com.br): NÃO publicada nesta rodada (o Claude Code bloqueou o comando). Publicar com `1-Deploy-PRODUCAO.bat`.
- Pendências de teste: `tests/e2e.mjs` e `tests/admin.mjs` param em telas que mudaram antes desta rodada; `tests/robo.mjs` 27/28 ("que dia é hoje" ficou em "Pensando…").

### 05/12/2026 — item 49: etiquetas por assunto em /normas
- Nova fileira "Assunto" (9 etiquetas), combina com o tipo e com a busca. Mapa de etiquetas fica no próprio normas.html; banco não foi alterado.
- Preparada e NÃO aplicada (recusada): `supabase/20261205_PENDENTE_normas_assuntos.sql` (5 referências novas: NBR IEC 62116, NBR 16612, NBR 17193:2025, PRODIST Módulo 3, Portaria Inmetro 140/2022; coluna `assuntos`). Aplicar só com OK do FC.
- Local: `tests/normas.mjs` 34/34.
- Publicado em produção (www.maptec.com.br), commit 7de592b: /normas 34/34 e negações do visitante 27/27. Com isso os itens 32 a 49 estão no ar.

### 05/12/2026 — item 50: slogan embaixo do nome
- `assets/mt-pagina.js`: nas páginas internas e nas janelas, o slogan passa para baixo da logo/nome, como na home. No celular, os botões da janela de Notícias ficam na mesma linha.
- Ambiente: testes publicado; produção aguardando OK do FC. Cópia anterior em `_arquivo/2026-12-05/`.

### 05/12/2026 — item 51: flor da vida à direita
- O botão de voltar ao topo (flor da vida) fica sempre à direita. Na home saiu o botão repetido da esquerda; fica o original à direita.
- FC aprovou publicar os itens 50 e 51. Local: `tests/normas.mjs` 40/40.
- Publicado em produção (www.maptec.com.br), commit 9fd8542: 40/40 e negações do visitante 27/27.

### 05/12/2026 — item 52: página pronta para as cinco normas
- `normas.html`: etiquetas dos cinco itens novos e título "Regulação (ANEEL e Inmetro)" quando o item do Inmetro existir.
- A gravação no banco foi bloqueada pelo Claude Code. SQL só de inclusão: `supabase/20261205_PENDENTE_cinco_normas.sql` (substitui o anterior, que alterava a função). FC roda no SQL Editor.
- Local: `tests/normas.mjs` 40/40; as cinco linhas simuladas aparecem nos grupos e etiquetas certos (43 itens).
- Publicado em produção, commit d73ae0f: 40/40 e negações do visitante 27/27.

### 05/12/2026 — item 53: cinco normas no banco (produção)
- [banco] Incluídas, a pedido do FC: NBR IEC 62116, NBR 16612, NBR 17193:2025, PRODIST Módulo 3 e Portaria Inmetro 140/2022. Só inclusão. SQL em `supabase/migrations/20261205_maptec_cinco_normas.sql`.
- www.maptec.com.br/normas: 43 itens, `tests/normas.mjs` 40/40.
- A conferir no catálogo oficial: edições das normas ABNT (fontes secundárias).

### 05/12/2026 — item 54: selos nos cards dos planos
- Assinante (prata), Membro (ouro) e Sócio Fundador (ouro com águia) no topo dos cards. Imagens em `assets/selos/` (webp, fundo transparente), recortadas de `maptec-marca/Três Medalhões Dourados do Setor Elétrico.png`.
- Local: `tests/selos.mjs` 12/12. Testes publicado; produção aguardando OK do FC.
- Arte a corrigir: o alfinete cobre o "E" de "COMPETÊNCIA" nos selos.

### 05/12/2026 — item 55: seção "Profissionais e Responsabilidade Técnica (CFT, TRT e ART)"
- `/normas`: 4 cards (CFT/CRT, Técnico em Eletrotécnica, TRT, TRT x ART com tabela). Textos em `assets/normas-profissionais.js` (não vão ao banco: a coluna `grupo` só aceita lei/abnt/nr/reg).
- Correção: trocar de filtro não pula mais para o item aberto.
- Fontes conferidas: Lei 13.639/2018 e Lei 6.496/1977 (Planalto), Resolução CFT 74/2019 (cópia LegisWeb). A conferir: atos posteriores do CFT (ex.: Resolução 178/2022).
- Local: `tests/normas.mjs` 44/44. Testes publicado; produção aguardando OK do FC (junto com o item 54).

### 05/12/2026 — item 56: símbolo grande ao lado de cada selo
- Cards dos planos: raio (Assinante), flor da vida (Membro) e águia (Sócio Fundador) à esquerda; selo completo à direita.
- Imagens `assets/selos/simbolo-*.webp`, recortadas das artes em `maptec-marca/`.
- Local: `tests/selos.mjs` 15/15. Testes publicado; produção aguardando OK do FC (itens 54 a 56).

### 05/12/2026 — item 57: Links rápidos ("Já deu um MapTec?")
- Nova página `/links`: ART/TRT, CREA (27 + CONFEA, CAU), CFT/CRT, distribuidoras e órgãos, com busca e filtro por estado. Dados em `assets/links-dados.js`.
- Atalhos no topo da home e de `/normas`; "Links rápidos" dentro dos tópicos de `/normas`.
- Conferência: `node scripts/conferir_links.mjs` (96 endereços: 89 ok, 6 barram robô, CREA-DF não respondeu daqui). Estados dos CRTs conforme cft.org.br/contato.
- Local: `tests/links.mjs` 26/26, `tests/normas.mjs` 44/44. Testes publicado; produção aguardando OK do FC (itens 54 a 57).

### 05/12/2026 — item 58: alinhamento da marca
- Topo: flor da vida à esquerda (64px; 56px no celular), "MapTec" e slogan em coluna alinhados à esquerda; faixa de notícias separada. Mesmo padrão nas páginas internas e janelas.
- Novas artes: `assets/marca/maptec-nome-fundo-{escuro,claro}.svg` e `maptec-simbolo-rente.svg` (recortes da logo existente).
- Local: `tests/marca.mjs` 31/31 (320 a 1920px). Testes publicado; produção aguardando OK do FC (itens 54 a 58).

### 05/12/2026 — item 59: faixa de notícias larga
- A faixa ocupa a linha do slogan, do fim do slogan até embaixo do dólar (854px em 1280px; antes 240px). O botão MapTec Notícias subiu para a linha 1 a partir de 1000px; entre 701 e 999px a faixa fica numa linha própria, inteira.
- Local: `tests/marca.mjs` 48/48. Testes publicado; produção aguardando OK do FC (itens 54 a 59).

### 07/12/2026 — item 60: faixa de notícias numa linha própria
- A pedido do FC: a faixa sai da linha do slogan e ganha uma linha só dela, logo abaixo; o botão "📰 MapTec Notícias" fica na frente da faixa (abre a janela de notícias). Vale em todas as telas: 1027px de faixa em 1280px; no celular "Planos e Preços" fica sozinho na linha de baixo, na largura toda.
- Local: `tests/marca.mjs` 53/53 (320 a 1920px); botão abre a janela de notícias em 390px e 1280px, sem erros. Backup em `_arquivo/2026-12-07/`. Testes publicado; produção aguardando OK do FC (itens 54 a 60).

### 07/12/2026 — item 61: permissão "Normas e glossário"
- Painel (`admin.html`, aba Equipe): nova caixinha "Normas e glossário" para o root habilitar um funcionário. `maptec-equipe` (só no repositório, sem redeploy) aceita a área `normas` ao convidar.
- Banco: migração `20261207_maptec_normas_glossario_edicao.sql` (área `normas` na lista de permissões, políticas de edição em `maptec_normas` e `maptec_glossario`, liga os 994 termos-rascunho de 07/12). **Aplicada em 07/12 pelo FC no SQL Editor** (conferido: área `normas` aceita, 2 políticas, 0 termos desligados, 2.266 ativos no Mapbot).

### 07/12/2026 — produção
- FC publicou no www pelo `1-Deploy-PRODUCAO.bat` (commit `c7236b2`): faixa de notícias na linha 3 com o botão Notícias na frente (item 60) e área "Normas e glossário" no painel (item 61). Conferido no www em 390px e 1280px (faixa abaixo do slogan, botão na frente, 40 manchetes) e no `/admin`.

### 07/12/2026 — item 62: faixa de notícias rápida
- A faixa não espera mais a biblioteca do Supabase: o pedido das manchetes sai logo no início da página (`window.MT_TK`, chamada direta à RPC `maptec_noticias_faixa`), e as últimas manchetes ficam guardadas no navegador (`localStorage` `mt_tk`, até 48 h) para aparecer na hora na visita seguinte; a lista se atualiza por trás.
- Medido no endereço de testes: 1ª visita ~0,7 s (www antes: ~1,5 s; com o banco lento chegava a 3 s); visita seguinte ~0,3 s (antes ~1,1 s). `tests/marca.mjs` 53/53; botão Notícias abre a janela. Commit `8b4f16f`. Publicado em produção em 07/12 (Claude, `npm run deploy` a pedido do FC); conferido no www: 1ª visita 0,8–1,0 s, seguinte 0,17–0,23 s, em 390px e 1280px.

### 08/12/2026 — item 63: Planos e Denunciar na linha dos links rápidos
- Pedido do FC: "Planos e Preços" e "Denunciar" descem para a linha dos links rápidos (à direita no computador; no celular, lado a lado no começo da linha). "📜 Normas e Legislação" sai das categorias e entra nos links rápidos (abre `/normas`). Na linha 1 ficam Som e dólar.
- Espaços menores: links rápidos → "Como podemos conectar você?" de 43 para 19px; cartões → "Encontre os serviços que precisa" de 24 para 10px.
- Local: `tests/marca.mjs` 53/53, `tests/selos.mjs` 15/15; Planos abre e fecha, Denunciar abre o formulário, sem rolagem lateral em 390/800/1280px. Backup em `_arquivo/2026-12-07/`.
- Publicado em produção em 08/12 (Claude, `npm run deploy` a pedido do FC: "publicar tudo"); conferido no www: links rápidos com Normas e com Planos/Denunciar.

### 08/12/2026 — item 64: Login no topo (etapa 1)
- Topo: dólar passou para a esquerda do Som; na ponta direita, "Login" em azul sublinhado.
- Se o aparelho já tem o link pessoal (`mt_token`), o Login abre direto o painel do membro (`/perfil`, que leva a `/assinatura`). Se não tem, abre a janela "Entrar no meu painel", que explica o acesso e oferece "Pedir meu link pelo WhatsApp" e "Ainda não tenho cadastro" (abre o formulário de assinatura). Janela com ✕ e marca, conforme a regra permanente.
- Etapa 2 (pendente): entrar com e-mail + código, de qualquer aparelho, pelo Supabase Auth (a coluna `maptec_pessoas.user_id` já existe). Depende do envio de e-mail pelo Resend (RESEND_API_KEY + domínio verificado).
- Local: `tests/marca.mjs` 53/53; Login abre e fecha a janela; com o link pessoal vai para `/perfil`; sem rolagem lateral em 390 e 1280px. Backup em `_arquivo/2026-12-07/index.antes-login.html`.

### 15/12/2026 — item 65: Login por e-mail + código (etapa 2)
- Regra do FC: **só quem paga tem login** (Assinante, Membro e Fundador). Leitor é freemium e não tem login. Quem começou a assinar e não pagou também entra (tem assinatura em `aguardando_pagamento`), para voltar ao pagamento.
- Fluxo: Login → e-mail → o site chama `maptec-acesso` (deixa o login pronto; resposta sempre igual, não revela quem é assinante) e pede o código ao Supabase Auth (`signInWithOtp`, `shouldCreateUser:false`) → pessoa digita o código (`verifyOtp`) → RPC `maptec_meu_token` devolve o link pessoal, guardado no aparelho (`mt_token`) → abre `/perfil`. O painel atual (perfil/assinatura) não mudou. A sessão do Auth não fica guardada no navegador.
- Banco: migração `20261215_maptec_login_assinante.sql` (aditiva: funções `maptec_meu_token` e `maptec_auth_id_por_email`; RLS "só o próprio cadastro" e índices únicos já existiam). **Aplicada em 15/12 por Claude (MCP)**. Edge Function `maptec-acesso` v1 **publicada em 15/12** (sem JWT, só gera login para quem tem assinatura).
- Site: `index.html` (janela "Entrar no meu painel" + script do Login). **Publicado só no endereço de testes em 15/12 (Claude, 2-Deploy-TESTE.bat); produção aguarda OK do FC.** Backup em `_arquivo/2026-12-15/index.antes-login-codigo.html`. O `index.html` já trazia uma alteração anterior ainda não commitada (estilo dos links rápidos, de 12/12).
- Pendente do FC: colar `supabase/auth-templates/acesso-codigo.html` no modelo "Magic Link" do Supabase; SMTP (Resend com `maptec.com.br`) para entregar a assinantes reais.
- Testado no endereço de testes: janela abre, e-mail inexistente recebe a mesma resposta genérica e não cria login (auth.users segue 3), e-mail inválido é recusado, código errado mostra erro. **Não testado:** receber e digitar um código real (depende do modelo Magic Link e do SMTP). A conferência do código no Supabase demora cerca de 10 s.


## 2026-12-15 — item 66: pendências do login do assinante (só TESTE)
- **Mensagem certa ao reiniciar assinatura** (`maptec_assinar`): CPF/CNPJ com assinatura `aguardando_pagamento` agora recebe "você já começou uma assinatura… toque em Login e continue o pagamento"; `trial`/`ativa` recebe "já existe um plano ativo… veja em Minha assinatura". O token da pessoa existente não é devolvido. Migração `20261215_maptec_assinar_mensagem_pendente.sql`.
- **Troca de e-mail/WhatsApp pela fila** (`maptec_perfil_salvar`): quando o campo já tinha valor, a troca vira pedido em `maptec_solicitacoes` (`alterar_dados` ou `alterar_telefone`, sem duplicar) e o cadastro só muda quando a equipe aprova. Preencher campo vazio continua direto. Retorno `{ok, pendentes}`. Migrações `20261215_maptec_perfil_troca_pela_fila.sql` e `..._corrige_lista` (bug de lista achado no teste e corrigido).
- **Senha opcional**: cartão "Acesso" em `perfil.html` (10–72 caracteres) chama a Edge Function `maptec-acesso` (v2, ação `senha`, autenticada pelo link pessoal). Só altera logins criados pelo MapTec (`assinante=true`, fora de `maptec_admins`); nunca mexe em conta de administrador.
- **Entrar com senha** no Login do `index.html` (`signInWithPassword` + `maptec_meu_token`); o código por e-mail continua.
- Backups: `_arquivo/2026-12-15/*antes-item66.html`. Deploy somente em TESTE. Produção NÃO publicada.
- Testado: troca de e-mail virou 1 pedido, cadastro inalterado, repetição sem duplicar (revertido); token falso na senha → 400; páginas no ar com os novos elementos. Não testado: receber código real (falta modelo Magic Link + SMTP), criar senha com assinante real.

## Atualização de 16/12/2026 (senha do painel com 2º fator)
- Corrigido: ao definir ou redefinir a senha no painel (link de convite ou "Esqueci minha senha"), quem já tem 2º fator via o erro "AAL2 session is required...". Agora o painel pede primeiro o código do app autenticador e só então salva a senha (admin.html: `salvaSenha`, `SENHA_PEND`). Mensagem de erro em português. Sem alteração no banco.

## 2026-12-16 — botão da faixa de notícias vira "news" (só TESTE)
- `index.html`: botão `#tkAbre` de "📰 MapTec Notícias" para "news". Título da janela de notícias e dica do botão não mudaram. Backup: `_arquivo/2026-12-16/index.antes-botao-news.html`. Conferido no teste: botão visível com o texto "news". Produção não publicada.

## 22/12/2026 18:57 (Brasília) - Contatos de fabricantes (banco em produção)
- Preenchidos contatos vazios de 9 fabricantes, só com fontes oficiais: WEG Transformadores, WEG Solar, Siemens (relés), SEL, Clamper, Prysmian, Intelbras, Intelbras Solar, Sigenergy (só e-mail). Nada apagado.
- ufs_manual recebeu os estados já existentes, para o gatilho não removê-los.
- Commit na hora: 0cd64ba; arquivos sem commit: 9. Sem deploy, sem commit.
- Pendente: 136 fabricantes ativos sem contato.

## 22/12/2026 19:07 (Brasília) - Commit e versionamento
- Commit dos documentos e do atalho "Abrir Claude Code.bat". Sem deploy: o código do site não mudou desde a publicação de 21/12 (0cd64ba); os contatos novos vêm do banco.
- Fora do commit: imagens novas de maptec-marca, _t.mjs, backup do index, .claude/settings.local.json e a remoção do PNG "Conecte Você" da raiz.

## 22/12/2026 19:11 (Brasília) - Correção sobre produção
- Conferido no www.maptec.com.br: o botão de notícias ainda mostra "MapTec Notícias", mas o index.html da pasta já tem "news". Portanto há diferença entre a pasta e a produção; a anotação anterior de que não precisava de deploy estava errada. FC pediu deploy em 22/12; falta rodar 1-Deploy-PRODUCAO.bat (exige digitar S).

## 22/12/2026 - Mapbot: produção está na versão 10
- A função `maptec-mapbot` no Supabase está na **versão 10** (publicada em 21/12, depois da versão 9), com o mesmo comportamento: a diferença é só a escrita de uma expressão em `busca.ts` (commit `1801de0` na `main`).
- As 4 perguntas de teste dessa publicação foram apagadas de `maptec_bot_perguntas` (ids 333 a 336).

## 22/12/2026 - Publicação em produção e envio ao GitHub
- `npm run deploy` rodado por Claude a pedido do FC (código da `main`, commit `b6c83a3`). Antes, `tests/e2e.mjs` sem `--enviar`: 34/34 no servidor local.
- Entrou no www o que estava só em testes: login do assinante (itens 65 e 66) e o botão "news". Conferido no ar: janela de Login presente, botão "news", `/perfil`, `/assinatura` e `/admin` respondem 200.
- **Atenção, segue pendente:** modelo "Magic Link" no Supabase e SMTP (Resend). Sem eles o código por e-mail pode não chegar a assinantes reais; receber um código real não foi testado.
- `main` enviada ao GitHub (`origin`).
