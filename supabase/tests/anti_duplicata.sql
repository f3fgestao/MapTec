-- Testes da regra anti-duplicata, direto no banco. NÃO deixa nada gravado.
-- Resultado esperado: o erro "TESTES OK ... (rollback proposital)", que desfaz tudo o que o teste criou.
do $$
declare ok int := 0; n int; r record; v_tok uuid; base jsonb := '{"nome":"TESTE DUP","whatsapp":"(99) 90000-0001","email":"teste@maptec.test","cep":"74000-000","numero":"10","uf":"GO","cidade":"Goiânia","termos":"v-teste"}';
begin
  -- telefone em E.164
  assert public.maptec_fone_e164('(62) 99999-0000') = '+5562999990000'; ok := ok + 1;
  assert public.maptec_fone_e164('5562999990000') = '+5562999990000'; ok := ok + 1;
  assert public.maptec_fone_e164('+55 62 3333-4444') = '+556233334444'; ok := ok + 1;
  assert public.maptec_fone_e164('351912345678') = '+351912345678'; ok := ok + 1;
  assert public.maptec_fone_e164('14155550100', 'US') = '+14155550100'; ok := ok + 1;
  assert public.maptec_fone_e164('123') is null and public.maptec_fone_e164(null) is null; ok := ok + 1;

  -- pessoas: mesmo CPF e mesmo telefone em 3 envios = 1 pessoa; empresa (CNPJ) com o mesmo telefone = outra pessoa (jurídica)
  perform public.maptec_cadastrar('plano', base || '{"documento":"529.982.247-25"}');
  perform public.maptec_cadastrar('mao_de_obra', base || '{"documento":"52998224725","nome":"OUTRO NOME","email":"outro@maptec.test","cidade":"Anápolis","whatsapp":"5599900000001"}');
  perform public.maptec_cadastrar('empresa', base || '{"documento":"11.222.333/0001-81","razao":"EMPRESA TESTE LTDA"}');
  perform public.maptec_cadastrar('empresa', base || '{"documento":"11222333000181","razao":"OUTRA RAZAO","whatsapp":"99900000009"}');
  select count(*) into n from public.maptec_pessoas where telefone_e164 in ('+5599900000001','+5599900000009');
  assert n = 2, 'esperava 2 pessoas (1 CPF + 1 CNPJ), achei ' || n; ok := ok + 1;
  select * into r from public.maptec_pessoas where documento = '52998224725';
  assert r.nome = 'TESTE DUP' and r.email = 'teste@maptec.test' and r.cidade = 'Goiânia', 'dado preenchido foi sobrescrito (CPF)'; ok := ok + 1;
  select * into r from public.maptec_pessoas where documento = '11222333000181';
  assert r.razao = 'EMPRESA TESTE LTDA' and r.whatsapp = '99900000001', 'dado preenchido foi sobrescrito (CNPJ)'; ok := ok + 1;
  assert (select count(*) from public.maptec_cadastros where telefone_e164 in ('+5599900000001','+5599900000009')) = 4, 'a fila deve guardar os 4 envios'; ok := ok + 1;
  -- outro CPF com o mesmo telefone: recusado
  begin
    perform public.maptec_cadastrar('plano', base || '{"documento":"111.444.777-35"}');
    assert false, 'outro CPF com o mesmo WhatsApp deveria ser recusado';
  exception when sqlstate 'P0001' then ok := ok + 1; end;
  -- o índice segura mesmo fora das funções
  begin
    insert into public.maptec_pessoas(nome, whatsapp) values ('DUPLICADA', '55 99 90000-0001');
    assert false, 'índice UNIQUE do telefone não segurou';
  exception when unique_violation then ok := ok + 1; end;

  -- técnicos (sugestão): mesmo telefone escrito de dois jeitos = 1 técnico, sem trocar o nome
  perform public.maptec_sugerir('Hoymiles','telefone','(11) 3000-0000',null,'TESTE DUP','(99) 90000-0002',null,'Goiânia/GO',false,'','inversores');
  perform public.maptec_sugerir('Hoymiles','telefone','(11) 3000-0001',null,'OUTRO NOME','5599900000002','Empresa X',null,true,'','reles');
  select * into r from public.maptec_tecnicos where telefone_e164 = '+5599900000002';
  assert (select count(*) from public.maptec_tecnicos where telefone_e164 = '+5599900000002') = 1 and r.nome = 'TESTE DUP' and r.empresa = 'Empresa X' and r.contribuicoes = 2 and r.opt_in, 'técnico duplicado ou sobrescrito'; ok := ok + 1;

  -- empresas (BASE): mesmo CNPJ com e sem pontuação = 1 empresa; completa o vazio, não troca o preenchido
  perform public.maptec_importar_base('[{"cnpj":"11.222.333/0001-81","razao":"EMPRESA TESTE LTDA","fantasia":"Empresa Teste","telefones":["(00) 3000-0001"],"uf":"GO","cidade":"Goiânia","grupo":"G1","ano":"2010"}]');
  perform public.maptec_importar_base('[{"cnpj":"11222333000181","razao":"TROCADA","fantasia":"Trocada","telefones":["(00) 3000-0002"],"email":"novo@maptec.test","uf":"GO","cidade":"Outra","grupo":"G2","ano":"2011","porte":"ME"},{"cnpj":"11222333000181","razao":"REPETIDA NO LOTE","uf":"GO"}]');
  select * into r from public.maptec_empresas where regexp_replace(cnpj,'\D','','g') = '11222333000181';
  assert (select count(*) from public.maptec_empresas where regexp_replace(cnpj,'\D','','g') = '11222333000181') = 1, 'empresa duplicada'; ok := ok + 1;
  assert r.razao = 'EMPRESA TESTE LTDA' and r.telefones = array['(00) 3000-0001'] and r.cidade = 'Goiânia' and r.email = 'novo@maptec.test' and r.porte = 'ME', 'BASE: sobrescreveu ou não completou'; ok := ok + 1;

  -- convites: importar de novo um número que já existe não duplica; número novo entra
  select count(*) into n from public.maptec_convites;
  perform public.maptec_convites_importar(jsonb_build_array(
    jsonb_build_object('whatsapp', (select whatsapp from public.maptec_convites order by id limit 1), 'nome', 'NOME TROCADO', 'origem', 'TESTE'),
    jsonb_build_object('whatsapp', '(99) 90000-0003', 'nome_contato', 'Novo Teste', 'origem', 'TESTE'),
    jsonb_build_object('whatsapp', '5599900000003', 'nome', 'Repetido no lote', 'origem', 'TESTE')));
  assert (select count(*) from public.maptec_convites) = n + 1, 'convites: esperava só 1 novo'; ok := ok + 1;
  assert not exists (select 1 from public.maptec_convites where nome = 'NOME TROCADO'), 'convite existente foi sobrescrito'; ok := ok + 1;

  -- convite de quem já tem cadastro (mesmo telefone do CPF acima): reaproveita a pessoa, não cria outra
  insert into public.maptec_convites(nome_contato, whatsapp, origem) values ('Teste Dup', '5599900000001', 'TESTE') returning token into v_tok;
  perform public.maptec_convite_concluir(v_tok::text, '{"nome":"Nome do Convite","uf":"SP","cidade":"São Paulo","segmento_principal":"Mão de obra","aceite":true}');
  assert (select p.documento = '52998224725' and p.nome = 'TESTE DUP' and p.uf = 'GO' from public.maptec_convites c join public.maptec_pessoas p on p.id = c.pessoa_id where c.token = v_tok), 'convite não reaproveitou a pessoa'; ok := ok + 1;
  assert (select count(*) from public.maptec_pessoas where telefone_e164 = '+5599900000001' and tipo_doc is distinct from 'cnpj') = 1; ok := ok + 1;

  -- a função interna do cadastro único não pode ser chamada pelo site nem por quem está logado
  assert not has_function_privilege('anon', 'public.maptec_pessoa_upsert(jsonb)', 'execute') and not has_function_privilege('authenticated', 'public.maptec_pessoa_upsert(jsonb)', 'execute'); ok := ok + 1;

  raise exception 'TESTES OK: % verificações passaram (rollback proposital)', ok using errcode = 'MT000';
end $$;
