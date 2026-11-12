-- Usuário ROOT FICTÍCIO só para tests/equipe.mjs (nada de pessoa real).
-- 1) Troque ROOT_EMAIL e SENHA abaixo, rode no SQL Editor, depois rode o teste:
--      TEST_ROOT_EMAIL=... TEST_ROOT_PW=... node tests/equipe.mjs
-- 2) Ao terminar, rode o bloco "LIMPEZA" (apaga os usuários de teste e os registros de auditoria deles).

-- CRIAR
with u as (
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', 'ROOT_EMAIL@maptec.test',
          extensions.crypt('SENHA', extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '')
  returning id, email),
i as (
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  select id::text, id, jsonb_build_object('sub', id::text, 'email', email, 'email_verified', true), 'email', now(), now(), now() from u)
insert into public.maptec_admins (user_id, nome, cargo, papel, permissoes) select id, 'TESTE ROOT', 'Teste', 'root', '{}' from u;

-- LIMPEZA (rode depois do teste)
-- delete from public.maptec_auditoria where quem_nome in ('TESTE ROOT', 'TESTE DIRETORA')
--    or quem in (select id from auth.users where email like '%@maptec.test');
-- delete from auth.users where email like '%@maptec.test';   -- maptec_admins some junto (ON DELETE CASCADE)
