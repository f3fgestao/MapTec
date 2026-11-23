-- Mapbot v2 (21/11/2026): preços conforme maptec_produtos, Fundador = 1.000 vagas, sem "botão verde",
-- mais gatilhos e 9 perguntas novas. (Já aplicado no projeto F3F via execute_sql.)
update maptec_faq set atualizado_em=now(), resposta='Leitor: grátis (pesquisar suporte, fornecedores e empresas). Licenciado: R$ 14,90/mês ou R$ 148,95/ano. Membro: R$ 39,90/mês ou R$ 399/ano. Fundador: R$ 9,90/mês vitalício para os 1.000 primeiros. [[form:assinar|Quero assinar]]' where ordem=2;
update maptec_faq set atualizado_em=now(), resposta='Licenciado (R$ 14,90/mês ou R$ 148,95/ano) e Membro (R$ 39,90/mês ou R$ 399/ano) são os planos pagos. O Fundador é uma condição especial: R$ 9,90/mês vitalício, só para os 1.000 primeiros. [[form:assinar|Quero assinar]]' where ordem=20;
update maptec_faq set atualizado_em=now(), resposta='O atendimento é por mensagem: pelo botão de WhatsApp na página (sem ligação de voz) ou pelo e-mail contato@maptec.app.br.' where ordem=23;
-- (ordem 19, gatilhos extras e entradas 30–38: ver tabela maptec_faq; exportar com pg_dump se precisar recriar)
