-- MapTec v2 (01/11/2026): cadastros genéricos, empresas publicadas e ocultas.
create table if not exists public.maptec_cadastros(
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('empresa','mao_de_obra','plano','anunciar','pedido','reclamacao','contato')),
  dados jsonb not null, nome text, whatsapp text, uf text, cidade text, termos text, ip text,
  status text not null default 'pendente' check (status in ('pendente','aprovada','recusada','vista')),
  criado_em timestamptz not null default now(), decidido_em timestamptz, decidido_por uuid);
alter table public.maptec_cadastros enable row level security;
create policy maptec_cad_admin_ler on public.maptec_cadastros for select to authenticated using ((select public.maptec_eh_admin()));

create table if not exists public.maptec_empresas(
  id uuid primary key default gen_random_uuid(),
  cadastro_id uuid references public.maptec_cadastros(id) on delete set null,
  nome text not null, razao text, cnpj text, telefones text[] not null default '{}', email text,
  uf text not null, cidade text, grupo text, segmentos text, desde text,
  origem text not null default 'Cadastro', ativo boolean not null default true,
  criado_em timestamptz not null default now());
alter table public.maptec_empresas enable row level security;
create policy maptec_emp_ler_anon on public.maptec_empresas for select to anon using (ativo);
create policy maptec_emp_ler_auth on public.maptec_empresas for select to authenticated using (ativo or (select public.maptec_eh_admin()));
create policy maptec_emp_admin_upd on public.maptec_empresas for update to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));

create table if not exists public.maptec_ocultas(chave text primary key, motivo text, criado_em timestamptz not null default now());
alter table public.maptec_ocultas enable row level security;
create policy maptec_oc_ler on public.maptec_ocultas for select to anon, authenticated using (true);
create policy maptec_oc_admin_ins on public.maptec_ocultas for insert to authenticated with check ((select public.maptec_eh_admin()));
create policy maptec_oc_admin_del on public.maptec_ocultas for delete to authenticated using ((select public.maptec_eh_admin()));

create or replace function public.maptec_cadastrar(p_tipo text, p_dados jsonb)
returns text language plpgsql security definer set search_path to '' as $$
declare
  v_ip text := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1);
  v_zap text := regexp_replace(coalesce(p_dados->>'whatsapp',''), '\D', '', 'g');
  v_uf text := upper(coalesce(p_dados->>'uf',''));
  v_nome text := trim(coalesce(p_dados->>'nome',''));
begin
  if coalesce(p_dados->>'site','') <> '' then return 'ok'; end if;
  if p_tipo not in ('empresa','mao_de_obra','plano','anunciar','pedido','reclamacao','contato') then raise exception 'Tipo inválido' using errcode='22023'; end if;
  if length(p_dados::text) > 12000 then raise exception 'Dados grandes demais' using errcode='22023'; end if;
  if length(v_nome) not between 2 and 120 then raise exception 'Informe seu nome' using errcode='22023'; end if;
  if v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap,3); end if;
  if v_zap !~ '^\d{10,11}$' then raise exception 'WhatsApp inválido' using errcode='22023'; end if;
  if v_uf <> '' and v_uf not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO') then raise exception 'Estado inválido' using errcode='22023'; end if;
  if coalesce(p_dados->>'termos','') = '' then raise exception 'Aceite os termos de uso' using errcode='22023'; end if;
  if v_ip <> '' and (select count(*) from public.maptec_cadastros where ip=v_ip and criado_em > now()-interval '1 hour') >= 8 then
    raise exception 'Muitos envios em pouco tempo. Tente mais tarde.' using errcode='P0001'; end if;
  insert into public.maptec_cadastros(tipo,dados,nome,whatsapp,uf,cidade,termos,ip)
    values (p_tipo, p_dados - 'site', v_nome, v_zap, nullif(v_uf,''), nullif(trim(coalesce(p_dados->>'cidade','')),''), p_dados->>'termos', nullif(v_ip,''));
  return 'ok';
end $$;
revoke all on function public.maptec_cadastrar(text,jsonb) from public;
grant execute on function public.maptec_cadastrar(text,jsonb) to anon, authenticated;

create or replace function public.maptec_decidir_cadastro(p_id uuid, p_acao text)
returns text language plpgsql security definer set search_path to '' as $$
declare c public.maptec_cadastros;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  select * into c from public.maptec_cadastros where id=p_id for update;
  if not found then raise exception 'Cadastro não encontrado'; end if;
  if p_acao = 'recusar' then
    update public.maptec_cadastros set status='recusada', decidido_em=now(), decidido_por=auth.uid() where id=p_id; return 'recusada';
  elsif p_acao = 'vista' then
    update public.maptec_cadastros set status='vista', decidido_em=now(), decidido_por=auth.uid() where id=p_id; return 'vista';
  elsif p_acao = 'publicar' then
    if c.tipo <> 'empresa' then raise exception 'Só cadastro de empresa pode ser publicado'; end if;
    if c.uf is null then raise exception 'Cadastro sem estado'; end if;
    delete from public.maptec_empresas where cadastro_id = c.id;
    insert into public.maptec_empresas(cadastro_id,nome,razao,cnpj,telefones,email,uf,cidade,grupo,segmentos,desde,origem)
      values (c.id, coalesce(nullif(c.dados->>'empresa',''), c.nome), c.dados->>'razao', c.dados->>'cnpj',
              array['('||substr(c.whatsapp,1,2)||') '||substr(c.whatsapp,3)], nullif(c.dados->>'email',''),
              c.uf, c.cidade, coalesce(nullif(c.dados->>'segmento_principal',''),'Cadastro na rede'), c.dados->>'segmentos', null, 'Cadastro');
    update public.maptec_cadastros set status='aprovada', decidido_em=now(), decidido_por=auth.uid() where id=p_id; return 'publicada';
  end if;
  raise exception 'Ação inválida';
end $$;
revoke all on function public.maptec_decidir_cadastro(uuid,text) from public;
grant execute on function public.maptec_decidir_cadastro(uuid,text) to authenticated;
