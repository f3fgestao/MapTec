-- Normas e Legislação: etiquetas por assunto e cinco referências que faltavam (05/12/2026).
alter table public.maptec_normas add column if not exists assuntos text[] not null default '{}';

insert into public.maptec_normas (codigo, grupo, ordem, slug, chamada, url_oficial, fonte_url, objetivo, onde_aplica, pontos)
select v.* from (values
 ('ABNT NBR IEC 62116', 'abnt', 62116, 'abnt-nbr-iec-62116', 'Ensaio de anti-ilhamento de inversores', null, 'ABNT',
  'Procedimento de ensaio para verificar se o inversor fotovoltaico conectado à rede deixa de alimentá-la quando a distribuidora está desligada (ilhamento).',
  'Ensaios e certificação de inversores para sistemas fotovoltaicos conectados à rede, monofásicos ou polifásicos.',
  array['Confira no certificado do inversor o atendimento ao ensaio de anti-ilhamento.','Leia em conjunto com a NBR 16149 (interface com a rede) e a NBR 16150 (ensaios de conformidade).','Confirme no catálogo da ABNT a edição vigente (referência conhecida: 2012).']),
 ('ABNT NBR 16612', 'abnt', 16612, 'abnt-nbr-16612', 'Cabos para sistemas fotovoltaicos', null, 'ABNT',
  'Requisitos de desempenho para cabos de potência não halogenados, isolados e com cobertura, usados no lado de corrente contínua de sistemas fotovoltaicos.',
  'Especificação e compra dos cabos entre os módulos e os terminais de corrente contínua do inversor, com tensão de até 1,8 kV em CC entre condutores.',
  array['Exija no cabo e na documentação a indicação de atendimento à norma.','Dimensione considerando temperatura, exposição ao sol e forma de instalação.','Confirme no catálogo da ABNT a edição vigente (referência conhecida: 2020).']),
 ('ABNT NBR 17193:2025', 'abnt', 17193, 'abnt-nbr-17193', 'Segurança contra incêndio em instalações fotovoltaicas', null, 'ABNT',
  'Requisitos de prevenção e proteção contra incêndio e choque elétrico em sistemas fotovoltaicos em edificações. Publicada em fevereiro de 2025.',
  'Sistemas fotovoltaicos aplicados ou integrados a edificações.',
  array['Verifique no texto oficial as exigências de proteção contra arco elétrico, desligamento rápido e afastamentos no telhado.','Consulte também a instrução técnica do Corpo de Bombeiros do seu estado: as exigências variam.','Confira no texto oficial como a norma trata instalações já existentes.']),
 ('PRODIST Módulo 3', 'reg', 2024, 'prodist-modulo-3', 'Conexão à rede de distribuição (ANEEL)', 'https://www.gov.br/aneel/pt-br/centrais-de-conteudos/procedimentos-regulatorios/prodist', 'ANEEL',
  'Parte dos Procedimentos de Distribuição (PRODIST, REN 956/2021) que trata das condições de conexão ao sistema de distribuição.',
  'Pedidos de conexão de consumidores e de micro e minigeração distribuída.',
  array['Use sempre a versão vigente no portal da ANEEL: o módulo é revisado com frequência.','Prazos e etapas do pedido de conexão também estão na REN 1.000/2021.','Confira a norma técnica de conexão da distribuidora local.']),
 ('Portaria Inmetro 140/2022', 'reg', 2025, 'portaria-inmetro-140', 'Certificação de equipamentos fotovoltaicos (Inmetro)', 'http://www.inmetro.gov.br/legislacao/resultado_pesquisa.asp?seq_classe=1&palavra_chave=fotovoltaicos', 'Inmetro',
  'Regulamento do Inmetro para equipamentos de geração, condicionamento e armazenamento de energia em sistemas fotovoltaicos.',
  'Módulos, inversores, controladores de carga e baterias dentro do escopo do regulamento.',
  array['Consulte o texto consolidado: houve alteração pela Portaria Inmetro 515/2023.','Confira o registro do modelo no Inmetro antes de comprar ou especificar.','Há exclusões de escopo (por exemplo, faixas de potência de inversores): verifique no regulamento.'])
) as v(codigo, grupo, ordem, slug, chamada, url_oficial, fonte_url, objetivo, onde_aplica, pontos)
where not exists (select 1 from public.maptec_normas n where n.slug = v.slug);

-- etiquetas por assunto
update public.maptec_normas n set assuntos = v.a from (values
 ('abnt-nbr-5410', array['bt','ate']), ('abnt-nbr-5419', array['ate']), ('abnt-nbr-iso-cie-8995-1', array['bt','seg']),
 ('abnt-nbr-14039', array['mt']), ('abnt-nbr-14136', array['bt']), ('abnt-nbr-15749', array['ate','mt']), ('abnt-nbr-15751', array['ate','mt']),
 ('abnt-nbr-16149', array['fv','rede']), ('abnt-nbr-16150', array['fv','rede']), ('abnt-nbr-16274', array['fv']), ('abnt-nbr-16690', array['fv','bt']),
 ('abnt-nbr-iec-60529', array['bt']), ('abnt-nbr-iec-62116', array['fv','rede']), ('abnt-nbr-16612', array['fv']), ('abnt-nbr-17193', array['fv','seg']),
 ('lei-5-194', array['prof']), ('lei-6-496', array['prof']), ('lei-8-987', array['mercado']), ('lei-9-074', array['mercado']), ('lei-9-427', array['mercado']),
 ('lei-9-648', array['mercado']), ('lei-9-991', array['efi']), ('lei-10-295', array['efi']), ('lei-10-438', array['mercado']), ('lei-10-848', array['mercado']),
 ('lei-12-212', array['mercado']), ('lei-12-783', array['mercado']), ('lei-13-203', array['mercado']), ('lei-13-360', array['mercado']), ('lei-14-120', array['mercado']),
 ('lei-14-133', array['prof']), ('lei-14-182', array['mercado']), ('lei-14-300', array['fv','rede','mercado']),
 ('nr-1', array['seg']), ('nr-6', array['seg']), ('nr-10', array['seg','bt','mt']), ('nr-12', array['seg']), ('nr-33', array['seg']), ('nr-35', array['seg','fv']),
 ('ren-1-000', array['rede','mercado']), ('ren-1-059', array['fv','rede']), ('prodist-modulo-3', array['rede','fv','mt']), ('portaria-inmetro-140', array['fv'])
) as v(slug, a) where n.slug = v.slug;

-- a função pública passa a devolver os assuntos
drop function public.maptec_normas_publico();
create function public.maptec_normas_publico()
 returns table(codigo text, grupo text, chamada text, url_oficial text, fonte_url text, ordem integer, slug text, objetivo text, onde_aplica text, pontos text[], assuntos text[])
 language sql stable security definer set search_path to ''
as $$ select n.codigo, n.grupo, n.chamada, n.url_oficial, n.fonte_url, n.ordem, n.slug, n.objetivo, n.onde_aplica, n.pontos, n.assuntos
        from public.maptec_normas n where n.ativo order by n.grupo, n.ordem, n.codigo $$;
grant execute on function public.maptec_normas_publico() to anon, authenticated, service_role;
