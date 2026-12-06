-- Aprender do robô (aplicada no Supabase F3F em 06/12/2026 via MCP)
create table if not exists public.maptec_bot_sugestoes (
  id bigserial primary key,
  pergunta text not null,
  vezes int not null default 1,
  tipo text not null check (tipo in ('sinonimo','termo_novo','faq_novo','sem_resposta')),
  glossario_id int,
  termo text,
  sinonimo text,
  categoria text,
  definicao text,
  motivo text,
  status text not null default 'pendente' check (status in ('pendente','aprovada','recusada')),
  criado_em timestamptz not null default now(),
  decidido_em timestamptz,
  decidido_por uuid
);
create index if not exists maptec_bot_sug_status_idx on public.maptec_bot_sugestoes (status, criado_em desc);
alter table public.maptec_bot_sugestoes enable row level security;
create policy maptec_botsug_admin on public.maptec_bot_sugestoes for all
  using ((select public.maptec_pode('filas'))) with check ((select public.maptec_pode('filas')));
-- função maptec_bot_sug_decidir(p_id bigint, p_aprovar boolean): aprova (adiciona sinônimo ao glossário ou publica termo novo) ou recusa; só quem tem maptec_pode('filas').
