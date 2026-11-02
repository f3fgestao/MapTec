# MapTec — Network da energia

Mapa do Brasil com o suporte dos fabricantes (inversores, módulos, relés, transformadores, equipamentos, EPI), Localizar empresa (BASE), cadastros de mão de obra e empresas, reclamações e planos Licenciado/Membro com Pix.

- Site: **https://www.maptec.app.br** (Cloudflare Pages, plano Free)
- Gestão: **https://www.maptec.app.br/admin** (só root, com verificação em 2 etapas)
- Banco: Supabase, tabelas `maptec_*` (nenhuma outra tabela é tocada)

## Estrutura
| Caminho | O que é |
|---|---|
| `index.html` | app público (mapa, busca, categorias, filtros, cadastros, Reclamar, termos) |
| `assinatura.html` | Minha assinatura (link pessoal com token): plano, QR Pix, histórico, cancelar |
| `admin.html` | painel do root: filas, empresas/BASE, fabricantes, etiquetas, contatos, anúncios, financeiro, LGPD, auditoria, configurações |
| `config.js` | URL do Supabase + chave pública (publishable). Nada secreto |
| `supabase/migrations/` | todo o banco (tabelas, RLS, funções) |
| `supabase/functions/` | Edge Functions `maptec-pagamentos` e `maptec-webhook` + adaptador de gateway |
| `cloudflare/maptec-cron/` | Worker diário: ping do Supabase + régua de cobrança |
| `scripts/build.mjs` | monta `dist/` só com arquivos públicos |
| `scripts/importar_base.py` | importa a BASE (`cnpj/`, fora do repositório) |
| `tests/e2e.mjs` | testes Playwright desktop 1280px + celular 390px |

## Rodar local
```bash
npm install
npm run dev          # http://localhost:8788 (aplica _headers e _redirects)
node tests/e2e.mjs   # testes de tela; --enviar envia formulários de teste
```

## Regras do projeto
Português; sem "usuário" (Leitor / Licenciado / Membro); dados de rede só como "BASE"; sem verde; "© 2026 MapTec. Todos os direitos reservados"; nenhuma menção pública a outras marcas do grupo; credenciais só em `.env` / secrets; custo fixo zero.
