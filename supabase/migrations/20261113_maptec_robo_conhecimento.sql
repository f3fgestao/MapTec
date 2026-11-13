-- 13/11/2026 — Robô Tira-dúvidas passa a saber do que se trata o MapTec (FAQ ampliada) e WhatsApp de atendimento.
-- O número do WhatsApp só recebe resposta por mensagem (sem atendimento por voz).
update public.maptec_config set valor = to_jsonb('11917505036'::text) where chave = 'whatsapp_atendimento';

update public.maptec_faq set
  pergunta = 'O que é o MapTec?',
  gatilhos = 'o que e o maptec,o que e maptec,que e isso,quem e voce,quem sao voces,maptec,como funciona,funciona,serve,para que serve,pra que serve,explica,explicar,apresentacao',
  resposta = 'O MapTec é o network da energia: um portal de negócios do setor elétrico. Aqui você acha, num mapa do Brasil, o contato de suporte técnico de fabricantes (inversores, módulos solares, relés, transformadores, instrumentos, EPI, cabos e cursos), encontra empresas e fornecedores e acha profissionais (eletricistas, técnicos e engenheiros) disponíveis na sua região. Pesquisar é grátis. A ideia é simples: o MapTec conecta e aponta o caminho certo. Digite o que você procura na caixa de pesquisa, por exemplo "suporte Growatt" ou "técnico com NR-35 em Anápolis".'
where id = 1;

