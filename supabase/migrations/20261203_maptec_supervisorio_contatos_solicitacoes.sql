-- Supervisório do MapTec: contatos, fila de solicitações e admins do bot do Telegram.
-- Já aplicada direto no Supabase em 03/12/2026 (arquivo gravado depois, para o repositório bater com o banco).
-- Auditoria: reaproveita maptec_auditoria (não duplicar com maptec_eventos).
create or replace function public.maptec_tocar_atualizado() returns trigger
language plpgsql set search_path = '' as $$
begin new.atualizado_em := now(); return new; end $$;

create table if not exists public.maptec_contatos (
  id uuid primary key default gen_random_uuid(),
  nome text,
  telefone_e164 text check (telefone_e164 is null or telefone_e164 ~ '^\+\d{10,15}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  canal text not null default 'whatsapp' check (canal in ('whatsapp','telegram','email','site','outro')),
  telegram_id bigint,
  telegram_usuario text,
  cidade text,
  uf text check (uf is null or uf ~ '^[A-Z]{2}$'),
  especialidade text,
  empresa text,
  origem text not null,
  etiqueta text,
  status text not null default 'importado' check (status in ('importado','convidado','aceitou','ativo','recusou','removido')),
  convite_id uuid references public.maptec_convites(id) on delete set null,
  convite_enviado_em timestamptz,
  aceite_lgpd_em timestamptz,
  aceite_ip text,
  observacoes text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint maptec_contatos_identificador check (telefone_e164 is not null or telegram_id is not null or email is not null)
);
create unique index if not exists maptec_contatos_tel_uq on public.maptec_contatos (telefone_e164) where telefone_e164 is not null;
create unique index if not exists maptec_contatos_tg_uq on public.maptec_contatos (telegram_id) where telegram_id is not null;
create index if not exists maptec_contatos_status_idx on public.maptec_contatos (status, origem);
create trigger maptec_contatos_atualizado before update on public.maptec_contatos for each row execute function public.maptec_tocar_atualizado();

create table if not exists public.maptec_solicitacoes (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('entrada','anuncio','alterar_telefone','alterar_dados','remover_dados_lgpd','reclamacao','outro')),
  contato_id uuid references public.maptec_contatos(id) on delete set null,
  dados jsonb not null default '{}'::jsonb,
  status text not null default 'novo' check (status in ('novo','em_analise','aprovado','recusado','concluido')),
  prioridade smallint not null default 0,
  responsavel text,
  resposta text,
  origem_canal text not null default 'site' check (origem_canal in ('site','bot','admin')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists maptec_solicitacoes_fila_idx on public.maptec_solicitacoes (status, tipo, criado_em desc);
create trigger maptec_solicitacoes_atualizado before update on public.maptec_solicitacoes for each row execute function public.maptec_tocar_atualizado();

create table if not exists public.maptec_bot_admins (
  chat_id bigint primary key,
  nome text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

alter table public.maptec_contatos enable row level security;
alter table public.maptec_solicitacoes enable row level security;
alter table public.maptec_bot_admins enable row level security;

create policy maptec_contatos_admin on public.maptec_contatos for all
  using ((select public.maptec_pode('contatos'))) with check ((select public.maptec_pode('contatos')));
create policy maptec_solic_admin on public.maptec_solicitacoes for all
  using ((select public.maptec_pode('filas'))) with check ((select public.maptec_pode('filas')));
create policy maptec_botadm_root on public.maptec_bot_admins for all
  using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));

-- Nada público direto: o site grava por função (RPC) a ser criada com o formulário de entrada.
revoke all on public.maptec_contatos, public.maptec_solicitacoes, public.maptec_bot_admins from anon;
