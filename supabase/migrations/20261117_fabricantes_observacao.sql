-- Aplicada em 2026-11-17 via MCP (projeto nmzifhqivuhdfwlelmxp)
alter table public.maptec_fabricantes add column if not exists observacao text check (observacao is null or char_length(observacao) <= 600);
grant select (observacao) on public.maptec_fabricantes to anon, authenticated;
grant insert (observacao), update (observacao) on public.maptec_fabricantes to authenticated;
