-- MapTec (12/11/2026): papéis de admin (root e diretora), permissões por área e auditoria com nome de quem fez.
-- Regra de ouro: nada de DROP. Policies são trocadas com ALTER POLICY e as funções com CREATE OR REPLACE.
--   root      → tudo, sempre.
--   diretora  → só as áreas marcadas em maptec_admins.permissoes. "configuracoes" e "equipe" NUNCA são liberáveis.
-- Tudo exige sessão aal2 (login + app autenticador).
-- Áreas: geral, fabricantes, etiquetas, filas, convites, reclamacoes, empresas_base, atendimento, contatos,
--        anuncios, financeiro, lgpd, auditoria, configuracoes, equipe.

-- ===== 1) Colunas novas em maptec_admins =====
alter table public.maptec_admins
  add column if not exists nome text,
  add column if not exists cargo text,
  add column if not exists papel text not null default 'root',
  add column if not exists permissoes text[] not null default '{}',
  add column if not exists ativo boolean not null default true,
  add column if not exists atualizado_em timestamptz not null default now();
alter table public.maptec_admins add constraint maptec_admins_papel_check check (papel in ('root','diretora'));
alter table public.maptec_admins add constraint maptec_admins_permissoes_check
  check (permissoes <@ array['geral','fabricantes','etiquetas','filas','convites','reclamacoes','empresas_base','atendimento','contatos','anuncios','financeiro','lgpd','auditoria']::text[]);
alter table public.maptec_auditoria add column if not exists quem_nome text;

-- ===== 2) Quem pode o quê =====
create or replace function public.maptec_sou_root() returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce(auth.jwt()->>'aal','') = 'aal2'
     and exists (select 1 from public.maptec_admins a where a.user_id = auth.uid() and a.ativo and a.papel = 'root')
$$;

-- p_areas: basta uma. root pode tudo; diretora só o que está em permissoes; configuracoes e equipe nunca para a diretora.
create or replace function public.maptec_pode_algum(p_areas text[]) returns boolean
language sql stable security definer set search_path to '' as $$
  select coalesce(auth.jwt()->>'aal','') = 'aal2'
     and exists (select 1 from public.maptec_admins a
                  where a.user_id = auth.uid() and a.ativo
                    and (a.papel = 'root'
                         or exists (select 1 from unnest(p_areas) x where x not in ('configuracoes','equipe') and x = any(a.permissoes))))
$$;
create or replace function public.maptec_pode(p_area text) returns boolean
language sql stable security definer set search_path to '' as $$
  select public.maptec_pode_algum(array[p_area])
$$;

-- Nome histórico, usado pela função de pagamentos: agora significa "root com 2FA".
create or replace function public.maptec_eh_admin() returns boolean
language sql stable security definer set search_path to '' as $$
  select public.maptec_sou_root()
$$;

-- Perfil de quem está logado (vale mesmo antes do 2º fator: serve para a tela de entrada e para montar as abas).
create or replace function public.maptec_meu_perfil() returns jsonb
language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('nome', a.nome, 'cargo', a.cargo, 'papel', a.papel, 'permissoes', a.permissoes,
                            'ativo', a.ativo, 'aal2', coalesce(auth.jwt()->>'aal','') = 'aal2')
    from public.maptec_admins a where a.user_id = auth.uid()
$$;

revoke all on function public.maptec_sou_root() from public, anon;
revoke all on function public.maptec_pode_algum(text[]) from public;
revoke all on function public.maptec_pode(text) from public;
revoke all on function public.maptec_meu_perfil() from public, anon;
grant execute on function public.maptec_sou_root() to authenticated, service_role;
-- as políticas valem também para o visitante (anon): a função só devolve false para ele
grant execute on function public.maptec_pode_algum(text[]) to anon, authenticated, service_role;
grant execute on function public.maptec_pode(text) to anon, authenticated, service_role;
grant execute on function public.maptec_meu_perfil() to authenticated;

