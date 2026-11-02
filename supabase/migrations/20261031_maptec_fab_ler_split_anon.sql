-- MapTec: visitante anônimo não pode executar maptec_eh_admin(), e a regra antiga de leitura
-- chamava essa função para todo mundo, então a lista pública dava 401. Já aplicada em 31/10/2026.
drop policy if exists maptec_fab_ler on public.maptec_fabricantes;
create policy maptec_fab_ler_anon on public.maptec_fabricantes
  for select to anon using (ativo);
create policy maptec_fab_ler_auth on public.maptec_fabricantes
  for select to authenticated using (ativo or (select public.maptec_eh_admin()));
