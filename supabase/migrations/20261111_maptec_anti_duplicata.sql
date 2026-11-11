-- MapTec (11/11/2026): regra única contra cadastro duplicado.
-- Padrão que já existia: chave natural com índice UNIQUE + INSERT ... ON CONFLICT
--   (técnicos e convites pelo WhatsApp, pessoas pelo CPF/CNPJ, empresas pelo CNPJ, fabricantes por segmento+nome).
-- O que muda aqui:
--   1) telefone normalizado em E.164 (+55...) numa coluna calculada "telefone_e164";
--   2) índice UNIQUE nesse telefone onde o telefone identifica a pessoa (pessoas físicas, técnicos, convites);
--      empresas continuam únicas pelo CNPJ (na BASE um mesmo telefone, ex. o do contador, serve a várias empresas);
--   3) todo INSERT/importação passa a preencher só o que está vazio: dado já preenchido nunca é sobrescrito.
-- Sem DROP: tudo aqui só acrescenta.

-- ===== 1) Telefone em E.164 =====
create or replace function public.maptec_fone_e164(p text, p_pais text default 'BR') returns text
language sql immutable set search_path to '' as $$
  select case
    when coalesce(p_pais,'BR') <> 'BR' and d ~ '^[1-9]\d{7,14}$' then '+' || d   -- número de fora: já vem com o código do país
    when d ~ '^55[1-9]\d{9,10}$' then '+' || d                                    -- 55 + DDD + número
    when d ~ '^[1-9]\d{9,10}$'   then '+55' || d                                  -- DDD + número
    when d ~ '^[1-9]\d{11,14}$'  then '+' || d                                    -- outro país
  end
  from (select regexp_replace(coalesce(p,''), '\D', '', 'g') d) x
$$;

alter table public.maptec_pessoas   add column if not exists telefone_e164 text generated always as (public.maptec_fone_e164(whatsapp, 'BR')) stored;
alter table public.maptec_tecnicos  add column if not exists telefone_e164 text generated always as (public.maptec_fone_e164(whatsapp, 'BR')) stored;
alter table public.maptec_cadastros add column if not exists telefone_e164 text generated always as (public.maptec_fone_e164(whatsapp, 'BR')) stored;
alter table public.maptec_convites  add column if not exists telefone_e164 text generated always as (public.maptec_fone_e164(whatsapp, pais)) stored;

-- ===== 2) Índices UNIQUE =====
create unique index if not exists maptec_tecnicos_fone_key on public.maptec_tecnicos (telefone_e164);
create unique index if not exists maptec_convites_fone_key on public.maptec_convites (telefone_e164);
-- pessoa física (CPF ou ainda sem documento): um cadastro por telefone. Pessoa jurídica é única pelo CNPJ (documento).
create unique index if not exists maptec_pessoas_fone_key on public.maptec_pessoas (telefone_e164) where tipo_doc is distinct from 'cnpj';
-- fila de cadastros: é histórico de envios (a mesma pessoa pode enviar vários), então só índice de busca
create index if not exists maptec_cadastros_fone_idx on public.maptec_cadastros (telefone_e164);
-- empresas: CNPJ único também pelos dígitos (com ou sem pontuação)
create unique index if not exists maptec_empresas_cnpj_num_key on public.maptec_empresas ((regexp_replace(cnpj, '\D', '', 'g'))) where cnpj is not null;

-- ===== 3) Cadastro único de pessoas: acha pelo documento, depois pelo telefone; preenche só o que falta =====
-- p: { documento, nome, razao, email, whatsapp (só dígitos, DDD+número), cep, endereco (objeto), uf, cidade, termos }
create or replace function public.maptec_pessoa_upsert(p jsonb) returns uuid
language plpgsql security definer set search_path to '' as $$
declare
  v_doc text := nullif(regexp_replace(coalesce(p->>'documento',''), '\D', '', 'g'), '');
  v_tipo text;
  v_zap text := nullif(regexp_replace(coalesce(p->>'whatsapp',''), '\D', '', 'g'), '');
  v_fone text;
  v_nome text := trim(coalesce(p->>'nome',''));
  v_end jsonb := nullif(jsonb_strip_nulls(coalesce(p->'endereco','{}'::jsonb)), '{}'::jsonb);
  e public.maptec_pessoas; v_id uuid;
