-- 08/11/2026 — Empresas × Etiquetas, estados manuais dos fabricantes, robô Tira-dúvidas (FAQ) e WhatsApp de atendimento.

-- 1) Estados escolhidos à mão (chips de UF no painel). O gatilho junta: DDD dos telefones/celular + estados manuais.
alter table public.maptec_fabricantes add column if not exists ufs_manual text[] not null default '{}';

create or replace function public.maptec_fab_antes()
 returns trigger language plpgsql set search_path to '' as $$
begin
  new.ufs := (select coalesce(array_agg(distinct u order by u), '{}')
                from unnest(public.maptec_ufs(coalesce(new.telefones,'{}') || case when new.celular is null then '{}'::text[] else array[new.celular] end)
                            || coalesce(new.ufs_manual,'{}')) u
               where u ~ '^[A-Z]{2}$');
  if cardinality(new.ufs) = 0 and new.uf_sede is not null then new.ufs := array[upper(new.uf_sede)]; end if;
  new.atualizado_em := now();
  return new;
end $$;

-- 2) Empresas (fabricantes) × Etiquetas
create table if not exists public.maptec_fabricante_etiquetas (
  fabricante_id uuid not null references public.maptec_fabricantes(id) on delete cascade,
  etiqueta_id   integer not null references public.maptec_etiquetas(id) on delete cascade,
  criado_em     timestamptz not null default now(),
  primary key (fabricante_id, etiqueta_id)
);
create index if not exists maptec_fab_etq_etq on public.maptec_fabricante_etiquetas(etiqueta_id);
alter table public.maptec_fabricante_etiquetas enable row level security;

drop policy if exists maptec_fabetq_ler on public.maptec_fabricante_etiquetas;
create policy maptec_fabetq_ler on public.maptec_fabricante_etiquetas for select to anon, authenticated
  using (exists (select 1 from public.maptec_fabricantes f where f.id = fabricante_id and f.ativo)
         or (select public.maptec_eh_admin()));
drop policy if exists maptec_fabetq_admin on public.maptec_fabricante_etiquetas;
create policy maptec_fabetq_admin on public.maptec_fabricante_etiquetas for all to authenticated
  using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));

revoke all on public.maptec_fabricante_etiquetas from anon, authenticated;
grant select on public.maptec_fabricante_etiquetas to anon;
grant select, insert, update, delete on public.maptec_fabricante_etiquetas to authenticated;

-- Pré-preenche pela categoria atual de cada fabricante
insert into public.maptec_fabricante_etiquetas (fabricante_id, etiqueta_id)
select f.id, e.id
  from public.maptec_fabricantes f
  join (values ('inversores','Inversores'), ('modulos','Módulos solares'), ('reles','Relés e proteção'),
               ('transformadores','Transformadores'), ('equipamentos','Instrumentos de medição'),
               ('ferramentas','Instrumentos de medição'), ('epi','EPI'),
               ('fios_cabos','Cabos e materiais elétricos'), ('cursos','Cursos e treinamentos')) m(seg, etq)
    on m.seg = f.segmento
  join public.maptec_etiquetas e on e.nome = m.etq
on conflict do nothing;

-- 3) Robô Tira-dúvidas (respostas por regras, sem IA)
create table if not exists public.maptec_faq (
  id         serial primary key,
  ordem      integer not null default 0,
  pergunta   text not null check (length(pergunta) between 2 and 160),
  gatilhos   text not null default '',   -- palavras-chave separadas por vírgula
  resposta   text not null check (length(resposta) between 2 and 3000),
  ativo      boolean not null default true,
  atualizado_em timestamptz not null default now()
);
alter table public.maptec_faq enable row level security;
drop policy if exists maptec_faq_ler on public.maptec_faq;
create policy maptec_faq_ler on public.maptec_faq for select to anon, authenticated
  using (ativo or (select public.maptec_eh_admin()));
drop policy if exists maptec_faq_admin on public.maptec_faq;
create policy maptec_faq_admin on public.maptec_faq for all to authenticated
  using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