insert into public.maptec_faq (ordem, pergunta, gatilhos, resposta)
select * from (values
 (10, 'Para quem é o MapTec?', 'para quem,publico,quem pode usar,quem usa,instalador,eletricista,engenheiro,integradora,cliente,consumidor',
  'Para todo o setor elétrico: instaladores e eletricistas que precisam do suporte de um fabricante, integradoras e empresas que buscam fornecedores e mão de obra, engenheiros e técnicos que querem ser encontrados, e clientes que precisam contratar um serviço.'),
 (11, 'Como acho o suporte de um fabricante?', 'suporte,suporte tecnico,telefone do fabricante,fabricante,fabricantes,assistencia,garantia do inversor,inversor com defeito,inversor deu erro,whatsapp do suporte,0800',
  'Digite o nome do fabricante na caixa de pesquisa (por exemplo, Growatt ou WEG) ou escolha a categoria e o estado no mapa. Você vê os telefones de suporte e, quando existe, o WhatsApp. Não achou o fabricante ou o número mudou? Me avise que a gente atualiza. [[form:sug|Sugerir contato]]'),
 (12, 'Quais categorias existem?', 'categorias,categoria,o que tem,o que voces tem,tem o que,tipos',
  'Inversores, módulos solares, relés e proteção, transformadores, instrumentos de medição, EPI, cabos e materiais elétricos, cursos e treinamentos, além de empresas e mão de obra. Escolha a categoria nos botões do topo da página.'),
 (13, 'Como procuro uma empresa ou fornecedor?', 'empresa,empresas,fornecedor,fornecedores,distribuidor,distribuidores,integradora,cnpj,procurar empresa,achar empresa,loja',
  'Toque em "Empresas", escolha o estado e a cidade (ou digite o nome com pelo menos 3 letras). As empresas vêm da base pública de CNPJ, com cidade, telefone e e-mail quando disponíveis. Algumas têm selo de documentos verificados ou de qualidade.'),
 (14, 'Como procuro um profissional (mão de obra)?', 'profissional,profissionais,mao de obra,eletricista,tecnico,instalador,contratar,preciso de um servico,servico,montador,engenheiro,nr 10,nr10,nr 35,nr35',
  'Se você precisa de um serviço, toque em "Preciso de um serviço" e descreva o que precisa e onde. Os profissionais cadastrados e disponíveis podem aparecer para você. Quando os requisitos batem (formação, NRs, experiência, região e data), deu match. Se é você o profissional, cadastre-se para ser encontrado. [[form:disp|Cadastrar mão de obra]]'),
 (15, 'Sou profissional, como me cadastro?', 'cadastrar mao de obra,sou tecnico,sou eletricista,sou engenheiro,quero aparecer,quero trabalhar,quero ser encontrado,me cadastrar,sou instalador,sou profissional',
  'Toque em "Sou mão de obra" e preencha nome, região, formação e NRs. O selo "Documentos verificados" aparece depois que conferimos seu registro no conselho (CFT, CREA ou CAU) e os certificados. Só publicamos o que você autorizou (LGPD). [[form:disp|Cadastrar mão de obra]]'),
 (16, 'Sou empresa, como entro no MapTec?', 'sou empresa,minha empresa,cadastrar empresa,quero ser fornecedor,quero vender,minha loja,minha integradora,representante,fabricante quer entrar',
  'Toque em "Sou empresa ou fornecedor" e cadastre sua empresa com CNPJ e contato. Você também pode anunciar para ganhar destaque. Fabricantes e representantes podem pedir a inclusão ou a correção do contato de suporte. [[form:empresa|Cadastrar minha empresa]] [[form:anunciar|Quero anunciar]]'),
 (17, 'O que são os selos?', 'selo,selos,documentos verificados,selo de qualidade,verificado,confiavel,confianca',
  'Há dois selos. "Documentos verificados": conferimos o registro do profissional ou da empresa no conselho (CFT, CREA ou CAU) e certificados. "Selo de Qualidade": concedido pelo MapTec a quem atende bem. Quem não tem selo não é necessariamente ruim: pode só não ter enviado os documentos ainda.'),
 (18, 'Posso anunciar no MapTec?', 'anunciar,anuncio,anuncios,propaganda,divulgar,patrocinio,destaque,aparecer primeiro',
  'Pode. Empresas e fornecedores podem pedir destaque ou anúncio para aparecer para quem pesquisa no setor. Mande o pedido por aqui que retornamos. [[form:anunciar|Quero anunciar]]'),
 (19, 'Preciso pagar para pesquisar?', 'gratis,de graca,e gratis,pago,pesquisar custa,preciso pagar,cobra,cobranca para pesquisar,sem custo',
  'Não. Pesquisar suporte, fornecedores e empresas é grátis, sem cadastro. Os planos pagos (Licenciado e Membro) liberam recursos extras como o Deu match, e todos têm 30 dias grátis.'),
 (20, 'Qual a diferença entre Licenciado, Membro e Fundador?', 'licenciado,membro,fundador,diferenca,planos,assinar,assinatura,o que inclui,beneficios',
  'Licenciado (R$ 19,90/mês ou R$ 199/ano) e Membro (R$ 39,90/mês ou R$ 399/ano) são os planos pagos, com 30 dias grátis. O Fundador é uma condição especial, R$ 9,90/mês vitalício, só para os 50 primeiros. [[form:assinar|Quero assinar]]'),
 (21, 'Como funciona o Deu match?', 'deu match,match,casar,combinar,como funciona o match,requisitos,raio,disponibilidade',
  'Quem precisa de um serviço publica o pedido e quem está disponível se marca. O MapTec compara os requisitos (formação, NRs, experiência, raio e data). Se bater, deu match, e os dois se conectam. É para Licenciados e Membros.'),
 (22, 'O telefone do fabricante mudou ou está errado', 'numero errado,telefone errado,mudou,mudou o numero,nao atende,nao funciona,desatualizado,corrigir telefone,numero novo,whatsapp novo',
  'Obrigado por avisar. Conferimos e atualizamos. Informe o fabricante e o número correto. [[form:sug|Corrigir ou sugerir contato]]'),
 (23, 'Como falo com o MapTec?', 'falar com,atendimento,contato do maptec,telefone do maptec,ligar,voces atendem,suporte do maptec,humano,atendente,whatsapp do maptec,email do maptec',
  'O atendimento é por mensagem: WhatsApp (botão verde na página, sem ligação de voz) ou e-mail contato@maptec.app.br.'),
 (24, 'O MapTec é seguro?', 'seguro,seguranca,confiavel,golpe,fraude,verdade,e real,legitimo',
  'O MapTec é uma plataforma de informação: reunimos contatos de fabricantes e empresas e apresentamos profissionais, mas não somos parte da contratação nem intermediamos pagamentos. Confira sempre o registro e os selos antes de contratar, e registre reclamação se tiver problema. [[form:reclamar|Registrar reclamação]]'),
 (25, 'Como a empresa responde a uma reclamação?', 'resposta da empresa,direito de resposta,moderacao,reclamacao publicada,reclamaram de mim,minha empresa foi denunciada',
  'Toda reclamação passa por moderação antes de ser publicada, e a empresa citada tem prazo para responder. Se a sua empresa foi citada, fale com a gente pelo WhatsApp ou e-mail para acompanhar.'),
 (26, 'Quais estados e regiões o MapTec cobre?', 'estados,regioes,abrangencia,cobre,cobertura,brasil,minha cidade,meu estado,onde atende,todo o brasil',
  'O mapa cobre o Brasil inteiro. Toque no seu estado para ver os contatos da região; o estado de um fabricante vem do DDD dos telefones de suporte.'),
 (27, 'O que significam as NRs?', 'nr,nrs,nr 10,nr 35,nr 12,nr 6,norma regulamentadora,normas,curso nr,sep,treinamento',
  'NR é Norma Regulamentadora de segurança no trabalho. As mais comuns na área elétrica: NR-10 (segurança em eletricidade), NR-35 (trabalho em altura), NR-6 (EPI) e NR-12 (máquinas). Passe o mouse ou toque na sigla para ver o nome completo.'),
 (28, 'Vocês vendem produtos ou fazem o serviço?', 'vendem,venda,loja virtual,instalam,fazem a instalacao,comprar,comprar inversor,orcamento',
  'Não. O MapTec não vende produtos nem presta serviços: somos o ponto de encontro que aponta o contato certo. Quem contrata e quem presta o serviço negociam direto.'),
 (29, 'Como tiro minha empresa ou meus dados do MapTec?', 'remover,tirar meu nome,excluir cadastro,excluir meus dados,apagar meu cadastro,sair do maptec,descadastrar,nao quero aparecer,retirar',
  'Você pode pedir a remoção ou a correção dos seus dados a qualquer momento (LGPD), pelo e-mail contato@maptec.app.br ou pelo WhatsApp. Atendemos o pedido e confirmamos. [[termos|Ver os Termos]]')
) v(ordem, pergunta, gatilhos, resposta)
where not exists (select 1 from public.maptec_faq f where f.pergunta = v.pergunta);

-- gatilhos extras para "como falo com vocês" (aplicado em 13/11/2026)
update public.maptec_faq set gatilhos = gatilhos || ',falo com,como falo,falar com voces,preciso falar,quero falar,whatsapp,zap,telefone de voces,numero de voces' where pergunta = 'Como falo com o MapTec?';
update public.maptec_faq set gatilhos = gatilhos || ',tenho uma empresa,tenho empresa,trabalho com energia solar,sou fornecedor,sou fabricante,sou distribuidor' where pergunta = 'Sou empresa, como entro no MapTec?';