-- ===== 3) Auditoria com o nome interno de quem fez =====
create or replace function public.maptec_audita(p_acao text, p_tabela text, p_registro text, p_detalhes jsonb default null)
returns void language sql security definer set search_path to '' as $$
  insert into public.maptec_auditoria(quem, quem_nome, acao, tabela, registro, detalhes)
  values (auth.uid(), (select a.nome from public.maptec_admins a where a.user_id = auth.uid()), p_acao, p_tabela, p_registro, p_detalhes)
$$;

create or replace function public.maptec_audita_trg() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  if auth.uid() is not null and not exists (select 1 from public.maptec_admins where user_id = auth.uid()) then return null; end if;
  insert into public.maptec_auditoria(quem, quem_nome, acao, tabela, registro, detalhes)
  values (auth.uid(), (select a.nome from public.maptec_admins a where a.user_id = auth.uid()), lower(tg_op), tg_table_name,
          coalesce((case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id', (case when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'user_id', ''),
          case when tg_op='UPDATE' then jsonb_build_object('antes', to_jsonb(old), 'depois', to_jsonb(new))
               when tg_op='DELETE' then to_jsonb(old) else to_jsonb(new) end);
  return null;
end $$;

-- Para tabelas com dado pessoal (telefone, CPF): registra só QUEM mexeu, EM QUÊ e QUAIS COLUNAS, nunca os valores.
create or replace function public.maptec_audita_resumo_trg() returns trigger
language plpgsql security definer set search_path to '' as $$
declare cols text[]; r jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if not exists (select 1 from public.maptec_admins where user_id = auth.uid()) then return null; end if;
  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key) into cols from jsonb_each(to_jsonb(new)) n where n.value is distinct from (to_jsonb(old) -> n.key) and n.key <> 'atualizado_em';
  end if;
  insert into public.maptec_auditoria(quem, quem_nome, acao, tabela, registro, detalhes)
  values (auth.uid(), (select a.nome from public.maptec_admins a where a.user_id = auth.uid()), lower(tg_op), tg_table_name,
          coalesce(r->>'id', r->>'user_id', ''), jsonb_build_object('colunas', cols));
  return null;
end $$;
revoke all on function public.maptec_audita_trg() from public, anon, authenticated;
revoke all on function public.maptec_audita_resumo_trg() from public, anon, authenticated;

create trigger maptec_admins_audita after insert or update or delete on public.maptec_admins
  for each row when (auth.uid() is not null) execute function public.maptec_audita_trg();
do $$ declare t text; begin
  foreach t in array array['maptec_convites','maptec_cadastros','maptec_pessoas','maptec_tecnicos','maptec_profissionais','maptec_reclamacoes','maptec_sugestoes','maptec_assinaturas','maptec_cobrancas'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row when (auth.uid() is not null) execute function public.maptec_audita_resumo_trg()', t || '_audita', t);
  end loop;
end $$;

-- ===== 4) Políticas (RLS): cada tabela passa a depender da sua área =====
do $$
declare p record; area text; expr text; ql text; wc text; sql text; busca constant text := '\( SELECT maptec_eh_admin\(\) AS maptec_eh_admin\)';
begin
  set local search_path = public;
  for p in select * from pg_policies where schemaname in ('public','storage') and (coalesce(qual,'') || coalesce(with_check,'')) ~ 'maptec_eh_admin' loop
    area := case regexp_replace(p.tablename, '^maptec_', '')
      when 'anuncios' then 'anuncios'
      when 'assinaturas' then 'financeiro' when 'autorizacoes_pix' then 'financeiro' when 'cobrancas' then 'financeiro' when 'cupons' then 'financeiro'
      when 'emails' then 'financeiro' when 'eventos_pagamento' then 'financeiro' when 'lancamentos' then 'financeiro' when 'lembretes' then 'financeiro'
      when 'notas_fiscais' then 'financeiro' when 'produtos' then 'financeiro' when 'regua' then 'financeiro'
      when 'auditoria' then 'auditoria'
      when 'avaliacoes' then 'filas' when 'matches' then 'filas' when 'pedidos' then 'filas' when 'sugestoes' then 'filas' when 'cadastros' then 'filas'
      when 'convites' then 'convites'
      when 'empresas' then 'empresas_base' when 'ocultas' then 'empresas_base'
      when 'etiquetas' then 'etiquetas' when 'fabricante_etiquetas' then 'etiquetas'
      when 'fabricantes' then 'fabricantes'
      when 'faq' then 'atendimento'
      when 'pessoas' then 'contatos' when 'profissionais' then 'contatos' when 'tecnicos' then 'contatos'
      when 'provas' then 'reclamacoes' when 'reclamacao_eventos' then 'reclamacoes' when 'reclamacoes' then 'reclamacoes' when 'respostas' then 'reclamacoes'
      when 'objects' then 'filas'
      when 'config' then 'configuracoes'
    end;
    if area is null then raise exception 'Tabela sem área definida: %', p.tablename; end if;
    expr := format('public.maptec_pode(%L)', area);
    -- exceções: quem só LÊ precisa de mais de uma área
    if p.policyname = 'maptec_cfg_admin' then expr := 'public.maptec_sou_root()';                          -- config só grava com root
    elsif p.policyname = 'maptec_cad_admin_ler' then expr := 'public.maptec_pode_algum(array[''filas'',''contatos'',''lgpd'',''geral''])';
    elsif p.policyname = 'maptec_assinaturas_root_ler' then expr := 'public.maptec_pode_algum(array[''financeiro'',''geral''])';
    elsif p.policyname = 'maptec_priv_root' then expr := 'public.maptec_pode_algum(array[''filas'',''reclamacoes''])';
    end if;
    ql := case when p.qual is null then null else regexp_replace(p.qual, busca, '( SELECT ' || expr || ' AS pode)', 'g') end;
    wc := case when p.with_check is null then null else regexp_replace(p.with_check, busca, '( SELECT ' || expr || ' AS pode)', 'g') end;
    sql := format('alter policy %I on %I.%I', p.policyname, p.schemaname, p.tablename)
        || case when ql is not null then format(' using (%s)', ql) else '' end
        || case when wc is not null then format(' with check (%s)', wc) else '' end;
    begin
      execute sql;
    exception when others then
      -- A política do armazenamento privado pode pertencer a outro papel do Supabase. Se não der para trocá-la aqui,
      -- ela continua chamando maptec_eh_admin(), que agora significa "root com 2FA": mais restrita, nunca mais aberta.
      if p.schemaname = 'storage' then raise warning 'Política % do storage mantida (root apenas): %', p.policyname, sqlerrm;
      else raise; end if;
    end;
  end loop;
end $$;

-- Novas políticas só de leitura (quem trabalha numa área precisa ler tabelas de outra)
create policy maptec_convites_ler_contatos on public.maptec_convites for select to authenticated using ((select public.maptec_pode('contatos')));
create policy maptec_pes_ler_outras on public.maptec_pessoas for select to authenticated using ((select public.maptec_pode_algum(array['lgpd','financeiro','filas','geral'])));
create policy maptec_rec_ler_geral on public.maptec_reclamacoes for select to authenticated using ((select public.maptec_pode('geral')));
create policy maptec_sug_ler_geral on public.maptec_sugestoes for select to authenticated using ((select public.maptec_pode('geral')));
-- Equipe: só o root lê e grava (a própria pessoa continua lendo a sua linha pela política maptec_admins_self)
create policy maptec_admins_root on public.maptec_admins for all to authenticated
  using ((select public.maptec_sou_root())) with check ((select public.maptec_sou_root()));

-- ===== 5) Funções que decidem/importam: exigem a área certa =====
do $$
declare f record; novo text; def text;
begin
  for f in select * from (values
    ('maptec_convites_importar','convites'), ('maptec_decidir','filas'), ('maptec_decidir_cadastro','filas'),
    ('maptec_decidir_empresas','empresas_base'), ('maptec_importar_base','empresas_base'), ('maptec_mover_reclamacao','reclamacoes'),
    ('maptec_fin_baixa_manual','financeiro'), ('maptec_fin_cancelar','financeiro'), ('maptec_fin_estornar','financeiro'),
    ('maptec_fin_nova_cobranca','financeiro'), ('maptec_fin_regua','financeiro'), ('maptec_fin_resumo','financeiro')) v(fn, area) loop
    select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
     where s.nspname = 'public' and p.proname = f.fn and p.prokind = 'f';
    if def is null then raise exception 'Função % não encontrada', f.fn; end if;
    novo := regexp_replace(def, '(public\.)?maptec_eh_admin\(\)', format('public.maptec_pode(%L)', f.area), 'g');
    if novo = def then raise exception 'Função % não usava maptec_eh_admin', f.fn; end if;
    execute novo;
  end loop;
