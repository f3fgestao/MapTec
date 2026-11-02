-- MapTec v3 (02/11/2026): BASE de empresas, cadastro único, etiquetas, auditoria, 2FA do root,
-- reclamações (desligadas), Deu match (fase 2), anúncios, configuração e armazenamento privado.
-- Regra: nunca tocar em tabela fora do prefixo maptec_. Funções novas: revogar de anon/authenticated
-- e liberar só o que precisa (o Supabase dá EXECUTE a todos por padrão).

-- ===== Root com 2 fatores =====
-- Todo acesso de gestão exige sessão aal2 (login + app autenticador).
create or replace function public.maptec_eh_admin() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.maptec_admins where user_id = auth.uid())
     and coalesce(auth.jwt()->>'aal','') = 'aal2'
$$;
-- Só para a tela de login saber se a conta é root (antes do 2º fator).
create or replace function public.maptec_sou_root() returns boolean
language sql stable security definer set search_path to '' as $$
  select exists (select 1 from public.maptec_admins where user_id = auth.uid())
$$;
revoke all on function public.maptec_eh_admin() from public, anon;
revoke all on function public.maptec_sou_root() from public, anon;
grant execute on function public.maptec_eh_admin() to authenticated, service_role;
grant execute on function public.maptec_sou_root() to authenticated;
revoke execute on function public.maptec_decidir_cadastro(uuid,text) from anon;
revoke execute on function public.maptec_decidir(uuid,text) from anon;

-- ===== Auditoria =====
create table if not exists public.maptec_auditoria(
  id bigint generated always as identity primary key,
  quem uuid, acao text not null, tabela text, registro text, detalhes jsonb,
  em timestamptz not null default now());
alter table public.maptec_auditoria enable row level security;
create policy maptec_aud_ler on public.maptec_auditoria for select to authenticated using ((select public.maptec_eh_admin()));

create or replace function public.maptec_audita(p_acao text, p_tabela text, p_registro text, p_detalhes jsonb default null)
returns void language sql security definer set search_path to '' as $$
  insert into public.maptec_auditoria(quem, acao, tabela, registro, detalhes) values (auth.uid(), p_acao, p_tabela, p_registro, p_detalhes)
$$;
revoke all on function public.maptec_audita(text,text,text,jsonb) from public, anon, authenticated;

