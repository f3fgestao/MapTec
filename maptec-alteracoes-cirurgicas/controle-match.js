// =====================================================================
// CONTROLE DE ESTADO DO BOTÃO "DEU MATCH" (MAPTEC)
// =====================================================================

function atualizarEstadoDeuMatch(encontrouMatch) {
  const btnMatch = document.getElementById('btnDeuMatch');
  if (!btnMatch) return;

  if (encontrouMatch) {
    // Ativa as duas mãozinhas se apertando (verde)
    btnMatch.classList.add('is-matched');
    btnMatch.title = 'Deu Match! Conexão encontrada';
  } else {
    // Volta para as duas peças de quebra-cabeça tentando encaixar
    btnMatch.classList.remove('is-matched');
    btnMatch.title = 'Buscando match...';
  }
}

// Exemplos de chamada no seu fluxo atual:
// atualizarEstadoDeuMatch(true);  -> Quando der match
// atualizarEstadoDeuMatch(false); -> Enquanto estiver buscando
