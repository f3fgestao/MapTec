-- Testes do fluxo de convite, direto no banco. NÃO deixa nada gravado.
-- Como rodar: cole no SQL Editor do Supabase (ou peça ao Claude Code).
-- Resultado esperado: o erro "TESTES OK ... (rollback proposital)". O erro no fim é de propósito:
-- ele desfaz tudo o que o teste criou. Qualquer outra mensagem = teste que falhou.
do $$
declare
  t uuid; t2 uuid; r jsonb; n int; v_pes uuid; ok int := 0; msg text;
begin
  insert into public.maptec_convites(nome, nome_contato, whatsapp, origem) values ('TESTE CONVITE', 'teste', '5500900000001', 'TESTE AUTOMATIZADO') returning token into t;
  insert into public.maptec_convites(nome, nome_contato, whatsapp, origem) values (null, 'Só Contato', '5500900000002', 'TESTE AUTOMATIZADO') returning token into t2;

  execute 'set local role anon';  -- tudo abaixo roda como o visitante do site (chave pública)

  -- 1. token inválido (formato errado e uuid que não existe)
  r := public.maptec_convite_abrir('abc');
  assert r = '{"nome":null,"status":"invalido"}'::jsonb, 'abrir com token malformado: ' || r::text; ok := ok + 1;
  r := public.maptec_convite_abrir(gen_random_uuid()::text);
  assert r = '{"nome":null,"status":"invalido"}'::jsonb, 'abrir com token inexistente: ' || r::text; ok := ok + 1;
  begin
    perform public.maptec_convite_concluir(gen_random_uuid()::text, '{"nome":"X Y","uf":"GO","cidade":"Goiânia","segmento_principal":"Mão de obra","aceite":true}');
    assert false, 'concluir com token inexistente deveria falhar';
  exception when sqlstate '22023' then ok := ok + 1; end;

  -- 2. primeiro acesso: devolve só nome e status e marca "aceito"
  r := public.maptec_convite_abrir(t::text);
  assert r = '{"nome":"TESTE CONVITE","status":"aceito"}'::jsonb, 'abrir: ' || r::text; ok := ok + 1;
  assert (select array_agg(k order by k) from jsonb_object_keys(r) k) = array['nome','status'], 'abrir devolveu campos a mais'; ok := ok + 1;
  r := public.maptec_convite_abrir(t2::text);
  assert r->>'nome' = 'Só Contato', 'sem nome, usa o nome do contato: ' || r::text; ok := ok + 1;

  -- 3. a chave pública não lê as tabelas
  begin perform 1 from public.maptec_convites limit 1; assert false, 'anon leu maptec_convites';
  exception when insufficient_privilege then ok := ok + 1; end;
  begin perform 1 from public.maptec_profissionais limit 1; assert false, 'anon leu maptec_profissionais';
  exception when insufficient_privilege then ok := ok + 1; end;
  begin perform 1 from public.maptec_pessoas limit 1; assert false, 'anon leu maptec_pessoas';
  exception when insufficient_privilege then ok := ok + 1; end;

  -- 4. sem aceite LGPD nada é criado
  begin
    perform public.maptec_convite_concluir(t::text, '{"nome":"Teste Convite","uf":"GO","cidade":"Goiânia","segmento_principal":"Mão de obra","aceite":false}');
    assert false, 'concluir sem aceite deveria falhar';
  exception when sqlstate '22023' then ok := ok + 1; end;
  begin
    perform public.maptec_convite_concluir(t::text, '{"nome":"Teste Convite","uf":"XX","cidade":"Goiânia","segmento_principal":"Mão de obra","aceite":true}');
    assert false, 'concluir com estado inválido deveria falhar';
  exception when sqlstate '22023' then ok := ok + 1; end;

  execute 'reset role';
  select status, pessoa_id into msg, v_pes from public.maptec_convites where token = t and aceito_em is not null;
  assert msg = 'aceito' and v_pes is null, 'convite deveria estar aceito e sem pessoa'; ok := ok + 1;
  -- convidado sem LGPD: nenhuma pessoa nem profissional com o WhatsApp dele → não aparece em consulta nenhuma
  assert not exists (select 1 from public.maptec_pessoas where whatsapp in ('00900000001','5500900000001','00900000002','5500900000002')), 'pessoa criada antes do aceite LGPD'; ok := ok + 1;
  assert not exists (select 1 from public.maptec_profissionais p join public.maptec_convites c on c.pessoa_id = p.pessoa_id where c.status <> 'lgpd_ok'), 'profissional ligado a convite sem LGPD'; ok := ok + 1;
  -- nenhuma função que o visitante pode chamar lê a lista de convites (só as duas do fluxo)
  select count(*) into n from pg_proc p join pg_namespace s on s.oid = p.pronamespace
   where s.nspname = 'public' and p.prokind = 'f' and has_function_privilege('anon', p.oid, 'execute')
     and p.proname not in ('maptec_convite_abrir','maptec_convite_concluir') and pg_get_functiondef(p.oid) ~* 'maptec_convites';
  assert n = 0, 'há função pública lendo maptec_convites'; ok := ok + 1;
  -- nenhuma política deixa o visitante ler profissionais ou convites
  select count(*) into n from pg_policies where schemaname = 'public' and tablename in ('maptec_convites','maptec_profissionais') and qual !~ 'maptec_eh_admin';
  assert n = 0, 'há política aberta em convites/profissionais'; ok := ok + 1;

  -- 5. concluir de verdade
  execute 'set local role anon';
  r := public.maptec_convite_concluir(t::text, '{"nome":"  Teste   Convite ","uf":"go","cidade":"Goiânia","segmento_principal":"Mão de obra","aceite":true}');
  assert r = '{"nome":"Teste Convite","status":"lgpd_ok"}'::jsonb, 'concluir: ' || r::text; ok := ok + 1;
  -- 6. convite já concluído: não repete, e abrir avisa
  begin
    perform public.maptec_convite_concluir(t::text, '{"nome":"Outro Nome","uf":"SP","cidade":"São Paulo","segmento_principal":"Capacitação","aceite":true}');
    assert false, 'concluir duas vezes deveria falhar';
  exception when sqlstate 'P0001' then ok := ok + 1; end;
  r := public.maptec_convite_abrir(t::text);
  assert r->>'status' = 'lgpd_ok', 'abrir depois de concluído: ' || r::text; ok := ok + 1;
  execute 'reset role';

  select pessoa_id into v_pes from public.maptec_convites where token = t and status = 'lgpd_ok' and lgpd_em is not null and aceito_em is not null;
  assert v_pes is not null, 'convite não ficou lgpd_ok com pessoa'; ok := ok + 1;
  assert (select count(*) from public.maptec_pessoas where id = v_pes and nome = 'Teste Convite' and whatsapp = '00900000001' and uf = 'GO'
          and termos is not null and termos_em is not null) = 1, 'pessoa sem termos/termos_em'; ok := ok + 1;
  assert (select count(*) from public.maptec_profissionais where pessoa_id = v_pes and ativo and uf = 'GO' and cidade = 'Goiânia'
          and segmento_principal = 'Mão de obra') = 1, 'profissional não criado (ou duplicado)'; ok := ok + 1;
  -- o outro convite (só abriu o link) continua sem nada
  assert (select pessoa_id is null and status = 'aceito' from public.maptec_convites where token = t2), 'convite 2 mudou sem LGPD'; ok := ok + 1;
  -- fora do Brasil: grava EX (exterior) na pessoa e no profissional
  perform public.maptec_convite_concluir(t2::text, '{"nome":"Só Contato","uf":"EX","cidade":"Lisboa","segmento_principal":"Capacitação","aceite":true}');
  assert (select count(*) from public.maptec_convites c join public.maptec_pessoas p on p.id = c.pessoa_id join public.maptec_profissionais f on f.pessoa_id = p.id
          where c.token = t2 and p.uf = 'EX' and f.uf = 'EX') = 1, 'exterior deveria gravar EX'; ok := ok + 1;

  raise exception 'TESTES OK: % verificações passaram (rollback proposital)', ok using errcode = 'MT000';
end $$;