-- Gatilho genérico: registra INSERT/UPDATE/DELETE feitos pelo root nas tabelas de gestão.
create or replace function public.maptec_audita_trg() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  insert into public.maptec_auditoria(quem, acao, tabela, registro, detalhes)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce((case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id', ''),
          case when tg_op='UPDATE' then jsonb_build_object('antes', to_jsonb(old), 'depois', to_jsonb(new))
               when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return null;
end $$;
revoke all on function public.maptec_audita_trg() from public, anon, authenticated;

-- ===== Configuração (chaves de função) =====
create table if not exists public.maptec_config(
  chave text primary key, valor jsonb not null, publico boolean not null default false,
  atualizado_em timestamptz not null default now());
alter table public.maptec_config enable row level security;
create policy maptec_cfg_ler_pub on public.maptec_config for select to anon, authenticated using (publico or (select public.maptec_eh_admin()));
create policy maptec_cfg_admin on public.maptec_config for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
insert into public.maptec_config(chave, valor, publico) values
  ('FEATURE_PAGAMENTOS', 'false', true),
  ('FEATURE_RECLAMACOES', 'false', true),
  ('FEATURE_MATCH', 'false', true),
  ('FEATURE_NFSE', 'false', false),
  ('termos_versao', '"v2026-11-01"', true),
  ('responsavel_legal', '{"razao_social":"","cnpj":""}', true),
  ('gateway', '"simulado"', false)
on conflict (chave) do nothing;

-- ===== Validação de CPF/CNPJ =====
create or replace function public.maptec_doc_valido(p text) returns boolean
language plpgsql immutable set search_path to '' as $$
declare d text := regexp_replace(coalesce(p,''), '\D', '', 'g'); s int; r int; i int; w int[];
begin
  if length(d) = 11 then
    if d ~ '^(\d)\1{10}$' then return false; end if;
    for k in 0..1 loop
      s := 0;
      for i in 1..9+k loop s := s + substr(d,i,1)::int * (11+k-i); end loop;
      r := (s*10) % 11; if r = 10 then r := 0; end if;
      if r <> substr(d,10+k,1)::int then return false; end if;
    end loop;
    return true;
  elsif length(d) = 14 then
    if d ~ '^(\d)\1{13}$' then return false; end if;
    for k in 0..1 loop
      w := case k when 0 then array[5,4,3,2,9,8,7,6,5,4,3,2] else array[6,5,4,3,2,9,8,7,6,5,4,3,2] end;
      s := 0;
      for i in 1..12+k loop s := s + substr(d,i,1)::int * w[i]; end loop;
      r := s % 11; r := case when r < 2 then 0 else 11 - r end;
      if r <> substr(d,13+k,1)::int then return false; end if;
    end loop;
    return true;
  end if;
  return false;
end $$;

-- ===== Cadastro único (pessoas físicas e jurídicas) =====
-- Reaproveitável por outros apps internos. CPF e endereço nunca vão para tela pública.
create table if not exists public.maptec_pessoas(
  id uuid primary key default gen_random_uuid(),
  documento text unique,                       -- só dígitos (CPF 11 ou CNPJ 14)
  tipo_doc text check (tipo_doc in ('cpf','cnpj')),
  nome text not null, razao text, email text, whatsapp text,
  cep text, endereco jsonb, uf text, cidade text,
  perfil text not null default 'leitor' check (perfil in ('leitor','licenciado','membro')),
  fundador boolean not null default false,
  user_id uuid unique,                          -- login futuro (Supabase Auth)
  token uuid not null unique default gen_random_uuid(),  -- link privado "Minha assinatura"
  indicado_por uuid references public.maptec_pessoas(id),
  codigo_indicacao text unique default upper(substr(md5(gen_random_uuid()::text),1,6)),
  termos text, termos_em timestamptz,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
alter table public.maptec_pessoas enable row level security;
create policy maptec_pes_admin on public.maptec_pessoas for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_pes_propria on public.maptec_pessoas for select to authenticated using (user_id = (select auth.uid()));

alter table public.maptec_cadastros add column if not exists pessoa_id uuid references public.maptec_pessoas(id) on delete set null;
alter table public.maptec_cadastros add column if not exists documento text;
alter table public.maptec_cadastros drop constraint if exists maptec_cadastros_tipo_check;
alter table public.maptec_cadastros add constraint maptec_cadastros_tipo_check
  check (tipo in ('empresa','mao_de_obra','plano','anunciar','pedido','reclamacao','contato','lgpd'));
create policy maptec_cad_admin_upd on public.maptec_cadastros for update to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));

-- ===== Empresas: BASE + cadastros (seção 10) =====
alter table public.maptec_empresas
  add column if not exists ano_inicio int,
  add column if not exists porte text,
  add column if not exists capital numeric,
  add column if not exists cnae text,
  add column if not exists cnaes text,
  add column if not exists pontuacao numeric,
  add column if not exists lista text not null default 'base',
  add column if not exists status text not null default 'pre_selecionada',
  add column if not exists selo_docs boolean not null default false,
  add column if not exists selo_qualidade boolean not null default false,
  add column if not exists pessoa_id uuid references public.maptec_pessoas(id) on delete set null,
  add column if not exists atualizado_em timestamptz not null default now();
alter table public.maptec_empresas add constraint maptec_empresas_lista_check check (lista in ('principal','reserva','base'));
alter table public.maptec_empresas add constraint maptec_empresas_status_check check (status in ('pre_selecionada','aprovada','recusada'));
alter table public.maptec_empresas alter column origem set default 'BASE';
update public.maptec_empresas set status = 'aprovada', lista = 'principal' where origem = 'Cadastro';
create unique index if not exists maptec_empresas_cnpj_key on public.maptec_empresas (cnpj) where cnpj is not null;
create index if not exists maptec_empresas_uf_status on public.maptec_empresas (uf, status, lista, pontuacao desc);

drop policy if exists maptec_emp_ler_anon on public.maptec_empresas;
drop policy if exists maptec_emp_ler_auth on public.maptec_empresas;
create policy maptec_emp_ler_anon on public.maptec_empresas for select to anon using (ativo and status = 'aprovada');
create policy maptec_emp_ler_auth on public.maptec_empresas for select to authenticated using ((ativo and status = 'aprovada') or (select public.maptec_eh_admin()));
create policy maptec_emp_admin_ins on public.maptec_empresas for insert to authenticated with check ((select public.maptec_eh_admin()));
create trigger maptec_emp_audita after insert or update or delete on public.maptec_empresas
  for each row when (auth.uid() is not null) execute function public.maptec_audita_trg();

-- Lote por estado: aprovar / recusar / ocultar / reexibir. Ao recusar, sobe a próxima da reserva da UF.
create or replace function public.maptec_decidir_empresas(p_ids uuid[], p_acao text)
returns int language plpgsql security definer set search_path to '' as $$
declare e record; n int := 0; prox uuid;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  if p_acao not in ('aprovar','recusar','ocultar','exibir') then raise exception 'Ação inválida'; end if;
  for e in select id, uf, lista, status from public.maptec_empresas where id = any(p_ids) for update loop
    if p_acao = 'aprovar' then
      update public.maptec_empresas set status='aprovada', ativo=true, lista=case when lista='base' then 'principal' else lista end, atualizado_em=now() where id=e.id;
    elsif p_acao = 'recusar' then
      update public.maptec_empresas set status='recusada', atualizado_em=now() where id=e.id;
      if e.status <> 'recusada' and e.lista = 'principal' then
        select id into prox from public.maptec_empresas where uf=e.uf and lista='reserva' and status='pre_selecionada'
          order by pontuacao desc nulls last limit 1 for update skip locked;
        if prox is not null then
          update public.maptec_empresas set lista='principal', atualizado_em=now() where id=prox;
        end if;
      end if;
    elsif p_acao = 'ocultar' then
      update public.maptec_empresas set ativo=false, atualizado_em=now() where id=e.id;
    else
      update public.maptec_empresas set ativo=true, atualizado_em=now() where id=e.id;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.maptec_decidir_empresas(uuid[],text) from public, anon;
grant execute on function public.maptec_decidir_empresas(uuid[],text) to authenticated;

-- Importação da BASE pelo root (lotes JSON vindos do admin). Não sobrescreve status já decidido.
create or replace function public.maptec_importar_base(p_linhas jsonb)
returns int language plpgsql security definer set search_path to '' as $$
declare n int;
begin
  if not (public.maptec_eh_admin() or auth.role() = 'service_role' or current_user = 'postgres') then
    raise exception 'Sem permissão' using errcode='42501'; end if;
  insert into public.maptec_empresas(nome, razao, cnpj, telefones, email, uf, cidade, grupo, desde, ano_inicio, porte, capital, cnae, cnaes, pontuacao, lista, status, origem)
  select coalesce(nullif(x->>'fantasia',''), x->>'razao'), x->>'razao', x->>'cnpj',
         coalesce(array(select jsonb_array_elements_text(x->'telefones')), '{}'), nullif(x->>'email',''),
         upper(x->>'uf'), x->>'cidade', x->>'grupo', x->>'ano', nullif(x->>'ano','')::int, x->>'porte',
         nullif(x->>'capital','')::numeric, x->>'cnae', x->>'cnaes', nullif(x->>'pontuacao','')::numeric,
         coalesce(nullif(x->>'lista',''),'base'), coalesce(nullif(x->>'status',''),'pre_selecionada'), 'BASE'
  from jsonb_array_elements(p_linhas) x
  on conflict (cnpj) where cnpj is not null do update set
    razao = excluded.razao, telefones = excluded.telefones, email = coalesce(excluded.email, public.maptec_empresas.email),
    cidade = excluded.cidade, grupo = excluded.grupo, ano_inicio = excluded.ano_inicio, porte = excluded.porte,
    capital = excluded.capital, cnae = excluded.cnae, cnaes = excluded.cnaes, pontuacao = excluded.pontuacao,
    atualizado_em = now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.maptec_importar_base(jsonb) from public, anon;
grant execute on function public.maptec_importar_base(jsonb) to authenticated;

-- Publicar cadastro de empresa: liga pelo CNPJ ao registro da BASE (cadastro único).
create or replace function public.maptec_decidir_cadastro(p_id uuid, p_acao text)
returns text language plpgsql security definer set search_path to '' as $$
declare c public.maptec_cadastros; v_cnpj text; v_emp uuid;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  select * into c from public.maptec_cadastros where id=p_id for update;
  if not found then raise exception 'Cadastro não encontrado'; end if;
  if p_acao in ('recusar','vista','aprovar') then
    update public.maptec_cadastros set status=case p_acao when 'recusar' then 'recusada' when 'vista' then 'vista' else 'aprovada' end,
      decidido_em=now(), decidido_por=auth.uid() where id=p_id;
    perform public.maptec_audita('cadastro_'||p_acao, 'maptec_cadastros', p_id::text, jsonb_build_object('tipo', c.tipo));
    return p_acao;
  elsif p_acao = 'publicar' then
    if c.tipo <> 'empresa' then raise exception 'Só cadastro de empresa pode ser publicado'; end if;
    if c.uf is null then raise exception 'Cadastro sem estado'; end if;
    v_cnpj := nullif(regexp_replace(coalesce(c.dados->>'documento', c.dados->>'cnpj',''), '\D', '', 'g'), '');
    if v_cnpj is not null and length(v_cnpj) = 14 then
      v_cnpj := substr(v_cnpj,1,2)||'.'||substr(v_cnpj,3,3)||'.'||substr(v_cnpj,6,3)||'/'||substr(v_cnpj,9,4)||'-'||substr(v_cnpj,13,2);
    else v_cnpj := null; end if;
    select id into v_emp from public.maptec_empresas where cadastro_id = c.id or (v_cnpj is not null and cnpj = v_cnpj) limit 1;
    if v_emp is null then
      insert into public.maptec_empresas(cadastro_id,nome,razao,cnpj,telefones,email,uf,cidade,grupo,segmentos,origem,lista,status,pessoa_id)
        values (c.id, coalesce(nullif(c.dados->>'empresa',''), c.nome), c.dados->>'razao', v_cnpj,
                array['('||substr(c.whatsapp,1,2)||') '||substr(c.whatsapp,3)], nullif(c.dados->>'email',''),
                c.uf, c.cidade, coalesce(nullif(c.dados->>'segmento_principal',''),'Cadastro na rede'), c.dados->>'segmentos',
                'Cadastro', 'principal', 'aprovada', c.pessoa_id)
        returning id into v_emp;
    else
      update public.maptec_empresas set cadastro_id = c.id, pessoa_id = coalesce(c.pessoa_id, pessoa_id),
        nome = coalesce(nullif(c.dados->>'empresa',''), nome),
        telefones = array['('||substr(c.whatsapp,1,2)||') '||substr(c.whatsapp,3)] || telefones,
        email = coalesce(nullif(c.dados->>'email',''), email), uf = c.uf, cidade = coalesce(c.cidade, cidade),
        grupo = coalesce(nullif(c.dados->>'segmento_principal',''), grupo), segmentos = coalesce(c.dados->>'segmentos', segmentos),
        status = 'aprovada', ativo = true, atualizado_em = now()
      where id = v_emp;
    end if;
    update public.maptec_cadastros set status='aprovada', decidido_em=now(), decidido_por=auth.uid() where id=p_id;
    perform public.maptec_audita('cadastro_publicar', 'maptec_cadastros', p_id::text, jsonb_build_object('empresa', v_emp));
    return 'publicada';
  end if;
  raise exception 'Ação inválida';
end $$;
revoke all on function public.maptec_decidir_cadastro(uuid,text) from public, anon;
grant execute on function public.maptec_decidir_cadastro(uuid,text) to authenticated;

-- Cadastro público: valida CPF/CNPJ quando informado e liga ao cadastro único.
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
    insert into public.maptec_pessoas(documento, tipo_doc, nome, razao, email, whatsapp, cep, endereco, uf, cidade, termos, termos_em)
    values (v_doc, case when length(v_doc)=11 then 'cpf' else 'cnpj' end, v_nome, nullif(p_dados->>'razao',''),
            nullif(lower(p_dados->>'email'),''), v_zap, regexp_replace(coalesce(p_dados->>'cep',''),'\D','','g'),
            jsonb_build_object('logradouro',p_dados->>'logradouro','numero',p_dados->>'numero','complemento',p_dados->>'complemento','bairro',p_dados->>'bairro'),
            nullif(v_uf,''), nullif(trim(coalesce(p_dados->>'cidade','')),''), p_dados->>'termos', now())
    on conflict (documento) do update set nome=excluded.nome, razao=coalesce(excluded.razao, public.maptec_pessoas.razao),
      email=coalesce(excluded.email, public.maptec_pessoas.email), whatsapp=excluded.whatsapp, cep=excluded.cep,
      endereco=excluded.endereco, uf=coalesce(excluded.uf, public.maptec_pessoas.uf), cidade=coalesce(excluded.cidade, public.maptec_pessoas.cidade),
      termos=excluded.termos, termos_em=now(), atualizado_em=now()
    returning id into v_pes;
  end if;
  insert into public.maptec_cadastros(tipo,dados,nome,whatsapp,uf,cidade,termos,ip,pessoa_id,documento)
    values (p_tipo, p_dados - 'site', v_nome, v_zap, nullif(v_uf,''), nullif(trim(coalesce(p_dados->>'cidade','')),''), p_dados->>'termos', nullif(v_ip,''), v_pes, nullif(v_doc,''))
    returning id into v_id;
  return v_id::text;
end $$;
revoke all on function public.maptec_cadastrar(text,jsonb) from public;
grant execute on function public.maptec_cadastrar(text,jsonb) to anon, authenticated;

-- ===== Fabricantes: mais categorias e estado da sede =====
alter table public.maptec_fabricantes add column if not exists uf_sede text;
alter table public.maptec_fabricantes drop constraint if exists maptec_fabricantes_segmento_check;
alter table public.maptec_fabricantes add constraint maptec_fabricantes_segmento_check
  check (segmento in ('inversores','modulos','reles','transformadores','equipamentos','epi','ferramentas'));
alter table public.maptec_sugestoes drop constraint if exists maptec_sugestoes_segmento_check;
alter table public.maptec_sugestoes add constraint maptec_sugestoes_segmento_check
  check (segmento in ('inversores','modulos','reles','transformadores','equipamentos','epi','ferramentas'));
create or replace function public.maptec_fab_antes() returns trigger
language plpgsql set search_path to '' as $$
begin
  new.ufs := public.maptec_ufs(new.telefones);
  if cardinality(new.ufs) = 0 and new.uf_sede is not null then new.ufs := array[upper(new.uf_sede)]; end if;
  new.atualizado_em := now();
  return new;
end $$;
create trigger maptec_fab_audita after insert or update or delete on public.maptec_fabricantes
  for each row when (auth.uid() is not null) execute function public.maptec_audita_trg();

-- ===== Etiquetas / segmentos (seção 13), editáveis pelo root =====
create table if not exists public.maptec_etiquetas(
  id serial primary key, grupo text not null, nome text not null, ordem int not null default 0,
  fora_match boolean not null default false, ativo boolean not null default true, unique (grupo, nome));
alter table public.maptec_etiquetas enable row level security;
create policy maptec_etq_ler on public.maptec_etiquetas for select to anon, authenticated using (ativo or (select public.maptec_eh_admin()));
create policy maptec_etq_admin on public.maptec_etiquetas for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
insert into public.maptec_etiquetas(grupo, nome, ordem, fora_match)
select g, n, row_number() over (), n = 'Projeto e arquitetura' from (values
 ('Energia solar e GD','Geração distribuída (GD1/GD2/GD3)'),('Energia solar e GD','Usinas solares'),('Energia solar e GD','Módulos solares'),('Energia solar e GD','Inversores'),('Energia solar e GD','Estruturas'),('Energia solar e GD','Homologação na distribuidora'),('Energia solar e GD','O&M de usinas'),('Energia solar e GD','Limpeza de módulos'),
 ('Redes e infraestrutura','Redes de média tensão'),('Redes e infraestrutura','Redes de baixa tensão'),('Redes e infraestrutura','Subestações'),('Redes e infraestrutura','Infraestrutura elétrica'),('Redes e infraestrutura','Iluminação pública'),('Redes e infraestrutura','Linhas de distribuição'),('Redes e infraestrutura','Postes e estruturas'),
 ('Equipamentos e materiais','Transformadores'),('Equipamentos e materiais','Relés e proteção'),('Equipamentos e materiais','Cabos e materiais elétricos'),('Equipamentos e materiais','Painéis e QGBT'),('Equipamentos e materiais','Geradores e QTA'),('Equipamentos e materiais','Instrumentos de medição'),('Equipamentos e materiais','EPI'),
 ('Armazenamento e mobilidade','Baterias (BESS)'),('Armazenamento e mobilidade','Eletroposto / carregadores veiculares'),('Armazenamento e mobilidade','Nobreaks'),
 ('Energia e gestão','Mercado Livre de energia (ACL)'),('Energia e gestão','Eficiência energética'),('Energia e gestão','Auditoria energética'),('Energia e gestão','Gestão de faturas'),('Energia e gestão','Consultoria energética'),
 ('Engenharia e serviços','Projetos elétricos'),('Engenharia e serviços','Laudos e ART'),('Engenharia e serviços','SPDA e aterramento'),('Engenharia e serviços','Ensaios e estudos de proteção'),('Engenharia e serviços','Comissionamento'),('Engenharia e serviços','Termografia'),('Engenharia e serviços','Manutenção preventiva e corretiva'),('Engenharia e serviços','Instalações elétricas'),
 ('Capacitação','Cursos e treinamentos'),('Capacitação','NR-10'),('Capacitação','NR-35'),('Capacitação','Treinamento em proteção'),
 ('Outros','Locação de equipamentos'),('Outros','Mão de obra'),('Outros','Projeto e arquitetura')) v(g,n)
on conflict do nothing;

-- ===== Reclamações (seção 14) — prontas, publicação desligada por FEATURE_RECLAMACOES =====
create table if not exists public.maptec_reclamacoes(
  id uuid primary key default gen_random_uuid(),
  protocolo text unique not null default upper(substr(md5(gen_random_uuid()::text),1,8)),
  empresa_nome text not null, empresa_cnpj text not null, empresa_id uuid references public.maptec_empresas(id) on delete set null,
  uf text, cidade text, tipo_servico text, relato text not null, prejuizo numeric,
  reclamante_nome text not null, reclamante_whatsapp text not null, reclamante_email text,
  status text not null default 'recebida' check (status in ('recebida','em_moderacao','ajuste_pedido','recusada','empresa_notificada','respondida','resolvida','nao_resolvida','publicada')),
  motivo text, nota int check (nota between 1 and 5), voltaria boolean,
  termos text, ip text, criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
create table if not exists public.maptec_reclamacao_eventos(
  id bigint generated always as identity primary key, reclamacao_id uuid not null references public.maptec_reclamacoes(id) on delete cascade,
  de text, para text not null, motivo text, quem uuid, em timestamptz not null default now());
create table if not exists public.maptec_respostas(
  id uuid primary key default gen_random_uuid(), reclamacao_id uuid not null references public.maptec_reclamacoes(id) on delete cascade,
  autor text not null check (autor in ('empresa','reclamante','maptec')), texto text not null, criado_em timestamptz not null default now());
create table if not exists public.maptec_provas(
  id uuid primary key default gen_random_uuid(), reclamacao_id uuid not null references public.maptec_reclamacoes(id) on delete cascade,
  caminho text not null, tipo text, criado_em timestamptz not null default now());
alter table public.maptec_reclamacoes enable row level security;
alter table public.maptec_reclamacao_eventos enable row level security;
alter table public.maptec_respostas enable row level security;
alter table public.maptec_provas enable row level security;
create policy maptec_rec_admin on public.maptec_reclamacoes for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_rec_pub on public.maptec_reclamacoes for select to anon, authenticated
  using (status = 'publicada' and (select (valor)::text = 'true' from public.maptec_config where chave='FEATURE_RECLAMACOES'));
create policy maptec_recev_admin on public.maptec_reclamacao_eventos for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_resp_admin on public.maptec_respostas for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_resp_pub on public.maptec_respostas for select to anon, authenticated
  using (exists (select 1 from public.maptec_reclamacoes r where r.id = reclamacao_id and r.status='publicada')
         and (select (valor)::text = 'true' from public.maptec_config where chave='FEATURE_RECLAMACOES'));
create policy maptec_prova_admin on public.maptec_provas for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));

