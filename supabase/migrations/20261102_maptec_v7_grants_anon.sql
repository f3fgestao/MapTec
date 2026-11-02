-- Defesa em profundidade: anon só enxerga as tabelas públicas; escrita só pelas funções maptec_*.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' and tablename like 'maptec\_%' loop
    execute format('revoke insert, update, delete, truncate, references, trigger on public.%I from anon', t);
    if t not in ('maptec_fabricantes','maptec_empresas','maptec_config','maptec_etiquetas','maptec_anuncios','maptec_produtos',
                 'maptec_reclamacoes','maptec_respostas','maptec_ocultas') then
      execute format('revoke select on public.%I from anon', t);
    end if;
  end loop;
end $$;
