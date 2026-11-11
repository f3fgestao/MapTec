-- Proteção contra cópia (itens 1 e 3): a base de empresas deixa de ser legível diretamente.
-- A chave pública só chama funções: busca com mínimo de 3 letras (ou UF), máximo de 20 resultados.

create or replace function public.maptec_sem_acento(t text) returns text language sql immutable as $$
  select translate(lower(coalesce(t,'')), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn') $$;

create or replace function public.maptec_buscar_empresas(p_q text default '', p_uf text default '', p_cidade text default '')
returns table(id uuid, nome text, telefones text[], email text, uf text, cidade text, grupo text,
              segmentos text, desde text, selo_docs boolean, selo_qualidade boolean)
language plpgsql stable security definer set search_path = public as $$
declare q text := maptec_sem_acento(trim(coalesce(p_q,'')));
begin
  if length(regexp_replace(q,'[^a-z0-9]','','g')) < 3 and coalesce(p_uf,'') = '' then
    return; -- sem "listar tudo"
  end if;
  return query
    select e.id, e.nome, e.telefones, e.email, e.uf, e.cidade, e.grupo, e.segmentos, e.desde, e.selo_docs, e.selo_qualidade
    from maptec_empresas e
    where e.ativo and e.status = 'aprovada'
      and (q = '' or maptec_sem_acento(e.nome) like '%' || q || '%')
      and (coalesce(p_uf,'') = '' or e.uf = upper(p_uf))
      and (coalesce(p_cidade,'') = '' or e.cidade = p_cidade)
    order by e.nome
    limit 20;
end $$;

create or replace function public.maptec_cidades_empresas(p_uf text)
returns table(cidade text)
language sql stable security definer set search_path = public as $$
  select distinct e.cidade from maptec_empresas e
  where e.ativo and e.status = 'aprovada' and e.cidade is not null and e.cidade <> '' and e.uf = upper(p_uf)
  order by 1 limit 800;
$$;

create or replace function public.maptec_ufs_empresas()
returns table(uf text, qtd bigint)
language sql stable security definer set search_path = public as $$
  select e.uf, count(*) from maptec_empresas e where e.ativo and e.status = 'aprovada' group by e.uf;
$$;

revoke all on function public.maptec_buscar_empresas(text,text,text), public.maptec_cidades_empresas(text), public.maptec_ufs_empresas() from public;
grant execute on function public.maptec_buscar_empresas(text,text,text), public.maptec_cidades_empresas(text), public.maptec_ufs_empresas() to anon, authenticated;

-- Item 3: fim da leitura anônima direta da tabela.
drop policy if exists maptec_emp_ler_anon on public.maptec_empresas;
revoke select on public.maptec_empresas from anon;