-- Registrar reclamação (público). Só contra CNPJ; bloqueia ofensas e dados pessoais no relato.
create or replace function public.maptec_reclamar(p_dados jsonb, p_provas text[])
returns text language plpgsql security definer set search_path to '' as $$
declare
  v_ip text := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1);
  v_cnpj text := regexp_replace(coalesce(p_dados->>'cnpj',''), '\D', '', 'g');
  v_zap text := regexp_replace(coalesce(p_dados->>'whatsapp',''), '\D', '', 'g');
  v_rel text := trim(coalesce(p_dados->>'relato',''));
  v_id uuid; v_prot text; v_emp uuid; p text;
begin
  if coalesce(p_dados->>'site','') <> '' then return 'ok'; end if;
  if length(v_cnpj) <> 14 or not public.maptec_doc_valido(v_cnpj) then raise exception 'Informe um CNPJ válido: a reclamação é só contra empresa' using errcode='22023'; end if;
  if length(v_rel) not between 30 and 4000 then raise exception 'Conte o que aconteceu (mínimo de 30 caracteres)' using errcode='22023'; end if;
  if v_rel ~* '\m(idiota|imbecil|ladr[ãa]o|vagabund|safad|canalha|corno|porra|caralho|merda|fdp|filho da puta|bandido)' then
    raise exception 'Retire ofensas do relato: descreva só os fatos' using errcode='22023'; end if;
  if v_rel ~ '\d{3}\.?\d{3}\.?\d{3}-?\d{2}' or v_rel ~* '[^@\s]+@[^@\s]+\.[a-z]{2,}' or v_rel ~ '\(?\d{2}\)?\s?9?\d{4}-?\d{4}' then
    raise exception 'Retire CPF, telefone e e-mail do relato (eles não podem ficar públicos)' using errcode='22023'; end if;
  if coalesce(array_length(p_provas,1),0) = 0 then raise exception 'Anexe ao menos uma prova (contrato, nota fiscal ou proposta)' using errcode='22023'; end if;
  if v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap,3); end if;
  if v_zap !~ '^\d{10,11}$' then raise exception 'WhatsApp inválido' using errcode='22023'; end if;
  if length(trim(coalesce(p_dados->>'nome',''))) < 2 then raise exception 'Informe seu nome' using errcode='22023'; end if;
  if coalesce(p_dados->>'termos','') = '' then raise exception 'Aceite os termos de uso' using errcode='22023'; end if;
  if v_ip <> '' and (select count(*) from public.maptec_reclamacoes where ip=v_ip and criado_em > now()-interval '1 day') >= 3 then
    raise exception 'Muitas reclamações em pouco tempo. Tente amanhã.' using errcode='P0001'; end if;
  select id into v_emp from public.maptec_empresas where regexp_replace(cnpj,'\D','','g') = v_cnpj limit 1;
  insert into public.maptec_reclamacoes(empresa_nome, empresa_cnpj, empresa_id, uf, cidade, tipo_servico, relato, prejuizo,
    reclamante_nome, reclamante_whatsapp, reclamante_email, termos, ip)
  values (trim(p_dados->>'empresa'), v_cnpj, v_emp, nullif(upper(p_dados->>'uf'),''), nullif(p_dados->>'cidade',''), p_dados->>'tipo_servico', v_rel,
    nullif(p_dados->>'prejuizo','')::numeric, trim(p_dados->>'nome'), v_zap, nullif(p_dados->>'email',''), p_dados->>'termos', nullif(v_ip,''))
  returning id, protocolo into v_id, v_prot;
  foreach p in array p_provas loop
    if p !~ '^reclamacoes/[0-9a-f-]{36}/[A-Za-z0-9._-]{1,120}$' then raise exception 'Arquivo de prova inválido' using errcode='22023'; end if;
    insert into public.maptec_provas(reclamacao_id, caminho) values (v_id, p);
  end loop;
  insert into public.maptec_reclamacao_eventos(reclamacao_id, de, para) values (v_id, null, 'recebida');
  return v_prot;
