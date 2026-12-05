-- Normas e Legislação: inclui as cinco referências que faltavam (05/12/2026).
-- SÓ INCLUI linhas: não apaga nem altera nada. Rodar duas vezes não duplica.
-- Rodar no Supabase > SQL Editor. As etiquetas por assunto já estão na página /normas.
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
  array['Use sempre a versão vigente no portal da ANEEL: o módulo passa por revisões.','Prazos e etapas do pedido de conexão também estão na REN 1.000/2021.','Confira a norma técnica de conexão da distribuidora local.']),
 ('Portaria Inmetro 140/2022', 'reg', 2025, 'portaria-inmetro-140', 'Certificação de equipamentos fotovoltaicos (Inmetro)', 'http://www.inmetro.gov.br/legislacao/resultado_pesquisa.asp?seq_classe=1&palavra_chave=fotovoltaicos', 'Inmetro',
  'Regulamento do Inmetro para equipamentos de geração, condicionamento e armazenamento de energia em sistemas fotovoltaicos.',
  'Módulos, inversores, controladores de carga e baterias dentro do escopo do regulamento.',
  array['Consulte o texto consolidado: houve alteração pela Portaria Inmetro 515/2023.','Confira o registro do modelo no Inmetro antes de comprar ou especificar.','Há exclusões de escopo (por exemplo, faixas de potência de inversores): verifique no regulamento.'])
) as v(codigo, grupo, ordem, slug, chamada, url_oficial, fonte_url, objetivo, onde_aplica, pontos)
where not exists (select 1 from public.maptec_normas n where n.slug = v.slug);

-- conferência: deve listar as 5
select codigo, grupo, ativo from public.maptec_normas
 where slug in ('abnt-nbr-iec-62116','abnt-nbr-16612','abnt-nbr-17193','prodist-modulo-3','portaria-inmetro-140') order by codigo;
