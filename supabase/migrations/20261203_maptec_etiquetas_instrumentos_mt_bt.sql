-- 03/12/2026: 8 etiquetas de instrumentos de media/baixa tensao no grupo "Equipamentos e materiais" (aplicada direto no Supabase).
insert into maptec_etiquetas (grupo, nome, ordem)
select 'Equipamentos e materiais', v.nome, v.ordem
from (values
 ('Terrômetro e megômetro', 46),('Microhmímetro e TTR', 47),('Hipot e VLF (cabos de média tensão)', 48),
 ('Caixa de teste de relés', 49),('Câmera térmica', 50),('Analisador de qualidade de energia', 51),
 ('Osciloscópio', 52),('Detector de tensão e pértiga', 53)
) as v(nome, ordem)
where not exists (select 1 from maptec_etiquetas e where e.nome = v.nome);
