-- 07/12/2026: edição de Normas e do Glossário pelo painel.
-- Root já pode tudo (maptec_pode_algum devolve true para papel root com login de 2 fatores, aal2).
-- Funcionário: o root marca a área "normas" na aba Equipe; vale na hora, sem novo deploy.
-- A leitura pública continua só pelas RPCs maptec_normas_publico e maptec_glossario_publico.

-- 1) Nova área "normas" aceita na lista de permissões da equipe.
alter table public.maptec_admins drop constraint if exists maptec_admins_permissoes_check;
alter table public.maptec_admins add constraint maptec_admins_permissoes_check
  check (permissoes <@ array['geral','fabricantes','etiquetas','filas','convites','reclamacoes','empresas_base',
    'atendimento','contatos','anuncios','financeiro','lgpd','auditoria','normas']::text[]);

-- 2) Quem tem a área "normas" (ou é root) lê e edita as duas tabelas.
drop policy if exists maptec_normas_edicao on public.maptec_normas;
create policy maptec_normas_edicao on public.maptec_normas for all to authenticated
  using ((select public.maptec_pode_algum(array['normas'])))
  with check ((select public.maptec_pode_algum(array['normas'])));

drop policy if exists maptec_glossario_edicao on public.maptec_glossario;
create policy maptec_glossario_edicao on public.maptec_glossario for all to authenticated
  using ((select public.maptec_pode_algum(array['normas'])))
  with check ((select public.maptec_pode_algum(array['normas'])));

-- 3) Termos novos do glossário (rascunhos de 07/12) passam a valer no Mapbot.
update public.maptec_glossario set ativo = true where not ativo;