end $$;

-- ===== 6) Atendimento: o número do WhatsApp mora em maptec_config (só root grava), então a diretora salva por esta função =====
create or replace function public.maptec_salvar_whatsapp_atendimento(p_numero text) returns void
language plpgsql security definer set search_path to '' as $$
declare v text := regexp_replace(coalesce(p_numero,''), '\D', '', 'g');
begin
  if not public.maptec_pode('atendimento') then raise exception 'Sem permissão' using errcode = '42501'; end if;
  if v <> '' and v !~ '^\d{10,15}$' then raise exception 'Número inválido' using errcode = '22023'; end if;
  insert into public.maptec_config(chave, valor, publico) values ('whatsapp_atendimento', to_jsonb(v), true)
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
  perform public.maptec_audita('whatsapp_atendimento', 'maptec_config', 'whatsapp_atendimento', null);
end $$;
revoke all on function public.maptec_salvar_whatsapp_atendimento(text) from public, anon;
grant execute on function public.maptec_salvar_whatsapp_atendimento(text) to authenticated;

-- ===== 7) Equipe (só root) =====
create or replace function public.maptec_equipe_listar()
returns table(user_id uuid, email text, nome text, cargo text, papel text, permissoes text[], ativo boolean, ultimo_acesso timestamptz, mfa_ativo boolean, convite_pendente boolean, criado_em timestamptz)
language plpgsql stable security definer set search_path to '' as $$
begin
  if not public.maptec_sou_root() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  return query
    select a.user_id, u.email::text, a.nome, a.cargo, a.papel, a.permissoes, a.ativo, u.last_sign_in_at,
           exists (select 1 from auth.mfa_factors f where f.user_id = a.user_id and f.status = 'verified'),
           u.last_sign_in_at is null, a.criado_em
      from public.maptec_admins a join auth.users u on u.id = a.user_id
     order by (a.papel = 'root') desc, a.nome;
