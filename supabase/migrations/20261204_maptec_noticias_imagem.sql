-- Documentação (aplicada via MCP em 04/12/2026): imagem da manchete + notícias do dia.
alter table public.maptec_noticias add column if not exists imagem text, add column if not exists url_final text, add column if not exists img_tentativas int not null default 0;
create index if not exists maptec_noticias_pub_idx on public.maptec_noticias (publicado_em desc);
create or replace function public.maptec_noticias_do_dia(p_limite integer default 24)
returns table(fonte text, titulo text, url text, publicado_em timestamptz, imagem text)
language sql stable security definer set search_path to 'public' as $$
  select n.fonte, n.titulo, n.url, n.publicado_em, n.imagem from public.maptec_noticias n
  where n.ativo and n.publicado_em > now() - interval '36 hours'
  order by (n.imagem is not null) desc, n.publicado_em desc
  limit greatest(1, least(coalesce(p_limite,24), 40)) $$;