begin
  v_tipo := case length(v_doc) when 11 then 'cpf' when 14 then 'cnpj' end;
  if v_tipo is null then v_doc := null; end if;
  v_fone := public.maptec_fone_e164(v_zap, 'BR');
  if v_doc is not null then
    select * into e from public.maptec_pessoas where documento = v_doc for update;
  end if;
  if e.id is null and v_fone is not null and v_tipo is distinct from 'cnpj' then
    select * into e from public.maptec_pessoas where telefone_e164 = v_fone and tipo_doc is distinct from 'cnpj' for update;
    if e.id is not null and e.documento is not null and v_doc is not null and e.documento <> v_doc then
      raise exception 'Este WhatsApp já está cadastrado com outro CPF. Use outro número ou escreva para contato@maptec.app.br' using errcode='P0001';
    end if;
  end if;
  if e.id is null then
    insert into public.maptec_pessoas(documento, tipo_doc, nome, razao, email, whatsapp, cep, endereco, uf, cidade, termos, termos_em)
    values (v_doc, v_tipo, v_nome, nullif(p->>'razao',''), nullif(lower(p->>'email'),''), v_zap,
            nullif(regexp_replace(coalesce(p->>'cep',''), '\D', '', 'g'), ''), v_end,
            nullif(upper(p->>'uf'),''), nullif(trim(coalesce(p->>'cidade','')),''),
            nullif(p->>'termos',''), case when nullif(p->>'termos','') is not null then now() end)
    on conflict do nothing
    returning id into v_id;
    if v_id is not null then return v_id; end if;
    -- outro envio criou a mesma pessoa no mesmo instante: usa a que ficou
    select * into e from public.maptec_pessoas
     where (v_doc is not null and documento = v_doc)
        or (v_fone is not null and v_tipo is distinct from 'cnpj' and telefone_e164 = v_fone and tipo_doc is distinct from 'cnpj')
     order by (documento = v_doc) desc nulls last limit 1 for update;
    if e.id is null then raise exception 'Não foi possível gravar o cadastro. Tente de novo.' using errcode='P0001'; end if;
  end if;
  update public.maptec_pessoas x set
    documento = coalesce(x.documento, v_doc),
    tipo_doc  = coalesce(x.tipo_doc, v_tipo),
    nome      = coalesce(nullif(x.nome,''), v_nome),
    razao     = coalesce(nullif(x.razao,''), nullif(p->>'razao','')),
    email     = coalesce(nullif(x.email,''), nullif(lower(p->>'email'),'')),
    whatsapp  = case when coalesce(x.whatsapp,'') <> '' then x.whatsapp
                     when coalesce(x.tipo_doc, v_tipo) = 'cnpj' then v_zap
                     when not exists (select 1 from public.maptec_pessoas o where o.id <> x.id and o.telefone_e164 = v_fone and o.tipo_doc is distinct from 'cnpj') then v_zap
                     else x.whatsapp end,
    cep       = coalesce(nullif(x.cep,''), nullif(regexp_replace(coalesce(p->>'cep',''), '\D', '', 'g'), '')),
    endereco  = coalesce(nullif(jsonb_strip_nulls(x.endereco), '{}'::jsonb), v_end),
    uf        = coalesce(nullif(x.uf,''), nullif(upper(p->>'uf'),'')),
    cidade    = coalesce(nullif(x.cidade,''), nullif(trim(coalesce(p->>'cidade','')),'')),
    termos    = coalesce(nullif(p->>'termos',''), x.termos),   -- novo aceite dos termos é um fato novo: registra a versão aceita agora
    termos_em = case when nullif(p->>'termos','') is not null then now() else x.termos_em end,
    atualizado_em = now()
  where x.id = e.id;
  return e.id;
end $$;
revoke all on function public.maptec_pessoa_upsert(jsonb) from public, anon, authenticated;

-- ===== 4) Cadastro público: mesma validação de antes; a pessoa passa pelo cadastro único =====
create or replace function public.maptec_cadastrar(p_tipo text, p_dados jsonb)
returns text language plpgsql security definer set search_path to '' as $$
declare
  v_ip text := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1);
  v_zap text := regexp_replace(coalesce(p_dados->>'whatsapp',''), '\D', '', 'g');
  v_uf text := upper(coalesce(p_dados->>'uf',''));
  v_nome text := trim(coalesce(p_dados->>'nome',''));
  v_doc text := regexp_replace(coalesce(p_dados->>'documento',''), '\D', '', 'g');
  v_pes uuid; v_id uuid;
