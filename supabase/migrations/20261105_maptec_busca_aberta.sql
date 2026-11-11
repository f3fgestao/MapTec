-- Busca mais amigável: sem filtro mostra destaques; estado/cidade paginam (20 por vez, até 100); texto livre com 2 letras.
drop function if exists public.maptec_buscar_empresas(text,text,text);
create or replace function public.maptec_buscar_empresas(p_q text default '', p_uf text default '', p_cidade text default '', p_pagina int default 0)
returns table(id uuid, nome text, telefones text[], email text, uf text, cidade text, grupo text,
              segmentos text, desde text, selo_docs boolean, selo_qualidade boolean)
language plpgsql stable security definer set search_path = public as $$
declare q text := maptec_sem_acento(trim(coalesce(p_q,''))); pg int := greatest(0, least(coalesce(p_pagina,0), 4));
begin
  if q <> '' and length(regexp_replace(q,'[^a-z0-9]','','g')) < 2 then return; end if;
  return query
    select e.id, e.nome, e.telefones, e.email, e.uf, e.cidade, e.grupo, e.segmentos, e.desde, e.selo_docs, e.selo_qualidade
    from maptec_empresas e
    where e.ativo and e.status = 'aprovada'
      and (q = '' or maptec_sem_acento(e.nome) like '%' || q || '%')
      and (coalesce(p_uf,'') = '' or e.uf = upper(p_uf))
      and (coalesce(p_cidade,'') = '' or e.cidade = p_cidade)
    order by (case when q='' and coalesce(p_uf,'')='' then e.pontuacao end) desc nulls last, e.nome
    limit 20 offset (case when q='' and coalesce(p_uf,'')='' then 0 else pg*20 end);
end $$;
revoke all on function public.maptec_buscar_empresas(text,text,text,int) from public;
grant execute on function public.maptec_buscar_empresas(text,text,text,int) to anon, authenticated;
