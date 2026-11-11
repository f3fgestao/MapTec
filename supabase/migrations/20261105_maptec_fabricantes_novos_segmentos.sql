-- Novos segmentos: fios e cabos, cursos.
alter table maptec_fabricantes drop constraint if exists maptec_fabricantes_segmento_check;
alter table maptec_fabricantes add constraint maptec_fabricantes_segmento_check check (segmento = any (array['inversores','modulos','reles','transformadores','equipamentos','epi','ferramentas','fios_cabos','cursos']));
