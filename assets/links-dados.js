/* MapTec — Links rápidos do setor elétrico.
   Só endereços oficiais (conselhos, órgãos e distribuidoras). Para conferir se todos respondem:
   node scripts/conferir_links.mjs
   Ao mudar um endereço, atualize a data abaixo. */
(function (raiz) {
  "use strict";
  var S = "https://corporativo.sinceti.net.br/app/view/sight/externo.php?form=";
  var UF = { AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco", PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina", SP: "São Paulo", SE: "Sergipe", TO: "Tocantins" };

  function l(nome, url, nota, ufs) { return { nome: nome, url: url, nota: nota || "", ufs: ufs ? ufs.split(" ") : [] }; }

  var crea = {
    AC: "https://creaac.org.br/", AL: "https://www.crea-al.org.br/", AP: "https://creaap.org.br/", AM: "https://crea-am.org.br/", BA: "https://www.creaba.org.br/",
    CE: "https://www.creace.org.br/", DF: "https://www.creadf.org.br/", ES: "https://portal.creaes.org.br/", GO: "https://www.creago.org.br/", MA: "https://www.creama.org.br/",
    MT: "https://www.crea-mt.org.br/portal/", MS: "https://creams.org.br/", MG: "https://www.crea-mg.org.br/", PA: "https://creapa.org.br/", PB: "https://creapb.org.br/",
    PR: "https://www.crea-pr.org.br/", PE: "https://www.creape.org.br/", PI: "https://crea-pi.org.br/", RJ: "https://www.crea-rj.org.br/", RN: "https://www.crea-rn.org.br/",
    RS: "https://www.crea-rs.org.br/", RO: "https://www.crearo.org.br/", RR: "https://www.crearr.org.br/", SC: "https://portal.crea-sc.org.br/", SP: "https://www.creasp.org.br/",
    SE: "https://crea-se.org.br/", TO: "https://crea-to.org.br/"
  };

  var SECOES = [
    { id: "art-trt", nome: "ART / TRT", itens: [
      l("Emitir TRT (SINCETI)", "https://servicos.sinceti.net.br/", "Login do técnico industrial"),
      l("Validar um TRT", S + "ConsultarArt", "Confira se o termo é verdadeiro"),
      l("Validar certidão do CFT/CRT", S + "ConsultarCertidaoSimples"),
      l("Consultar profissional ou empresa (técnicos)", S + "PesquisarProfissionalEmpresa"),
      l("ART: como funciona (CONFEA)", "https://www.confea.org.br/servicos-prestados/anotacao-de-responsabilidade-tecnica-art", "A emissão é no CREA do seu estado")
    ] },
    { id: "crea", nome: "CREA", itens: [
      l("CONFEA", "https://www.confea.org.br/", "Conselho Federal de Engenharia e Agronomia")
    ].concat(Object.keys(UF).map(function (u) { return l("CREA-" + u, crea[u], UF[u], u); })).concat([
      l("CAU/BR", "https://caubr.gov.br/", "Arquitetos (RRT)")
    ]) },
    { id: "cft", nome: "CFT / CRT", itens: [
      l("CFT", "https://cft.org.br/", "Conselho Federal dos Técnicos Industriais"),
      l("Resoluções do CFT", "https://cft.org.br/resolucoes/", "Atribuições e regras vigentes"),
      l("Registro de técnico", S + "CadastrarProfissional"),
      l("Registro de empresa", S + "CadastrarEmpresa"),
      l("Contatos do CFT e dos CRTs", "https://cft.org.br/contato/"),
      l("CRT-01", "https://crt01.gov.br/", "DF, GO e TO", "DF GO TO"),
      l("CRT-02", "https://crt02.gov.br/", "CE, MA e PI", "CE MA PI"),
      l("CRT-03", "https://crt03.gov.br/", "PB e PE", "PB PE"),
      l("CRT-05", "https://crt05.org.br/", "MT e MS", "MT MS"),
      l("CRT-06", "https://crt06.org.br/", "AC, AM, RO e RR", "AC AM RO RR"),
      l("CRT-07", "https://crt07.org.br/", "PA e AP", "PA AP"),
      l("CRT-08", "https://www.crt08.org.br/", "AL e SE", "AL SE"),
      l("CRT-BA", "https://crtba.org.br/", "Bahia", "BA"),
      l("CRT-ES", "https://www.crtes.gov.br/", "Espírito Santo", "ES"),
      l("CRT-MG", "https://crtmg.gov.br/", "Minas Gerais", "MG"),
      l("CRT-PR", "https://crtpr.org.br/", "Paraná", "PR"),
      l("CRT-RJ", "https://crtrj.gov.br/", "Rio de Janeiro", "RJ"),
      l("CRT-RN", "https://crtrn.org.br/", "Rio Grande do Norte", "RN"),
      l("CRT-RS", "https://www.crtrs.org.br/", "Rio Grande do Sul", "RS"),
      l("CRT-SC", "https://crtsc.org.br/", "Santa Catarina", "SC"),
      l("CRT-SP", "https://crtsp.gov.br/", "São Paulo", "SP")
    ] },
    { id: "distribuidoras", nome: "Distribuidoras", itens: [
      l("Neoenergia Coelba", "https://www.neoenergia.com/web/bahia", "BA", "BA"),
      l("Neoenergia Pernambuco", "https://www.neoenergia.com/web/pernambuco", "PE", "PE"),
      l("Neoenergia Cosern", "https://www.neoenergia.com/web/rn", "RN", "RN"),
      l("Neoenergia Elektro", "https://www.neoenergia.com/web/sp", "SP (e parte de MS)", "SP MS"),
      l("Neoenergia Brasília", "https://www.neoenergia.com/web/brasilia", "DF", "DF"),
      l("Equatorial Goiás", "https://go.equatorialenergia.com.br/", "GO", "GO"),
      l("Equatorial Pará", "https://pa.equatorialenergia.com.br/", "PA", "PA"),
      l("Equatorial Maranhão", "https://ma.equatorialenergia.com.br/", "MA", "MA"),
      l("Equatorial Piauí", "https://pi.equatorialenergia.com.br/", "PI", "PI"),
      l("Equatorial Alagoas", "https://al.equatorialenergia.com.br/", "AL", "AL"),
      l("Equatorial Amapá (CEA)", "https://ap.equatorialenergia.com.br/", "AP", "AP"),
      l("CEEE Equatorial", "https://ceee.equatorialenergia.com.br/", "RS", "RS"),
      l("Energisa", "https://www.energisa.com.br/", "AC, MG, MS, MT, PB, RJ, RO, SE, SP, TO e PR", "AC MG MS MT PB RJ RO SE SP TO PR"),
      l("Enel", "https://www.enel.com.br/", "CE, RJ e SP", "CE RJ SP"),
      l("CPFL (Paulista, Piratininga, Santa Cruz) e RGE", "https://www.cpfl.com.br/", "SP, RS e parte do PR e MG", "SP RS PR MG"),
      l("EDP", "https://www.edp.com.br/", "ES e SP", "ES SP"),
      l("Cemig", "https://www.cemig.com.br/", "MG", "MG"),
      l("Copel", "https://www.copel.com/site/", "PR", "PR"),
      l("Cocel", "https://www.cocel.com.br/", "Campo Largo (PR)", "PR"),
      l("Celesc", "https://www.celesc.com.br/", "SC", "SC"),
      l("Cooperaliança", "https://www.cooperalianca.com.br/", "Içara e região (SC)", "SC"),
      l("DCELT", "https://www.dcelt.com.br/", "Oeste de SC", "SC"),
      l("Light", "https://www.light.com.br/", "RJ", "RJ"),
      l("Demei", "https://www.demei.com.br/", "Ijuí (RS)", "RS"),
      l("Eletrocar", "https://www.eletrocar.com.br/", "Carazinho e região (RS)", "RS"),
      l("Hidropan", "https://www.hidropan.com.br/", "Panambi e região (RS)", "RS"),
      l("Âmbar Energia Amazonas", "https://website.ambarenergia-am.com.br/", "AM", "AM"),
      l("Âmbar Energia Roraima", "https://www.ambarenergia-rr.com.br/", "RR", "RR"),
      l("Sulgipe", "https://www.sulgipe.com.br/", "Sul de SE e parte da BA", "SE BA"),
      l("Chesp", "https://chesp.com.br/", "Região de Ceres (GO)", "GO"),
      l("ANEEL: distribuição", "https://www.gov.br/aneel/pt-br/assuntos/distribuicao", "Para conferir outras permissionárias e cooperativas")
    ] },
    { id: "orgaos", nome: "Órgãos e normas", itens: [
      l("ANEEL", "https://www.gov.br/aneel/pt-br", "Agência Nacional de Energia Elétrica"),
      l("ANEEL: geração distribuída", "https://www.gov.br/aneel/pt-br/assuntos/geracao-distribuida"),
      l("PRODIST", "https://www.gov.br/aneel/pt-br/centrais-de-conteudos/procedimentos-regulatorios/prodist"),
      l("ONS", "https://www.ons.org.br/", "Operador Nacional do Sistema"),
      l("CCEE", "https://www.ccee.org.br/", "Comercialização de energia"),
      l("EPE", "https://www.epe.gov.br/pt", "Pesquisa energética"),
      l("MME", "https://www.gov.br/mme/pt-br", "Ministério de Minas e Energia"),
      l("Inmetro", "https://www.gov.br/inmetro/pt-br"),
      l("ABNT Catálogo", "https://www.abntcatalogo.com.br/", "Compra de normas técnicas"),
      l("Normas Regulamentadoras (NR)", "https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/seguranca-e-saude-no-trabalho/ctpp-nrs/normas-regulamentadoras-nrs", "Texto oficial")
    ] }
  ];

  /* atalhos que aparecem dentro dos tópicos de /normas (por slug) */
  var acha = function (secao, nome) { return SECOES.filter(function (s) { return s.id === secao; })[0].itens.filter(function (i) { return i.nome === nome; })[0]; };
  var aqui = function (nome, ancora) { return { nome: nome, url: "/links#" + ancora }; };
  var CREAS = aqui("Meu CREA", "crea"), CRTS = aqui("Meu CRT", "cft"), DIST = aqui("Distribuidoras por estado", "distribuidoras");
  var TOPICOS = {
    "cft-crt": [acha("cft", "CFT"), CRTS, acha("cft", "Registro de técnico"), acha("cft", "Registro de empresa"), acha("cft", "Contatos do CFT e dos CRTs")],
    "tecnico-eletrotecnica": [acha("cft", "Resoluções do CFT"), acha("cft", "Registro de técnico"), acha("art-trt", "Consultar profissional ou empresa (técnicos)"), CRTS, DIST],
    "trt": [acha("art-trt", "Emitir TRT (SINCETI)"), acha("art-trt", "Validar um TRT"), acha("art-trt", "Validar certidão do CFT/CRT"), CRTS],
    "trt-x-art": [acha("art-trt", "Emitir TRT (SINCETI)"), acha("art-trt", "Validar um TRT"), acha("art-trt", "ART: como funciona (CONFEA)"), CREAS, CRTS],
    "lei-5-194": [acha("crea", "CONFEA"), CREAS],
    "lei-6-496": [acha("art-trt", "ART: como funciona (CONFEA)"), CREAS],
    "lei-14-300": [acha("orgaos", "ANEEL: geração distribuída"), DIST],
    "ren-1-000": [acha("orgaos", "ANEEL"), DIST],
    "ren-1-059": [acha("orgaos", "ANEEL: geração distribuída"), DIST],
    "prodist-modulo-3": [acha("orgaos", "PRODIST"), DIST],
    "portaria-inmetro-140": [acha("orgaos", "Inmetro")]
  };

  raiz.MT_LINKS = { conferido: "05/12/2026", uf: UF, secoes: SECOES, topicos: TOPICOS };
})(typeof window !== "undefined" ? window : globalThis);
