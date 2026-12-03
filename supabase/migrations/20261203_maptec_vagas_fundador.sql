-- 2026-12-03: vagas restantes do Fundador, número editável (maptec_config.fundador_vagas_restantes) exibido na faixa de planos da home
insert into maptec_config(chave,valor,publico) values ('fundador_vagas_restantes','45'::jsonb,true) on conflict (chave) do nothing;
create or replace function public.maptec_vagas_fundador() returns integer language sql stable security definer set search_path='' as $$
  select greatest(0, coalesce((select (valor#>>'{}')::int from public.maptec_config where chave='fundador_vagas_restantes'),0)) $$;
grant execute on function public.maptec_vagas_fundador() to anon, authenticated;