end $$;
revoke all on function public.maptec_reclamar(jsonb,text[]) from public;
grant execute on function public.maptec_reclamar(jsonb,text[]) to anon, authenticated;

create or replace function public.maptec_mover_reclamacao(p_id uuid, p_status text, p_motivo text default null)
returns text language plpgsql security definer set search_path to '' as $$
declare r public.maptec_reclamacoes;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  select * into r from public.maptec_reclamacoes where id=p_id for update;
  if not found then raise exception 'Reclamação não encontrada'; end if;
  if p_status in ('recusada','ajuste_pedido') and coalesce(trim(p_motivo),'') = '' then raise exception 'Informe o motivo'; end if;
  update public.maptec_reclamacoes set status=p_status, motivo=coalesce(p_motivo, motivo), atualizado_em=now() where id=p_id;
  insert into public.maptec_reclamacao_eventos(reclamacao_id, de, para, motivo, quem) values (p_id, r.status, p_status, p_motivo, auth.uid());
  perform public.maptec_audita('reclamacao_status', 'maptec_reclamacoes', p_id::text, jsonb_build_object('de', r.status, 'para', p_status, 'motivo', p_motivo));
  return p_status;
end $$;
revoke all on function public.maptec_mover_reclamacao(uuid,text,text) from public, anon;
grant execute on function public.maptec_mover_reclamacao(uuid,text,text) to authenticated;