begin
  if coalesce(p_dados->>'site','') <> '' then return 'ok'; end if;
  if p_tipo not in ('empresa','mao_de_obra','plano','anunciar','pedido','reclamacao','contato','lgpd') then raise exception 'Tipo inválido' using errcode='22023'; end if;
  if length(p_dados::text) > 12000 then raise exception 'Dados grandes demais' using errcode='22023'; end if;
  if length(v_nome) not between 2 and 120 then raise exception 'Informe seu nome' using errcode='22023'; end if;
  if v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap,3); end if;
  if v_zap !~ '^\d{10,11}$' then raise exception 'WhatsApp inválido' using errcode='22023'; end if;
  if v_uf <> '' and v_uf not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO') then raise exception 'Estado inválido' using errcode='22023'; end if;
  if coalesce(p_dados->>'termos','') = '' then raise exception 'Aceite os termos de uso' using errcode='22023'; end if;
  if p_tipo in ('empresa','mao_de_obra','plano') then
    if not public.maptec_doc_valido(v_doc) then raise exception 'CPF ou CNPJ inválido' using errcode='22023'; end if;
    if p_tipo = 'empresa' and length(v_doc) <> 14 then raise exception 'Empresa precisa de CNPJ' using errcode='22023'; end if;
    if regexp_replace(coalesce(p_dados->>'cep',''),'\D','','g') !~ '^\d{8}$' then raise exception 'CEP inválido' using errcode='22023'; end if;
    if coalesce(p_dados->>'email','') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido' using errcode='22023'; end if;
    if coalesce(p_dados->>'numero','') = '' then raise exception 'Informe o número do endereço' using errcode='22023'; end if;
  end if;
  if v_ip <> '' and (select count(*) from public.maptec_cadastros where ip=v_ip and criado_em > now()-interval '1 hour') >= 8 then
    raise exception 'Muitos envios em pouco tempo. Tente mais tarde.' using errcode='P0001'; end if;
  if v_doc <> '' and public.maptec_doc_valido(v_doc) then
    v_pes := public.maptec_pessoa_upsert(jsonb_build_object(
      'documento', v_doc, 'nome', v_nome, 'razao', p_dados->>'razao', 'email', p_dados->>'email', 'whatsapp', v_zap,
      'cep', p_dados->>'cep',
      'endereco', jsonb_build_object('logradouro',p_dados->>'logradouro','numero',p_dados->>'numero','complemento',p_dados->>'complemento','bairro',p_dados->>'bairro'),
      'uf', v_uf, 'cidade', p_dados->>'cidade', 'termos', p_dados->>'termos'));
  end if;
  insert into public.maptec_cadastros(tipo,dados,nome,whatsapp,uf,cidade,termos,ip,pessoa_id,documento)
    values (p_tipo, p_dados - 'site', v_nome, v_zap, nullif(v_uf,''), nullif(trim(coalesce(p_dados->>'cidade','')),''), p_dados->>'termos', nullif(v_ip,''), v_pes, nullif(v_doc,''))
    returning id into v_id;
  return v_id::text;
end $$;
revoke all on function public.maptec_cadastrar(text,jsonb) from public;
grant execute on function public.maptec_cadastrar(text,jsonb) to anon, authenticated;

