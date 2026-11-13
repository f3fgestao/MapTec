-- Site oficial do fabricante, para a gestão conferir telefone e endereço (aplicada em 13/11/2026)
alter table public.maptec_fabricantes add column if not exists site text;
alter table public.maptec_fabricantes drop constraint if exists maptec_fab_site_fmt;
alter table public.maptec_fabricantes add constraint maptec_fab_site_fmt check (site is null or site ~* '^https?://[^\s]+$');
