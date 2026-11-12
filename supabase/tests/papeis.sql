-- Testes de papéis e permissões, direto no banco. NÃO deixa nada gravado (nem usuário novo, nem alteração nas contas existentes).
-- Como rodar: cole no SQL Editor do Supabase. Resultado esperado: o erro "TESTES OK ... (rollback proposital)".
-- Os "logins" são simulados com as claims do JWT (sub + aal), exatamente como o PostgREST faz.
do $$
declare
  u_root uuid := gen_random_uuid(); u_dir uuid := gen_random_uuid();
  ok int := 0; n int; r jsonb; cfg_priv int; prod int; aud int;
begin
  -- Não cria usuário nenhum: usa as duas contas admin que já existem e só as altera DENTRO desta transação (desfeita no fim).
  select user_id into u_root from public.maptec_admins order by criado_em limit 1;
  select user_id into u_dir from public.maptec_admins where user_id <> u_root order by criado_em limit 1;
  assert u_root is not null and u_dir is not null, 'este teste precisa de pelo menos 2 contas em maptec_admins';
  update public.maptec_admins set papel = 'root', nome = 'TESTE ROOT', cargo = 'Teste', permissoes = '{}', ativo = true where user_id = u_root;
  update public.maptec_admins set papel = 'diretora', nome = 'TESTE DIRETORA', cargo = 'Diretora Executiva', permissoes = array['geral','filas','convites'], ativo = true where user_id = u_dir;

  -- ===== ROOT sem MFA (aal1): ninguém entra =====
  perform set_config('request.jwt.claims', json_build_object('sub', u_root, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  execute 'set local role authenticated';
  assert public.maptec_sou_root() = false and public.maptec_pode('geral') = false and public.maptec_pode('equipe') = false, 'aal1 não pode entrar'; ok := ok + 1;
  assert (select count(*) from public.maptec_cadastros) = 0 and (select count(*) from public.maptec_convites) = 0 and (select count(*) from public.maptec_auditoria) = 0, 'aal1 leu tabelas de gestão'; ok := ok + 1;
  begin perform * from public.maptec_equipe_listar(); assert false, 'aal1 listou a equipe'; exception when insufficient_privilege then ok := ok + 1; end;
  r := public.maptec_meu_perfil();
  assert r->>'papel' = 'root' and (r->>'aal2')::boolean = false and r->>'nome' = 'TESTE ROOT', 'perfil no aal1: ' || r::text; ok := ok + 1;

  -- ===== ROOT com MFA (aal2) =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_root, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  assert public.maptec_sou_root() and public.maptec_pode('equipe') and public.maptec_pode('configuracoes') and public.maptec_pode('financeiro'), 'root aal2 deveria poder tudo'; ok := ok + 1;
  select count(*) into cfg_priv from public.maptec_config where not publico;
  select count(*) into prod from public.maptec_produtos; select count(*) into aud from public.maptec_auditoria;
  assert cfg_priv > 0 and prod > 0 and aud > 0, 'root deveria ler config privada, produtos e auditoria'; ok := ok + 1;
  assert (select count(*) from public.maptec_equipe_listar()) >= 2, 'root deveria listar a equipe'; ok := ok + 1;

  -- ===== DIRETORA (aal2): só as áreas dela =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_dir, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  assert public.maptec_pode('filas') and public.maptec_pode('convites') and public.maptec_pode('geral'), 'diretora deveria poder filas/convites/geral'; ok := ok + 1;
  assert not public.maptec_pode('financeiro') and not public.maptec_pode('auditoria') and not public.maptec_pode('configuracoes') and not public.maptec_pode('equipe') and not public.maptec_sou_root(), 'diretora pode além do liberado'; ok := ok + 1;
  assert (select count(*) from public.maptec_config where not publico) = 0, 'diretora leu config privada'; ok := ok + 1;
  begin insert into public.maptec_config(chave, valor, publico) values ('TESTE_NAO_PODE', 'true', true); assert false, 'diretora gravou config'; exception when insufficient_privilege then ok := ok + 1; end;
  update public.maptec_config set valor = 'true' where chave = 'FEATURE_PAGAMENTOS'; get diagnostics n = row_count;
  assert n = 0, 'diretora alterou config'; ok := ok + 1;
  delete from public.maptec_config where chave = 'FEATURE_RECLAMACOES'; get diagnostics n = row_count;
  assert n = 0, 'diretora apagou config'; ok := ok + 1;
  begin perform * from public.maptec_equipe_listar(); assert false, 'diretora listou a equipe'; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.maptec_equipe_salvar(u_dir, 'X Y', 'x', array['financeiro'], true); assert false, 'diretora salvou equipe'; exception when insufficient_privilege then ok := ok + 1; end;
  assert (select count(*) from public.maptec_admins) = 1, 'diretora enxerga mais que a própria linha'; ok := ok + 1;
  update public.maptec_admins set papel = 'root', permissoes = array['financeiro'] where user_id = u_dir; get diagnostics n = row_count;
  assert n = 0, 'diretora se promoveu'; ok := ok + 1;
  begin insert into public.maptec_admins(user_id, papel) values (gen_random_uuid(), 'root'); assert false, 'diretora criou admin'; exception when insufficient_privilege or foreign_key_violation then ok := ok + 1; end;
  assert (select count(*) from public.maptec_produtos) = 0 and (select count(*) from public.maptec_auditoria) = 0, 'diretora leu financeiro/auditoria'; ok := ok + 1;
  begin insert into public.maptec_fabricantes(segmento, nome) values ('inversores', 'TESTE NAO PODE'); assert false, 'diretora gravou fabricante'; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.maptec_importar_base('[]'::jsonb); assert false, 'importar'; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.maptec_decidir_empresas(array[]::uuid[], 'aprovar'); assert false, 'decidir empresas'; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.maptec_fin_resumo(current_date); assert false, 'financeiro'; exception when insufficient_privilege then ok := ok + 1; end;
  begin perform public.maptec_salvar_whatsapp_atendimento('5562999990000'); assert false, 'whatsapp'; exception when insufficient_privilege then ok := ok + 1; end;
  perform count(*) from public.maptec_cadastros; perform count(*) from public.maptec_convites; ok := ok + 1;  -- as áreas dela leem sem erro

  -- ===== ROOT edita a diretora =====
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_root, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  perform public.maptec_equipe_salvar(u_dir, 'TESTE DIRETORA', 'Diretora Executiva', array['geral','filas','convites','financeiro'], true);
  begin perform public.maptec_equipe_salvar(u_dir, 'TESTE DIRETORA', 'x', array['equipe'], true); assert false, 'liberou equipe'; exception when sqlstate '22023' then ok := ok + 1; end;
  begin update public.maptec_admins set permissoes = array['configuracoes'] where user_id = u_dir; assert false, 'constraint não segurou'; exception when check_violation then ok := ok + 1; end;
  perform public.maptec_equipe_salvar(u_root, 'TESTE ROOT', 'Teste', array[]::text[], false);   -- na própria conta a situação não muda
  assert public.maptec_sou_root(), 'root se desativou'; ok := ok + 1;
  -- a nova área vale na hora para a diretora
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', u_dir, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  execute 'set local role authenticated';
  assert public.maptec_pode('financeiro') and not public.maptec_pode('equipe'), 'permissão nova não valeu'; ok := ok + 1;
  -- desativada: bloqueia na hora
  execute 'reset role';
  update public.maptec_admins set ativo = false where user_id = u_dir;
  execute 'set local role authenticated';
  assert not public.maptec_pode('geral') and not public.maptec_pode('financeiro') and (public.maptec_meu_perfil()->>'ativo')::boolean = false, 'desativada ainda pode'; ok := ok + 1;
  execute 'reset role';

  -- ===== Auditoria com o nome de quem fez =====
  assert exists (select 1 from public.maptec_auditoria where quem = u_root and quem_nome = 'TESTE ROOT' and tabela = 'maptec_admins' and acao = 'update'), 'auditoria sem o nome de quem fez'; ok := ok + 1;

  raise exception 'TESTES OK: % verificações passaram (rollback proposital)', ok using errcode = 'MT000';
end $$;