-- ===== 5) Convite: a pessoa também passa pelo cadastro único =====
create or replace function public.maptec_convite_concluir(p_token text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  c public.maptec_convites;
  v_nome text := trim(regexp_replace(coalesce(p_dados->>'nome',''), '\s+', ' ', 'g'));
  v_uf text := upper(trim(coalesce(p_dados->>'uf','')));
  v_cid text := trim(regexp_replace(coalesce(p_dados->>'cidade',''), '\s+', ' ', 'g'));
  v_seg text := trim(coalesce(p_dados->>'segmento_principal',''));
  v_termos text; v_zap text; v_pes uuid; v_prof uuid;
begin
  if coalesce(p_token,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Convite inválido' using errcode='22023'; end if;
  if p_dados is null or length(p_dados::text) > 4000 then raise exception 'Dados inválidos' using errcode='22023'; end if;
  select * into c from public.maptec_convites where token = p_token::uuid for update;
  if not found then raise exception 'Convite inválido' using errcode='22023'; end if;
  if c.status = 'lgpd_ok' then raise exception 'Este convite já foi concluído' using errcode='P0001'; end if;
  if c.status in ('recusado','descadastrado') then raise exception 'Este convite não está mais disponível' using errcode='P0001'; end if;
  if (p_dados->'aceite') is distinct from 'true'::jsonb then raise exception 'Aceite os termos de uso' using errcode='22023'; end if;
  if length(v_nome) not between 2 and 120 then raise exception 'Informe seu nome' using errcode='22023'; end if;
  if v_uf not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO','EX') then
    raise exception 'Estado inválido' using errcode='22023'; end if;
  if length(v_cid) not between 2 and 80 then raise exception 'Informe sua cidade' using errcode='22023'; end if;
  if v_seg not in ('Energia solar e GD','Redes e infraestrutura','Equipamentos e materiais','Armazenamento e mobilidade','Energia e gestão',
                   'Engenharia e serviços','Capacitação','Mão de obra','Locação de equipamentos','Projeto e arquitetura') then
    raise exception 'Escolha o segmento principal' using errcode='22023'; end if;
  select valor #>> '{}' into v_termos from public.maptec_config where chave = 'termos_versao';
  v_termos := coalesce(nullif(v_termos,''), 'sem versão');

  v_zap := c.whatsapp;
  if c.pais = 'BR' and v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap, 3); end if;
  v_pes := c.pessoa_id;
  if v_pes is null then
    v_pes := public.maptec_pessoa_upsert(jsonb_build_object('nome', v_nome, 'whatsapp', v_zap, 'uf', v_uf, 'cidade', v_cid, 'termos', v_termos));
  else
    update public.maptec_pessoas set termos = v_termos, termos_em = now(),
      uf = coalesce(uf, v_uf), cidade = coalesce(cidade, v_cid), atualizado_em = now()
    where id = v_pes;
  end if;

  select id into v_prof from public.maptec_profissionais where pessoa_id = v_pes order by criado_em limit 1;
  if v_prof is null then
    insert into public.maptec_profissionais(pessoa_id, uf, cidade, segmento_principal, ativo)
      values (v_pes, v_uf, v_cid, v_seg, true)
      returning id into v_prof;
  else
    update public.maptec_profissionais set uf = coalesce(uf, v_uf), cidade = coalesce(cidade, v_cid),
      segmento_principal = coalesce(segmento_principal, v_seg), ativo = true, atualizado_em = now()
    where id = v_prof;
  end if;

  update public.maptec_convites set pessoa_id = v_pes, status = 'lgpd_ok', lgpd_em = now(),
    aceito_em = coalesce(aceito_em, now()), atualizado_em = now()
  where id = c.id;
  perform public.maptec_audita('convite_concluir', 'maptec_convites', c.id::text,
    jsonb_build_object('pessoa', v_pes, 'profissional', v_prof, 'termos', v_termos));
  return jsonb_build_object('nome', v_nome, 'status', 'lgpd_ok');
end $$;
revoke all on function public.maptec_convite_concluir(text, jsonb) from public;
grant execute on function public.maptec_convite_concluir(text, jsonb) to anon, authenticated;

-- ===== 6) Cobrança avulsa (painel): pessoa pelo cadastro único =====
create or replace function public.maptec_fin_nova_cobranca(p jsonb)
returns uuid language plpgsql security definer set search_path to '' as $$
declare v uuid; v_pes uuid := nullif(p->>'pessoa_id','')::uuid;
begin
  if not (public.maptec_eh_admin() or auth.role()='service_role') then raise exception 'Sem permissão' using errcode='42501'; end if;
  if v_pes is null then
    v_pes := public.maptec_pessoa_upsert(jsonb_build_object('nome', p->>'nome', 'email', p->>'email',
      'whatsapp', regexp_replace(regexp_replace(coalesce(p->>'whatsapp',''),'\D','','g'), '^55(\d{10,11})$', '\1'),
      'documento', p->>'documento'));
  end if;
  insert into public.maptec_cobrancas(pessoa_id, produto_id, descricao, tipo, valor, vencimento, uf)
  values (v_pes, coalesce(nullif(p->>'produto_id',''),'anuncio'), coalesce(nullif(p->>'descricao',''),'Cobrança MapTec'),
          case when nullif(p->>'vencimento','') is null then 'imediata' else 'vencimento' end,
          (p->>'valor')::numeric, nullif(p->>'vencimento','')::date, (select uf from public.maptec_pessoas where id=v_pes))
  returning id into v;
  perform public.maptec_audita('fin_cobranca_avulsa','maptec_cobrancas',v::text,p);
  return v;
