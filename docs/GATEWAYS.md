# Comparativo de gateways Pix — MapTec (pesquisado em 02/11/2026)

Regra do FC: custo fixo zero (sem mensalidade, sem adesão); só tarifa por Pix recebido, a menor possível.
Todos exigem conta PJ no CNPJ do responsável legal (pendente). Pix Automático exige CNPJ ativo há ≥ 6 meses (regra do Banco Central).

| | **Asaas** | **Efí (ex-Gerencianet)** | **Inter Empresas (API Pix de banco PJ)** |
|---|---|---|---|
| Mensalidade / adesão | Não | Não | Não |
| Pix Automático (mensal) | Sim, na API desde jan/2026; sem custo extra além da tarifa Pix | Sim; tabela oficial: **R$ 3,50 por Pix Automático liquidado** (negociável por volume) | Sim; tarifa divulgada no lançamento: **R$ 0,50 por Pix liquidado** (confirmar a tabela atual) |
| Pix com QR dinâmico (anual/avulso) | Tarifa por cobrança recebida: R$ 0,99 nos 3 primeiros meses, depois R$ 1,99 (padrão; o contrato da conta prevalece) | **1,19%** por Pix recebido via API (a franquia grátis não vale para chave ligada à API/webhook) | Recebimento por chave costuma ser grátis para PJ; Pix Cob (QR dinâmico) via API pode ter tarifa: confirmar |
| Webhook | Sim (token no cabeçalho) | Sim (mTLS + URL pública) | Sim (mTLS, certificado da conta) |
| Sandbox | Sim | Sim (homologação) | Sim |
| NFS-e integrada | **Sim** (emissão ligada à cobrança; tarifa por nota não encontrada) | Não encontrei | Não |
| Cartão/boleto (opcional) | Sim | Sim | Boleto sim |
| Custo estimado: 100 Licenciados mensais (R$ 19,90) | ~R$ 199/mês (R$ 1,99 × 100), ou menos conforme o contrato | R$ 350/mês (R$ 3,50 × 100) | **~R$ 50/mês** (R$ 0,50 × 100) |

## Leitura rápida
- **Menor tarifa no Pix Automático:** Inter (R$ 0,50). Mas é integração "crua" com o Bacen (mTLS, certificado) e **sem NFS-e**: a nota sai pelo Emissor Nacional / contador.
- **Mais completo (menos trabalho):** Asaas: Pix Automático + QR dinâmico + webhook simples + **NFS-e automática**. A tarifa é maior que a do Inter.
- **Efí:** a mais cara para mensalidades pequenas (R$ 3,50 sobre R$ 19,90 = 17,6%) e 1,19% no QR dinâmico.

**Sugestão:** Inter, se a prioridade for a menor tarifa (NFS-e pelo emissor gratuito); Asaas, se quiser NFS-e automática e menos manutenção. A decisão é do FC.
O código já está pronto para receber qualquer um: basta implementar o adaptador em `supabase/functions/_shared/gateway.ts` e colocar as chaves nos secrets das Edge Functions.

## Fontes
- Asaas: [Liberação pública do Pix Automático](https://docs.asaas.com/changelog/libera%C3%A7%C3%A3o-p%C3%BAblica-do-pix-autom%C3%A1tico) · [Pix Automático no Asaas](https://blog.asaas.com/release/pix-automatico/) · [Taxas para receber via Pix](https://central.ajuda.asaas.com/hc/pt-br/articles/32040230167067-Quais-s%C3%A3o-as-taxas-para-receber-via-Pix) · [Taxas Asaas](https://blog.asaas.com/taxas-asaas/) · [Notas fiscais (docs)](https://docs.asaas.com/docs/notas-fiscais-2.md)
- Efí: [Tarifas](https://sejaefi.com.br/tarifas) · [Pix Automático](https://sejaefi.com.br/efi-pay/pix-automatico) · [Taxa do Pix para empresas 2026](https://sejaefi.com.br/blog/qual-custo-do-pix)
- Inter: [Pix Automático Inter Empresas](https://inter.co/empresas/pix-automatico/) · [API Pix Automático](https://developers.inter.co/references/pix-automatico) · [Tarifa R$ 0,50 (Monitor Mercantil)](https://monitormercantil.com.br/pix-automatico-inter-aposta-em-taxa-mais-competitiva-do-mercado/) · [Inter cobra Pix PJ? (Wise)](https://wise.com/br/blog/banco-inter-cobra-pix-pj)

Observação: as páginas dos próprios gateways divergem em alguns valores; confirme a tabela vigente na abertura da conta.
