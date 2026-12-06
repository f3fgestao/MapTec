-- Central de Mensagens (etapa 1). Já aplicada no projeto F3F em 05/12/2026 via Supabase MCP.
create table if not exists public.maptec_mensagens (
  id uuid primary key default gen_random_uuid(),
  canal text not null default 'site',
  origem_tabela text,
  origem_id text,
  tipo text,
  nome text,
  contato text,
  assunto text,
  texto text,
  dados jsonb,
  status text not null default 'nova' check (status in ('nova','em_andamento','tratada','ignorada')),
  prioridade smallint not null default 2,
  alertas_enviados int not null default 0,
  ultimo_alerta_em timestamptz,
  tratada_em timestamptz,
  tratada_por text,
  criado_em timestamptz not null default now(),
  unique (origem_tabela, origem_id)
);
create index if not exists maptec_mensagens_status_idx on public.maptec_mensagens (status, criado_em desc);

create table if not exists public.maptec_mensagens_eventos (
  id bigserial primary key,
  mensagem_id uuid not null references public.maptec_mensagens(id) on delete cascade,
  evento text not null,
  detalhe jsonb,
  criado_em timestamptz not null default now()
);
create index if not exists maptec_mensagens_ev_idx on public.maptec_mensagens_eventos (mensagem_id, criado_em);

alter table public.maptec_mensagens enable row level security;
alter table public.maptec_mensagens_eventos enable row level security;
create policy maptec_msg_admin on public.maptec_mensagens for all
  using ((select public.maptec_pode('filas'))) with check ((select public.maptec_pode('filas')));
create policy maptec_msgev_admin on public.maptec_mensagens_eventos for all
  using ((select public.maptec_pode('filas'))) with check ((select public.maptec_pode('filas')));

create or replace function public.maptec_msg_from_cadastro() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.maptec_mensagens(canal,origem_tabela,origem_id,tipo,nome,contato,assunto,texto,dados,criado_em)
  values('site','maptec_cadastros',new.id::text,new.tipo,new.nome,new.whatsapp,
    'Novo '||coalesce(new.tipo,'cadastro')||coalesce(' - '||nullif(new.cidade,'')||'/'||coalesce(new.uf,''),''),
    left(coalesce(new.dados->>'mensagem',new.dados->>'texto',new.dados->>'descricao',new.dados::text),1500),
    new.dados,new.criado_em)
  on conflict (origem_tabela,origem_id) do nothing;
  return new;
end $$;
create trigger trg_msg_cadastro after insert on public.maptec_cadastros
for each row execute function public.maptec_msg_from_cadastro();

create or replace function public.maptec_msg_from_solic() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into public.maptec_mensagens(canal,origem_tabela,origem_id,tipo,nome,assunto,texto,dados,prioridade,criado_em)
  values(coalesce(new.origem_canal,'site'),'maptec_solicitacoes',new.id::text,new.tipo,
    coalesce(new.dados->>'nome',new.dados->>'empresa'),'Solicitação: '||coalesce(new.tipo,''),
    left(coalesce(new.dados->>'mensagem',new.dados->>'texto',new.dados::text),1500),new.dados,
    coalesce(new.prioridade,2),new.criado_em)
  on conflict (origem_tabela,origem_id) do nothing;
  return new;
end $$;
create trigger trg_msg_solic after insert on public.maptec_solicitacoes
for each row execute function public.maptec_msg_from_solic();

create or replace function public.maptec_msg_from_botperg() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if coalesce(new.respondeu,false) then return new; end if;
  insert into public.maptec_mensagens(canal,origem_tabela,origem_id,tipo,assunto,texto,prioridade,criado_em)
  values('mapbot','maptec_bot_perguntas',new.id::text,'pergunta_sem_resposta','Robô não soube responder',left(new.pergunta,1500),1,new.criado_em)
  on conflict (origem_tabela,origem_id) do nothing;
  return new;
end $$;
create trigger trg_msg_botperg after insert on public.maptec_bot_perguntas
for each row execute function public.maptec_msg_from_botperg();

create or replace function public.maptec_msg_alertar() returns trigger
language plpgsql security definer set search_path=public,extensions as $$
begin
  if new.canal = 'mapbot' then return new; end if;
  perform net.http_post(
    url := 'https://nmzifhqivuhdfwlelmxp.supabase.co/functions/v1/maptec-alerta',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object('id',new.id));
  return new;
exception when others then
  return new;
end $$;
create trigger trg_msg_alertar after insert on public.maptec_mensagens
for each row execute function public.maptec_msg_alertar();

create or replace function public.maptec_msg_marcar(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if not public.maptec_pode('filas') then raise exception 'sem permissão'; end if;
  update public.maptec_mensagens set status=p_status,
    tratada_em=case when p_status in ('tratada','ignorada') then now() else null end where id=p_id;
  insert into public.maptec_mensagens_eventos(mensagem_id,evento,detalhe) values(p_id,'status',jsonb_build_object('status',p_status));
end $$;
revoke all on function public.maptec_msg_marcar(uuid,text) from public, anon;
grant execute on function public.maptec_msg_marcar(uuid,text) to authenticated;

select cron.schedule('maptec-msg-varrer','*/5 * * * *',
 $$select net.http_post(url:='https://nmzifhqivuhdfwlelmxp.supabase.co/functions/v1/maptec-alerta',headers:='{"Content-Type":"application/json"}'::jsonb,body:='{"varrer":true}'::jsonb)$$);
select cron.schedule('maptec-msg-resumo','0 11 * * *',
 $$select net.http_post(url:='https://nmzifhqivuhdfwlelmxp.supabase.co/functions/v1/maptec-alerta',headers:='{"Content-Type":"application/json"}'::jsonb,body:='{"resumo":true}'::jsonb)$$);