end $$;

-- ===== 7) Sugestão de contato: técnico único pelo telefone E.164, sem sobrescrever nome/empresa/cidade =====
create or replace function public.maptec_sugerir(p_fabricante text, p_tipo text, p_novo text, p_substitui text, p_nome text, p_whatsapp text, p_empresa text, p_cidade text, p_opt_in boolean, p_site text default null, p_segmento text default 'inversores')
returns text language plpgsql security definer set search_path to '' as $$
declare
  v_ip text := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1);
  v_zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_seg text := coalesce(nullif(p_segmento,''), 'inversores');
  v_fab uuid; v_tec uuid;
begin
  if coalesce(p_site, '') <> '' then return 'ok'; end if;  -- honeypot: robô preencheu o campo oculto
  if length(trim(coalesce(p_fabricante,''))) not between 1 and 80
     or length(trim(coalesce(p_novo,''))) not between 1 and 200
     or length(trim(coalesce(p_nome,''))) not between 2 and 80
     or length(coalesce(p_substitui,'')) > 200 or length(coalesce(p_empresa,'')) > 120 or length(coalesce(p_cidade,'')) > 80
     or p_tipo not in ('telefone','email','remocao','outro')
     or v_seg not in ('inversores','modulos','reles','transformadores','equipamentos','epi','ferramentas') then
    raise exception 'Dados inválidos' using errcode = '22023';
  end if;
  if v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap, 3); end if;
  if v_zap !~ '^\d{10,11}$' then raise exception 'WhatsApp inválido' using errcode = '22023'; end if;
  if v_ip <> '' and (select count(*) from public.maptec_sugestoes where ip = v_ip and criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'Muitas sugestões em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.maptec_sugestoes s join public.maptec_tecnicos t on t.id = s.tecnico_id
      where t.telefone_e164 = public.maptec_fone_e164(v_zap, 'BR') and s.criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'Muitas sugestões em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
  end if;

  select id into v_fab from public.maptec_fabricantes where segmento = v_seg and lower(nome) = lower(trim(p_fabricante));
  insert into public.maptec_tecnicos as t (whatsapp, nome, empresa, cidade, opt_in, contribuicoes)
    values (v_zap, trim(p_nome), nullif(trim(p_empresa),''), nullif(trim(p_cidade),''), coalesce(p_opt_in,false), 1)
  on conflict (telefone_e164) do update set
    nome = coalesce(nullif(t.nome,''), excluded.nome),
    empresa = coalesce(nullif(t.empresa,''), excluded.empresa),
    cidade = coalesce(nullif(t.cidade,''), excluded.cidade),
    opt_in = t.opt_in or excluded.opt_in,
    contribuicoes = t.contribuicoes + 1,
    atualizado_em = now()
  returning t.id into v_tec;

  insert into public.maptec_sugestoes (fabricante_id, fabricante_nome, segmento, tipo, novo, substitui, tecnico_id, ip)
    values (v_fab, trim(p_fabricante), v_seg, p_tipo, trim(p_novo), nullif(trim(p_substitui),''), v_tec, nullif(v_ip,''));
  return 'ok';
end $$;

-- ===== 8) Importação da BASE: CNPJ sempre no mesmo formato; em quem já existe, só completa o que está vazio =====
create or replace function public.maptec_importar_base(p_linhas jsonb)
returns int language plpgsql security definer set search_path to '' as $$
declare n int;
begin
  if not (public.maptec_eh_admin() or auth.role() = 'service_role' or current_user = 'postgres') then
    raise exception 'Sem permissão' using errcode='42501'; end if;
  insert into public.maptec_empresas as e (nome, razao, cnpj, telefones, email, uf, cidade, grupo, desde, ano_inicio, porte, capital, cnae, cnaes, pontuacao, lista, status, origem)
  select distinct on (cnpj_fmt)
         coalesce(nullif(x->>'fantasia',''), x->>'razao'), x->>'razao', cnpj_fmt,
         coalesce(array(select jsonb_array_elements_text(x->'telefones')), '{}'), nullif(lower(x->>'email'),''),
         upper(x->>'uf'), x->>'cidade', x->>'grupo', x->>'ano', nullif(x->>'ano','')::int, x->>'porte',
         nullif(x->>'capital','')::numeric, x->>'cnae', x->>'cnaes', nullif(x->>'pontuacao','')::numeric,
         coalesce(nullif(x->>'lista',''),'base'), coalesce(nullif(x->>'status',''),'pre_selecionada'), 'BASE'
  from jsonb_array_elements(p_linhas) x
  cross join lateral (select regexp_replace(regexp_replace(coalesce(x->>'cnpj',''), '\D', '', 'g'),
                             '^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$', '\1.\2.\3/\4-\5') cnpj_fmt) f
  where cnpj_fmt ~ '^\d{2}\.\d{3}\.\d{3}/\d{4}-\d{2}$'
  on conflict (cnpj) where cnpj is not null do update set
    razao = coalesce(nullif(e.razao,''), excluded.razao),
    telefones = case when cardinality(e.telefones) > 0 then e.telefones else excluded.telefones end,
    email = coalesce(nullif(e.email,''), excluded.email),
    cidade = coalesce(nullif(e.cidade,''), excluded.cidade),
    grupo = coalesce(nullif(e.grupo,''), excluded.grupo),
    desde = coalesce(nullif(e.desde,''), excluded.desde),
    ano_inicio = coalesce(e.ano_inicio, excluded.ano_inicio),
    porte = coalesce(nullif(e.porte,''), excluded.porte),
    capital = coalesce(e.capital, excluded.capital),
    cnae = coalesce(nullif(e.cnae,''), excluded.cnae),
    cnaes = coalesce(nullif(e.cnaes,''), excluded.cnaes),
    pontuacao = coalesce(e.pontuacao, excluded.pontuacao),
    atualizado_em = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.maptec_importar_base(jsonb) from public, anon;
