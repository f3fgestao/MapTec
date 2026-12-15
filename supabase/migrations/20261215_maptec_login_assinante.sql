-- 15/12/2026 (item 65): login do assinante por e-mail + codigo (Supabase Auth). So quem paga (tem assinatura) tem login; Leitor nao tem.
-- Aditiva: so cria 2 funcoes. RLS "so o proprio cadastro" e indices unicos (documento, user_id, token) ja existiam.
-- maptec_meu_token(): devolve o token (link pessoal) da pessoa ligada ao login; o painel (perfil/assinatura) continua funcionando por token.
create or replace function public.maptec_meu_token()
returns uuid language sql stable security definer set search_path = public
as $$ select token from public.maptec_pessoas where user_id = (select auth.uid()) limit 1 $$;
revoke all on function public.maptec_meu_token() from public, anon;
grant execute on function public.maptec_meu_token() to authenticated;

-- maptec_auth_id_por_email(): so a Edge Function maptec-acesso (service_role) usa, para achar login ja existente.
create or replace function public.maptec_auth_id_por_email(p_email text)
returns uuid language sql stable security definer set search_path = public, auth
as $$ select id from auth.users where lower(email) = lower(p_email) limit 1 $$;
revoke all on function public.maptec_auth_id_por_email(text) from public, anon, authenticated;
grant execute on function public.maptec_auth_id_por_email(text) to service_role;
