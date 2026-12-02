-- 2026-12-02: cadastro rápido (freemium) — nome, WhatsApp, e-mail, cidade/UF, raio e aceite LGPD.
-- O profissional entra já na busca; o selo "Profissional Qualificado" só vem depois da conferência do registro.

-- 1) Busca: não exige mais docs_verificados nem registro
create or replace function public.maptec_buscar_empresas(p_q text default ''::text, p_uf text default ''::text, p_cidade text default ''::text, p_pagina integer default 0)
 returns table(id uuid, nome text, telefones text[], email text, uf text, cidade text, grupo text, segmentos text, desde text, selo_docs boolean, selo_qualidade boolean)
 language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  q text := maptec_sem_acento(trim(coalesce(p_q,'')));
  pg int := greatest(0, least(coalesce(p_pagina,0), 4));
  tk text[];
begin
  if q <> '' and length(regexp_replace(q,'[^a-z0-9]','','g')) < 2 then return; end if;
  tk := array(
    select case when length(w) >= 7 then left(w,6) else w end
    from unnest(regexp_split_to_array(q,'[^a-z0-9]+')) w
    where length(w) >= 2 and w not in ('de','da','do','das','dos','em','no','na','nos','nas','com','para','pra','e','a','o','os','as','um','uma','preciso','procuro','busco','quero'));
  if q <> '' and coalesce(array_length(tk,1),0) = 0 then tk := array[q]; end if;
  return query
    with base as (
      select e.id, e.nome, e.telefones, e.email, e.uf, e.cidade, e.grupo, e.segmentos, e.desde, e.selo_docs, e.selo_qualidade, e.pontuacao,
             maptec_sem_acento(concat_ws(' ', e.nome, e.razao, e.grupo, e.segmentos, e.cidade, e.uf, e.cnae, e.cnaes)) txt
      from maptec_empresas e where e.ativo and e.status = 'aprovada'
      union all
      select p.id, p.nome,
             case when p.whatsapp ~ '^\d{10,11}$' then array['('||substr(p.whatsapp,1,2)||') '||substr(p.whatsapp,3)] else '{}'::text[] end,
             null::text, p.uf, p.cidade,
             coalesce(p.profissao,'Profissional')||case when p.docs_verificados then ' · Profissional Qualificado' else '' end,
             array_to_string(p.segmentos, ', '), null::text, p.docs_verificados, p.selo_qualidade,
             (case when p.docs_verificados then 1000 else 400 end)::numeric,
             maptec_sem_acento(concat_ws(' ', p.nome, p.profissao, p.conselho, array_to_string(p.formacao,' '), array_to_string(p.segmentos,' '), array_to_string(p.nrs,' '), p.cidade, p.uf, 'profissional tecnico eletricista'))
      from maptec_profissionais p
      where p.ativo and p.status = 'aprovado')
    select b.id, b.nome, b.telefones, b.email, b.uf, b.cidade, b.grupo, b.segmentos, b.desde, b.selo_docs, b.selo_qualidade
    from base b
    where (q = '' or not exists (select 1 from unnest(tk) w where b.txt not like '%' || w || '%'))
      and (coalesce(p_uf,'') = '' or b.uf = upper(p_uf))
      and (coalesce(p_cidade,'') = '' or b.cidade = p_cidade)
    order by (case when q <> '' and maptec_sem_acento(b.nome) like '%' || q || '%' then 0 else 1 end),
             b.pontuacao desc nulls last, b.nome
    limit 20 offset (case when q='' and coalesce(p_uf,'')='' then 0 else pg*20 end);
end $function$;

-- 2) Cadastro rápido: tipo 'mao_de_obra' com rapido='1' dispensa CPF/CNPJ, CEP e endereço e já publica (status aprovado)
create or replace function public.maptec_cadastrar(p_tipo text, p_dados jsonb)
 returns text language plpgsql security definer set search_path to ''
as $function$
declare
  v_ip text := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1);
  v_zap text := regexp_replace(coalesce(p_dados->>'whatsapp',''), '\D', '', 'g');
  v_uf text := upper(coalesce(p_dados->>'uf',''));
  v_nome text := trim(coalesce(p_dados->>'nome',''));
  v_doc text := regexp_replace(coalesce(p_dados->>'documento',''), '\D', '', 'g');
  v_rapido boolean := (p_tipo = 'mao_de_obra' and coalesce(p_dados->>'rapido','') = '1');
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
  if v_rapido then
    if v_uf = '' or trim(coalesce(p_dados->>'cidade','')) = '' then raise exception 'Informe cidade e estado' using errcode='22023'; end if;
    if coalesce(p_dados->>'email','') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido' using errcode='22023'; end if;
  elsif p_tipo in ('empresa','mao_de_obra','plano') then
    if not (p_tipo = 'mao_de_obra' and v_doc = '') and not public.maptec_doc_valido(v_doc) then raise exception 'CPF ou CNPJ inválido' using errcode='22023'; end if;
    if p_tipo = 'empresa' and length(v_doc) <> 14 then raise exception 'Empresa precisa de CNPJ' using errcode='22023'; end if;
    if regexp_replace(coalesce(p_dados->>'cep',''),'\D','','g') !~ '^\d{8}$' then raise exception 'CEP inválido' using errcode='22023'; end if;
    if coalesce(p_dados->>'email','') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido' using errcode='22023'; end if;
    if coalesce(p_dados->>'numero','') = '' then raise exception 'Informe o número do endereço' using errcode='22023'; end if;
  end if;
  if v_ip <> '' and (select count(*) from public.maptec_cadastros where ip=v_ip and criado_em > now()-interval '1 hour') >= 8 then
    raise exception 'Muitos envios em pouco tempo. Tente mais tarde.' using errcode='P0001'; end if;
  -- cadastro rápido repetido (mesmo WhatsApp): não duplica, só confirma
  if v_rapido and exists (select 1 from public.maptec_profissionais where whatsapp = v_zap and ativo) then return 'ok'; end if;
  if v_doc <> '' and public.maptec_doc_valido(v_doc) then
    v_pes := public.maptec_pessoa_upsert(jsonb_build_object(
      'documento', v_doc, 'nome', v_nome, 'razao', p_dados->>'razao', 'email', p_dados->>'email', 'whatsapp', v_zap,
      'cep', p_dados->>'cep',
      'endereco', jsonb_build_object('logradouro',p_dados->>'logradouro','numero',p_dados->>'numero','complemento',p_dados->>'complemento','bairro',p_dados->>'bairro'),
      'uf', v_uf, 'cidade', p_dados->>'cidade', 'termos', p_dados->>'termos'));
  end if;
  insert into public.maptec_cadastros(tipo,dados,nome,whatsapp,uf,cidade,termos,ip,pessoa_id,documento,status)
    values (p_tipo, p_dados - 'site', v_nome, v_zap, nullif(v_uf,''), nullif(trim(coalesce(p_dados->>'cidade','')),''), p_dados->>'termos', nullif(v_ip,''), v_pes, nullif(v_doc,''),
            case when v_rapido then 'aprovada' else 'pendente' end)
    returning id into v_id;
  if v_rapido then perform public.maptec_materializar_cadastro(v_id); end if;
  return v_id::text;
end $function$;
