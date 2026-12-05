/* /normas — seção "Profissionais e Responsabilidade Técnica (CFT, TRT e ART)".
   Textos autorais da equipe MapTec, conferidos em 05/12/2026 na Lei 13.639/2018 e na Lei 6.496/1977 (Planalto)
   e na Resolução CFT 74/2019 (cópia publicada pela LegisWeb). */
(function () {
  "use strict";
  var LEI_CFT = "https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13639.htm";
  var LEI_ART = "https://www.planalto.gov.br/ccivil_03/leis/l6496.htm";
  var linhas = [
    ["", "TRT (técnico industrial)", "ART (engenheiro)"],
    ["Conselho", "CFT e CRT", "CONFEA e CREA"],
    ["Lei", "13.639/2018", "6.496/1977"],
    ["Quem registra", "Técnico industrial registrado, como o de Eletrotécnica", "Profissional registrado no CREA, como o engenheiro eletricista"],
    ["Limite em instalações", "Eletrotécnica: demanda de até 800 kVA (Resolução CFT 74/2019)", "Conforme as atribuições do registro do profissional no CREA"],
    ["Taxa", "A lei fixou teto de R$ 50,00, com atualização anual pelo INPC", "Valores definidos pelo CONFEA"]
  ];
  var tabela = '<h3>Comparação lado a lado</h3><div class="cmpBox"><table class="cmp"><thead><tr>' +
    linhas[0].map(function (c) { return "<th scope=\"col\">" + c + "</th>"; }).join("") + "</tr></thead><tbody>" +
    linhas.slice(1).map(function (l) { return "<tr><th scope=\"row\">" + l[0] + "</th><td>" + l[1] + "</td><td>" + l[2] + "</td></tr>"; }).join("") +
    "</tbody></table></div>";

  window.MT_PROFISSIONAIS = [
    {
      grupo: "rt", slug: "cft-crt", codigo: "CFT / CRT", chamada: "Conselho dos Técnicos Industriais", assuntos: ["prof"], pergunta: "o que é CFT",
      objetivo: "O CFT (Conselho Federal dos Técnicos Industriais) e os CRTs (Conselhos Regionais) foram criados pela Lei 13.639/2018 para orientar, disciplinar e fiscalizar o exercício profissional dos técnicos industriais.",
      onde_aplica: "Registro profissional, emissão do TRT, acervo técnico e fiscalização de técnicos industriais e de empresas do ramo, inclusive no setor elétrico.",
      pontos: ["Antes de contratar ou assinar, confira se o registro no CRT está ativo.", "O registro e o TRT do técnico passam pelo sistema CFT/CRT, não pelo CREA.", "Para o integrador, isso define quem pode responder tecnicamente por projeto e execução dentro das atribuições do técnico."],
      url_oficial: LEI_CFT, fonte_url: "Planalto"
    },
    {
      grupo: "rt", slug: "tecnico-eletrotecnica", codigo: "Técnico em Eletrotécnica", chamada: "Atribuições e limites", assuntos: ["prof", "fv", "bt", "mt"], pergunta: "o que o técnico em eletrotécnica pode fazer",
      objetivo: "Profissional técnico industrial da área elétrica. A Resolução CFT 74/2019 detalha as atribuições, que incluem elaborar projetos e executar instalações elétricas e manutenção de redes de diversas fontes geradoras, inclusive solar fotovoltaica.",
      onde_aplica: "Projetos e execução de instalações elétricas em baixa e média tensão e de sistemas fotovoltaicos, respeitado o limite de demanda.",
      pontos: ["Limite: instalações com demanda de energia de até 800 kVA, independentemente do nível de tensão (art. 5º da Resolução CFT 74/2019).", "Em usina solar, verifique o porte do empreendimento diante desse limite e o que a distribuidora local exige no pedido de conexão.", "Há divergência entre conselhos sobre atribuições e o CFT pode ter editado atos posteriores (como a Resolução 178/2022, sobre energia renovável): confirme o texto vigente."],
      url_oficial: LEI_CFT, fonte_url: "Planalto, Lei 13.639/2018"
    },
    {
      grupo: "rt", slug: "trt", codigo: "TRT", chamada: "Termo de Responsabilidade Técnica", assuntos: ["prof", "fv"], pergunta: "o que é TRT",
      objetivo: "Documento que registra no sistema CFT/CRT quem é o responsável técnico por uma obra ou serviço de técnico industrial. É emitido pelo profissional (ou empresa responsável) registrado, no sistema eletrônico do conselho, com o pagamento da taxa.",
      onde_aplica: "Obras e serviços de técnicos industriais, como projeto, instalação e manutenção elétrica e fotovoltaica. A Lei 13.639/2018 deixa para os atos do CFT detalhar quando o termo é obrigatório ou dispensado.",
      pontos: ["Emita o TRT antes de começar o serviço e guarde a via com o contratante.", "A falta do TRT sujeita a multa de 300% sobre a taxa não paga, além de responsabilização ética e paralisação até regularizar (art. 19). Há exceção para atendimento de emergência regularizado em seguida.", "No pedido de conexão de geração distribuída, confira se a distribuidora aceita o TRT para aquele porte e que dados exige."],
      url_oficial: LEI_CFT, fonte_url: "Planalto"
    },
    {
      grupo: "rt", slug: "trt-x-art", codigo: "TRT x ART", chamada: "Qual a diferença", assuntos: ["prof"], pergunta: "o que é ART",
      objetivo: "Os dois documentos dizem quem responde tecnicamente pelo serviço. O TRT é do técnico industrial, pelo sistema CFT/CRT. A ART é da Engenharia e Agronomia, pelo sistema CONFEA/CREA.",
      onde_aplica: "Contratos de obras e serviços elétricos. A Lei 6.496/1977 sujeita à ART todo contrato, escrito ou verbal, de obras ou serviços de engenharia e agronomia. Arquitetos usam o RRT, do CAU.",
      pontos: ["Um não substitui o outro: o documento segue o conselho em que o profissional é registrado.", "Acima do limite de atribuição do técnico, o serviço precisa de profissional com atribuição para ele, normalmente um engenheiro com ART.", "Quem contrata deve pedir o documento e conferir se a atividade e o porte descritos batem com o serviço."],
      extra: tabela, url_oficial: LEI_ART, fonte_url: "Planalto, Lei da ART"
    }
  ];
})();
