# E-mails do Supabase Auth em português (marca MapTec)

Estes três arquivos substituem os e-mails padrão em inglês. Nenhum cita nome de pessoa. O link já leva ao painel (`https://www.maptec.com.br/admin`) com o código do convite em `token_hash`; o painel troca o código por sessão só quando a pessoa abre a página, então programas que "pré-visualizam" links de e-mail não gastam o convite.

## Onde colar (Supabase → Authentication → Email Templates)

| Modelo do Supabase | Arquivo | Assunto |
| --- | --- | --- |
| Invite user | `convite.html` | Seu acesso à gestão do MapTec |
| Reset password | `recuperar-senha.html` | Crie uma nova senha para a gestão do MapTec |
| Confirm signup | `confirmacao.html` | Confirme seu e-mail no MapTec |

Cole o conteúdo do arquivo em "Message body" (aba Source) e o assunto em "Subject heading".

## Ajustes do projeto Auth (só pelo painel do Supabase; o Claude Code não consegue pela conexão atual)

1. **Authentication → URL Configuration**
   - *Site URL*: `https://www.maptec.com.br`
   - *Redirect URLs*: `https://www.maptec.com.br/admin`, `https://testes.maptec-eim.pages.dev/admin` (prévia) e, se for testar no computador, `http://localhost:8788/admin`.
2. **Authentication → Sign In / Providers → Email**: deixe **Allow new users to sign up** desligado (o acesso à gestão é só por convite) e **Minimum password length** em 10. Se o plano permitir, ligue **Prevent use of leaked passwords**.
3. **Enviar e-mail de verdade (opcional)**: o e-mail padrão do Supabase só entrega para membros da equipe do projeto e tem limite baixo. Para o convite chegar em `admin01@maptec.com.br` (ou em qualquer caixa), configure um SMTP próprio em **Authentication → SMTP Settings** (de preferência de custo zero). Sem isso o convite funciona do mesmo jeito: em **Equipe → Convidar admin** o painel mostra o **link de primeiro acesso** para você enviar por WhatsApp ou outro canal.
