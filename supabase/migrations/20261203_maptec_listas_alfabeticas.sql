-- 2026-12-03: listas de cidades e UFs sempre em ordem alfabética (sem considerar acento), feita pelo banco a cada consulta
create or replace function public.maptec_cidades_empresas(p_uf text) returns table(cidade text) language sql stable security definer set search_path to 'public' as $function$
  select t.cidade from (
    select distinct t0.cidade from (
      select e.cidade, e.uf from maptec_empresas e where e.ativo and e.status = 'aprovada'
      union all
      select p.cidade, p.uf from maptec_profissionais p where p.ativo and p.status = 'aprovado'
    ) t0
    where t0.cidade is not null and t0.cidade <> '' and t0.uf = upper(p_uf)) t
  order by maptec_sem_acento(t.cidade), t.cidade limit 800;
$function$;
create or replace function public.maptec_ufs_empresas() returns table(uf text, qtd bigint) language sql stable security definer set search_path to 'public' as $function$
  select t.uf, count(*) from (
    select e.uf from maptec_empresas e where e.ativo and e.status = 'aprovada'
    union all
    select p.uf from maptec_profissionais p where p.ativo and p.status = 'aprovado'
  ) t where t.uf is not null group by t.uf order by t.uf;
$function$;