grant execute on function public.maptec_importar_base(jsonb) to authenticated;

-- ===== 9) Importação de convites (lista de contatos): único pelo telefone; só completa o que falta =====
-- p_linhas: [{ nome, nome_contato, whatsapp, pais, ddd, tipo, origem }]
create or replace function public.maptec_convites_importar(p_linhas jsonb)
returns int language plpgsql security definer set search_path to '' as $$
declare n int;
begin
  if not (public.maptec_eh_admin() or auth.role() = 'service_role' or current_user = 'postgres') then
    raise exception 'Sem permissão' using errcode='42501'; end if;
  insert into public.maptec_convites as c (nome, nome_contato, whatsapp, pais, ddd, tipo, origem)
  select distinct on (public.maptec_fone_e164(zap, pais))
         nullif(trim(x->>'nome'),''), nullif(trim(x->>'nome_contato'),''), zap, pais, nullif(x->>'ddd',''),
         coalesce(nullif(x->>'tipo',''),'profissional'), coalesce(nullif(trim(x->>'origem'),''),'Importação')
  from jsonb_array_elements(p_linhas) x
  cross join lateral (select coalesce(nullif(upper(x->>'pais'),''),'BR') pais) a
  cross join lateral (select case when a.pais = 'BR' and d ~ '^\d{10,11}$' then '55' || d else d end zap
                        from (select regexp_replace(coalesce(x->>'whatsapp',''), '\D', '', 'g') d) y) b
  where public.maptec_fone_e164(zap, pais) is not null
  on conflict (telefone_e164) do update set
    nome = coalesce(nullif(c.nome,''), excluded.nome),
    nome_contato = coalesce(nullif(c.nome_contato,''), excluded.nome_contato),
    ddd = coalesce(nullif(c.ddd,''), excluded.ddd),
    atualizado_em = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.maptec_convites_importar(jsonb) from public, anon;
grant execute on function public.maptec_convites_importar(jsonb) to authenticated;