-- ===== Deu match (fase 2: tabelas prontas, sem tela pública) =====
create table if not exists public.maptec_profissionais(
  id uuid primary key default gen_random_uuid(), pessoa_id uuid references public.maptec_pessoas(id) on delete cascade,
  cadastro_id uuid references public.maptec_cadastros(id) on delete set null,
  conselho text, registro text, codigo_certidao text, link_validacao text,
  formacao text[] not null default '{}', nrs text[] not null default '{}', experiencia_anos int,
  segmento_principal text, segmentos text[] not null default '{}',
  uf text, cidade text, raio_km int, ufs_extra text[] not null default '{}',
  hora_homem numeric, cobra_km boolean not null default false, valor_km numeric,
  disponibilidade text not null default 'ocupado' check (disponibilidade in ('agora','manha','tarde','ocupado')),
  disponivel_ate timestamptz, agenda jsonb,
  docs_verificados boolean not null default false, selo_qualidade boolean not null default false,
  media numeric, avaliacoes int not null default 0, ativo boolean not null default true,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
create table if not exists public.maptec_pedidos(
  id uuid primary key default gen_random_uuid(), cadastro_id uuid references public.maptec_cadastros(id) on delete set null,
  descricao text not null, uf text, cidade text, formacao text[] not null default '{}', nrs text[] not null default '{}',
  experiencia_min int, raio_km int, preco_max numeric, urgencia text,
  status text not null default 'aberto' check (status in ('aberto','em_match','atendido','cancelado')),
  criado_em timestamptz not null default now());
create table if not exists public.maptec_matches(
  id uuid primary key default gen_random_uuid(), pedido_id uuid not null references public.maptec_pedidos(id) on delete cascade,
  profissional_id uuid not null references public.maptec_profissionais(id) on delete cascade,
  status text not null default 'sugerido' check (status in ('sugerido','aceito','recusado','concluido')),
  criado_em timestamptz not null default now(), unique (pedido_id, profissional_id));
create table if not exists public.maptec_avaliacoes(
  id uuid primary key default gen_random_uuid(), match_id uuid references public.maptec_matches(id) on delete set null,
  profissional_id uuid references public.maptec_profissionais(id) on delete cascade,
  empresa_id uuid references public.maptec_empresas(id) on delete cascade,
  estrelas int not null check (estrelas between 1 and 5), comentario text, criado_em timestamptz not null default now());
alter table public.maptec_profissionais enable row level security;
alter table public.maptec_pedidos enable row level security;
alter table public.maptec_matches enable row level security;
alter table public.maptec_avaliacoes enable row level security;
create policy maptec_prof_admin on public.maptec_profissionais for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_ped_admin on public.maptec_pedidos for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_mat_admin on public.maptec_matches for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_ava_admin on public.maptec_avaliacoes for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));