revoke all on public.maptec_faq from anon, authenticated;
grant select on public.maptec_faq to anon;
grant select, insert, update, delete on public.maptec_faq to authenticated;
grant usage on sequence public.maptec_faq_id_seq to authenticated;

insert into public.maptec_faq (ordem, pergunta, gatilhos, resposta)
select * from (values
 (1, 'Como funciona o MapTec?', 'como funciona,o que e o maptec,maptec,serve,usar,funciona',
  'O MapTec é o network da energia: um mapa do Brasil com os contatos de suporte de fabricantes (inversores, módulos, relés, transformadores, equipamentos, EPI, cabos e cursos) e empresas do setor elétrico. Pesquise pelo nome, escolha a categoria ou toque no estado do mapa. Pesquisar é grátis.'),
 (2, 'Quanto custa?', 'preco,precos,valor,valores,custa,quanto,plano,planos,assinatura,mensalidade,gratis,licenciado,membro,fundador',
  'Leitor: grátis (pesquisar suporte, fornecedores e empresas). Licenciado: R$ 19,90/mês ou R$ 199/ano. Membro: R$ 39,90/mês ou R$ 399/ano. Fundador: R$ 9,90/mês vitalício para os 50 primeiros. Todos os planos pagos têm 30 dias grátis. [[form:assinar|Quero ser Licenciado ou Membro]]'),
 (3, 'O que é o Deu match?', 'match,deu match,disponivel,servico,tecnico,contratar,pedido',
  'No Deu match, quem precisa de um serviço publica o pedido e quem está disponível se marca. Se os requisitos batem (formação, NRs, experiência, raio e data), deu match. É para Licenciados e Membros. [[form:disp|Cadastrar mão de obra]]'),
 (4, 'Como me cadastro e ganho o selo?', 'cadastro,cadastrar,selo,documento,documentos,verificado,certidao,crea,cft,cau,empresa',
  'Toque em "Sou mão de obra" ou "Sou empresa ou fornecedor" e preencha o cadastro. O selo "Documentos verificados" aparece depois que conferimos o registro no conselho (CFT, CREA ou CAU) e os certificados das NRs. [[form:empresa|Cadastrar minha empresa]]'),
 (5, 'E meus dados (LGPD)?', 'lgpd,dados,privacidade,apagar,excluir,titular,meus dados',
  'Seguimos a LGPD, conforme o item 7 dos Termos de uso: usamos só o necessário e você pode pedir acesso, correção ou exclusão dos seus dados pelo e-mail contato@maptec.app.br. [[termos|Ver os Termos]]'),
 (6, 'Quero sugerir um contato', 'sugerir,sugestao,contato,numero,telefone,errado,corrigir,correcao,falta,atualizar',
  'Conhece um suporte que falta ou um número que mudou? Mande por aqui; a atualização entra depois de conferida. [[form:sug|Sugerir contato]]'),
 (7, 'Quero fazer uma reclamação', 'reclamar,reclamacao,problema,golpe,denuncia,queixa',
  'Teve problema com empresa ou profissional do setor elétrico? Registre a reclamação: ela passa por moderação e a empresa tem prazo para responder. [[form:reclamar|Registrar reclamação]]'),
 (8, 'O MapTec intermedeia pagamentos?', 'pagamento,pagar,intermedia,intermedeia,garantia,contratacao,responsabilidade,cobranca',
  'Não. O MapTec não intermedeia pagamentos nem se responsabiliza pela contratação entre cliente e empresa ou entre cliente e técnico. As partes negociam direto, de comum acordo e por sua conta e risco.')
) v(ordem, pergunta, gatilhos, resposta)
where not exists (select 1 from public.maptec_faq);

-- 4) WhatsApp de atendimento (público; vazio = botão some)
insert into public.maptec_config (chave, valor, publico) values ('whatsapp_atendimento', '""'::jsonb, true)
on conflict (chave) do nothing;

-- Auditoria igual às demais tabelas do painel
drop trigger if exists maptec_faq_audita on public.maptec_faq;
create trigger maptec_faq_audita after insert or update or delete on public.maptec_faq
  for each row execute function public.maptec_audita_trg();
