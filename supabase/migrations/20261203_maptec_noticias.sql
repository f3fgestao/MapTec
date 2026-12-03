-- 2026-12-03: faixa de notícias do setor elétrico (só título, fonte, data e link)
create table if not exists public.maptec_noticias(id bigserial primary key, fonte text not null, titulo text not null, url text not null unique, publicado_em timestamptz not null default now(), ativo boolean not null default true, criado_em timestamptz not null default now());
alter table public.maptec_noticias enable row level security;
create index if not exists maptec_noticias_pub on public.maptec_noticias(publicado_em desc);
create or replace function public.maptec_noticias_faixa(p_limite integer default 20) returns table(fonte text, titulo text, url text, publicado_em timestamptz) language sql stable security definer set search_path to 'public' as $$
  select n.fonte, n.titulo, n.url, n.publicado_em from public.maptec_noticias n where n.ativo and n.publicado_em > now() - interval '10 days' order by n.publicado_em desc limit greatest(1, least(coalesce(p_limite,20), 40)) $$;
grant execute on function public.maptec_noticias_faixa(integer) to anon, authenticated;
create extension if not exists pg_net; create extension if not exists pg_cron;
-- coleta a cada 30 min pela Edge Function maptec-noticias (Google Notícias, ANEEL, Canal Energia, O Setor Elétrico)
select cron.schedule('maptec-noticias-30min','*/30 * * * *',$cron$select net.http_post(url:='https://nmzifhqivuhdfwlelmxp.supabase.co/functions/v1/maptec-noticias', body:='{}'::jsonb, headers:='{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds:=30000)$cron$);
