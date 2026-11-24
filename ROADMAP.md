# Roadmap MapTec

## No ar (v2, 11/2026)
- Mapa + busca soberana (início de palavra), categorias, filtros Estado/Cidade/Segmento, Limpar, copiar número e WhatsApp
- Localizar empresa (só `status = aprovada` da BASE + cadastros publicados)
- Cadastros com aceite de termos versionado: empresa, mão de obra (conselho, certidão, NR-10 com upload), Licenciado/Membro, anunciante, pedido de serviço
- CPF/CNPJ com validação + BrasilAPI ("É esta empresa?"), CEP com ViaCEP
- Reclamar: só contra CNPJ, provas obrigatórias em armazenamento privado, bloqueio de ofensas e dados pessoais, moderação no admin (publicação desligada)
- Admin root com 2FA (TOTP): filas, empresas em lote por UF com reserva, importar BASE, fabricantes, etiquetas, contatos CSV, anúncios, financeiro, LGPD, auditoria, chaves de função
- Financeiro em sandbox (gateway simulado), pagamentos desligados em produção
- 21/11: busca livre e flexível (sem acento, vários termos), home com BUSCO / DEU MATCH / OFEREÇO, CONTRATA-SE em destaque
- 21/11: aprovação cria profissional/pedido de verdade; cadastro de profissional enxuto (registro opcional = Profissional Qualificado na busca)
- 21/11: admin com Monitor (quem pediu para entrar, entrou, perguntou ao Mapbot, quer pagar) e "Editar dados" (convites, empresas, fabricantes, profissionais, pedidos, vagas)

## Pendente do FC
- [ ] CNPJ/razão social do responsável legal (Configurações → Responsável legal)
- [ ] E-mail contato@maptec.com.br (Email Routing da Cloudflare, depois dos nameservers do .com.br)
- [x] Gateway escolhido: InfinitePay (adaptador pronto, 21/11) → falta testar cobrança de R$ 1,00 e ligar `FEATURE_PAGAMENTOS`
- [ ] Revisão do advogado: termos, privacidade, política de moderação → ligar `FEATURE_RECLAMACOES`
- [ ] Chave do Resend (grátis) para e-mails transacionais, após o domínio estar na Cloudflare

## Backup (a fazer)
- [ ] Backup automático diário do banco (Supabase) — dump do schema `public` + `auth` guardado fora do Supabase (ex.: pcserver f3f-node01 e/ou nuvem), com retenção de 30 dias
- [ ] Backup dos arquivos privados (bucket `maptec-privado`: documentos e provas)
- [ ] Backup do código: repositório no GitHub sempre com push depois de cada deploy
- [ ] Teste de restauração mensal (restaurar num projeto de teste e conferir)
- [ ] Alerta no resumo agendado quando o backup falhar

## Fase 2
- Deu match automático (tabelas `maptec_profissionais`, `maptec_pedidos`, `maptec_matches`, `maptec_avaliacoes` já criadas)
- Login do Licenciado/Membro (Supabase Auth) ligado ao cadastro único (`maptec_pessoas.user_id`)
- Índice de Confiança MapTec (0–10) e plano "Empresa – Reputação"
- Leads → CRM Sol; app como "órgão" do Frank
- Dados de rede (BASE) por estado