-- ===== Anúncios =====
create table if not exists public.maptec_anuncios(
  id uuid primary key default gen_random_uuid(), anunciante text not null, pessoa_id uuid references public.maptec_pessoas(id) on delete set null,
  categoria text, uf text, imagem_url text, link text, texto text,
  inicio date not null default current_date, fim date, ativo boolean not null default true,
  visualizacoes int not null default 0, cliques int not null default 0, criado_em timestamptz not null default now());
alter table public.maptec_anuncios enable row level security;
create policy maptec_anu_pub on public.maptec_anuncios for select to anon, authenticated
  using (ativo and inicio <= current_date and (fim is null or fim >= current_date));
create policy maptec_anu_admin on public.maptec_anuncios for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create or replace function public.maptec_anuncio_evento(p_id uuid, p_tipo text)
returns void language sql security definer set search_path to '' as $$
  update public.maptec_anuncios set visualizacoes = visualizacoes + (p_tipo='view')::int, cliques = cliques + (p_tipo='clique')::int
  where id = p_id and ativo
$$;
revoke all on function public.maptec_anuncio_evento(uuid,text) from public;
grant execute on function public.maptec_anuncio_evento(uuid,text) to anon, authenticated;

-- ===== Armazenamento privado: provas de reclamação e documentos de mão de obra =====
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types) values
  ('maptec-privado', 'maptec-privado', false, 8388608, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
-- Público só envia (não lê, não lista, não troca); root lê tudo.
create policy maptec_priv_envia on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'maptec-privado' and (storage.foldername(name))[1] in ('reclamacoes','documentos'));
create policy maptec_priv_root on storage.objects for select to authenticated
  using (bucket_id = 'maptec-privado' and (select public.maptec_eh_admin()));
