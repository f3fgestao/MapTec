# Roadmap MapTec

## No ar (v2, 11/2026)
- Mapa + busca soberana (início de palavra), categorias, filtros Estado/Cidade/Segmento, Limpar, copiar número e WhatsApp
- Localizar empresa (só `status = aprovada` da BASE + cadastros publicados)
- Cadastros com aceite de termos versionado: empresa, mão de obra (conselho, certidão, NR-10 com upload), Licenciado/Membro, anunciante, pedido de serviço
- CPF/CNPJ com validação + BrasilAPI ("É esta empresa?"), CEP com ViaCEP
- Reclamar: só contra CNPJ, provas obrigatórias em armazenamento privado, bloqueio de ofensas e dados pessoais, moderação no admin (publicação desligada)
- Admin root com 2FA (TOTP): filas, empresas em lote por UF com reserva, importar BASE, fabricantes, etiquetas, contatos CSV, anúncios, financeiro, LGPD, auditoria, chaves de função
- Financeiro em sandbox (gateway simulado), pagamentos desligados em produção

## Pendente do FC
- [ ] CNPJ/razão social do responsável legal (Configurações → Responsável legal)
- [ ] E-mail contato@maptec.app.br (Email Routing da Cloudflare, depois dos nameservers)
- [ ] Escolher o gateway (ver `docs/GATEWAYS.md`) → implementar o adaptador e ligar `FEATURE_PAGAMENTOS`
- [ ] Revisão do advogado: termos, privacidade, política de moderação → ligar `FEATURE_RECLAMACOES`
- [ ] Chave do Resend (grátis) para e-mails transacionais, após o domínio estar na Cloudflare

## Fase 2
- Deu match automático (tabelas `maptec_profissionais`, `maptec_pedidos`, `maptec_matches`, `maptec_avaliacoes` já criadas)
- Login do Licenciado/Membro (Supabase Auth) ligado ao cadastro único (`maptec_pessoas.user_id`)
- Índice de Confiança MapTec (0–10) e plano "Empresa – Reputação"
- Leads → CRM Sol; app como "órgão" do Frank
- Dados de rede (BASE) por estado