end $$;
revoke all on function public.maptec_equipe_listar() from public, anon;
grant execute on function public.maptec_equipe_listar() to authenticated;

-- Edita nome, cargo, permissões e situação. Na própria conta só nome e cargo mudam (ninguém se tranca para fora).
create or replace function public.maptec_equipe_salvar(p_user uuid, p_nome text, p_cargo text, p_permissoes text[], p_ativo boolean)
returns void language plpgsql security definer set search_path to '' as $$
declare t public.maptec_admins; v_perm text[] := coalesce(p_permissoes, '{}');
begin
  if not public.maptec_sou_root() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into t from public.maptec_admins where user_id = p_user for update;
  if not found then raise exception 'Pessoa não encontrada' using errcode = '22023'; end if;
  if length(trim(coalesce(p_nome,''))) not between 2 and 80 then raise exception 'Informe o nome' using errcode = '22023'; end if;
  if length(coalesce(p_cargo,'')) > 80 then raise exception 'Cargo grande demais' using errcode = '22023'; end if;
  if p_user = auth.uid() then
    update public.maptec_admins set nome = trim(p_nome), cargo = nullif(trim(coalesce(p_cargo,'')),''), atualizado_em = now() where user_id = p_user;
  else
    if exists (select 1 from unnest(v_perm) x where x in ('configuracoes','equipe')) then
      raise exception 'Configurações e Equipe são só do root' using errcode = '22023'; end if;
    update public.maptec_admins set nome = trim(p_nome), cargo = nullif(trim(coalesce(p_cargo,'')),''),
      permissoes = v_perm, ativo = coalesce(p_ativo, ativo), atualizado_em = now() where user_id = p_user;
  end if;
end $$;
revoke all on function public.maptec_equipe_salvar(uuid, text, text, text[], boolean) from public, anon;
grant execute on function public.maptec_equipe_salvar(uuid, text, text, text[], boolean) to authenticated;
