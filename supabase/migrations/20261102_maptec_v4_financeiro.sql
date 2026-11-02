-- MapTec v4 (02/11/2026): financeiro, cobrança por Pix (seção 18).
-- Status de pagamento só muda pelo webhook (Edge Function com service_role) ou pelo root com 2FA.
-- Guardamos só ID, valor, status e datas do gateway: nenhum dado bancário ou de cartão.

create table if not exists public.maptec_produtos(
  id text primary key, nome text not null, preco numeric(10,2) not null,
  periodo text not null check (periodo in ('mensal','anual','avulso')),
  perfil text check (perfil in ('licenciado','membro')), fundador boolean not null default false,
  ativo boolean not null default true, ordem int not null default 0);
insert into public.maptec_produtos(id, nome, preco, periodo, perfil, fundador, ativo, ordem) values
  ('licenciado_mensal','Licenciado — mensal',19.90,'mensal','licenciado',false,true,1),
  ('licenciado_anual','Licenciado — anual',199.00,'anual','licenciado',false,true,2),
  ('membro_mensal','Membro — mensal',39.90,'mensal','membro',false,true,3),
  ('membro_anual','Membro — anual',399.00,'anual','membro',false,true,4),
  ('fundador_mensal','Fundador — mensal vitalício',9.90,'mensal','licenciado',true,true,5),
  ('anuncio','Anúncio (banner)',0,'avulso',null,false,true,6),
  ('reputacao','Empresa – Reputação',0,'mensal',null,false,false,7)
on conflict (id) do nothing;
insert into public.maptec_config(chave, valor, publico) values
  ('trial_dias','30',true), ('fundador_limite','50',true), ('carencia_dias','7',false),
  ('qr_minutos','30',false), ('indicacao_meta','3',true)
on conflict (chave) do nothing;

create table if not exists public.maptec_cupons(
  id uuid primary key default gen_random_uuid(), codigo text not null unique,
  tipo text not null check (tipo in ('pct','meses')), valor numeric not null check (valor > 0),
  validade date, limite int, usos int not null default 0, ativo boolean not null default true,
  criado_em timestamptz not null default now());

create table if not exists public.maptec_assinaturas(
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid not null references public.maptec_pessoas(id) on delete restrict,
  produto_id text not null references public.maptec_produtos(id),
  status text not null default 'interesse' check (status in ('interesse','aguardando_pagamento','trial','ativa','inadimplente','cancelada','expirada')),
  valor numeric(10,2) not null, cupom_id uuid references public.maptec_cupons(id), meses_gratis int not null default 0,
  fundador boolean not null default false,
  trial_fim date, periodo_fim date, dia_cobranca int,
  cancelar_no_fim boolean not null default false, cancelada_em timestamptz, motivo_cancelamento text,
  reembolso_solicitado boolean not null default false,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
create index if not exists maptec_ass_pessoa on public.maptec_assinaturas(pessoa_id);

create table if not exists public.maptec_autorizacoes_pix(
  id uuid primary key default gen_random_uuid(),
  assinatura_id uuid not null references public.maptec_assinaturas(id) on delete cascade,
  provedor text not null, gateway_id text, qr_payload text,
  status text not null default 'aguardando' check (status in ('aguardando','aprovada','recusada','cancelada','expirada')),
  valor numeric(10,2) not null, dia_cobranca int, expira_em timestamptz,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  unique (provedor, gateway_id));

create table if not exists public.maptec_cobrancas(
  id uuid primary key default gen_random_uuid(),
  pessoa_id uuid references public.maptec_pessoas(id) on delete restrict,
  assinatura_id uuid references public.maptec_assinaturas(id) on delete set null,
  produto_id text references public.maptec_produtos(id), descricao text not null,
  tipo text not null default 'imediata' check (tipo in ('imediata','vencimento','recorrente')),
  valor numeric(10,2) not null check (valor > 0), taxa_gateway numeric(10,2) not null default 0,
  status text not null default 'pendente' check (status in ('pendente','paga','vencida','cancelada','estornada')),
  vencimento date, expira_em timestamptz,
  provedor text, gateway_id text, txid text, qr_payload text,
  pago_em timestamptz, baixa_manual boolean not null default false, baixa_motivo text, comprovante text,
  estorno_motivo text, estornado_em timestamptz, uf text,
  criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now(),
  unique (provedor, gateway_id));
create index if not exists maptec_cob_status on public.maptec_cobrancas(status, vencimento);

create table if not exists public.maptec_eventos_pagamento(
  id bigint generated always as identity primary key,
  provedor text not null, evento_id text not null, tipo text, referencia text,
  payload jsonb not null, assinatura_valida boolean not null, resultado text,
  recebido_em timestamptz not null default now(), unique (provedor, evento_id));

create table if not exists public.maptec_lancamentos(
  id uuid primary key default gen_random_uuid(), data date not null default current_date,
  tipo text not null check (tipo in ('despesa','receita')),
  categoria text not null check (categoria in ('hospedagem','dominio','divulgacao','advogado','contador','gateway','outros')),
  descricao text, valor numeric(10,2) not null check (valor > 0),
  criado_por uuid, criado_em timestamptz not null default now());

create table if not exists public.maptec_notas_fiscais(
  id uuid primary key default gen_random_uuid(), cobranca_id uuid references public.maptec_cobrancas(id) on delete set null,
  numero text, status text not null default 'pendente' check (status in ('pendente','emitida','erro','cancelada')),
  url text, emitida_em timestamptz, criado_em timestamptz not null default now());

create table if not exists public.maptec_regua(
  etapa text primary key, dias int not null, assunto text not null, texto text not null, ativo boolean not null default true);
insert into public.maptec_regua(etapa, dias, assunto, texto) values
  ('D-3',-3,'Sua mensalidade MapTec vence em 3 dias','Olá, {nome}! Sua cobrança de {valor} vence em {vencimento}. Pague pelo Pix copia e cola: {pix}'),
  ('D0',0,'Sua mensalidade MapTec vence hoje','Olá, {nome}! Sua cobrança de {valor} vence hoje. Pix copia e cola: {pix}'),
  ('D+3',3,'Sua mensalidade MapTec está em atraso','Olá, {nome}! A cobrança de {valor} venceu em {vencimento}. Regularize para não perder os benefícios: {pix}'),
  ('D+7',7,'Último aviso: seu plano MapTec será rebaixado','Olá, {nome}! A cobrança de {valor} segue em aberto. Sem o pagamento, seu perfil volta para Leitor (seus dados ficam guardados). Pix: {pix}')
on conflict (etapa) do nothing;

create table if not exists public.maptec_lembretes(
  id bigint generated always as identity primary key, cobranca_id uuid not null references public.maptec_cobrancas(id) on delete cascade,
  etapa text not null, enviado_em timestamptz not null default now(), unique (cobranca_id, etapa));

create table if not exists public.maptec_emails(
  id bigint generated always as identity primary key, para text not null, assunto text not null, corpo text not null,
  status text not null default 'fila' check (status in ('fila','enviado','erro')), tentativas int not null default 0,
  erro text, criado_em timestamptz not null default now(), enviado_em timestamptz);

-- RLS: root vê tudo; cada pessoa logada vê só o que é seu; ninguém altera status pelo front.
do $$ declare t text; begin
  foreach t in array array['maptec_produtos','maptec_cupons','maptec_assinaturas','maptec_autorizacoes_pix','maptec_cobrancas',
    'maptec_eventos_pagamento','maptec_lancamentos','maptec_notas_fiscais','maptec_regua','maptec_lembretes','maptec_emails'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.maptec_eh_admin()))', t||'_root_ler', t);
  end loop;
end $$;
create policy maptec_produtos_pub on public.maptec_produtos for select to anon, authenticated using (ativo);
create policy maptec_produtos_root on public.maptec_produtos for update to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_cupons_root on public.maptec_cupons for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_lanc_root on public.maptec_lancamentos for all to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_regua_root on public.maptec_regua for update to authenticated using ((select public.maptec_eh_admin())) with check ((select public.maptec_eh_admin()));
create policy maptec_ass_propria on public.maptec_assinaturas for select to authenticated
  using (pessoa_id in (select id from public.maptec_pessoas where user_id = (select auth.uid())));
create policy maptec_cob_propria on public.maptec_cobrancas for select to authenticated
  using (pessoa_id in (select id from public.maptec_pessoas where user_id = (select auth.uid())));
do $$ declare t text; begin
  foreach t in array array['maptec_produtos','maptec_cupons','maptec_lancamentos','maptec_regua','maptec_config','maptec_etiquetas','maptec_anuncios'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row when (auth.uid() is not null) execute function public.maptec_audita_trg()', t||'_audita', t);
  end loop;
end $$;

-- ===== Lógica de pagamento (no banco, testável, chamada pelas Edge Functions) =====
create or replace function public.maptec_fin_cfg(p text) returns jsonb
language sql stable security definer set search_path to '' as $$ select valor from public.maptec_config where chave = p $$;
revoke all on function public.maptec_fin_cfg(text) from public, anon, authenticated;

create or replace function public.maptec_fin_email(p_pessoa uuid, p_assunto text, p_texto text)
returns void language sql security definer set search_path to '' as $$
  insert into public.maptec_emails(para, assunto, corpo)
  select email, p_assunto, p_texto from public.maptec_pessoas where id = p_pessoa and email is not null
$$;
revoke all on function public.maptec_fin_email(uuid,text,text) from public, anon, authenticated;

-- Contratar plano (público). Registra cadastro único + assinatura. Com pagamentos desligados, vira só interesse.
create or replace function public.maptec_assinar(p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_cad text; v_pes public.maptec_pessoas; v_prod public.maptec_produtos; v_cup public.maptec_cupons;
  v_valor numeric; v_meses int := 0; v_ass uuid; v_status text; v_trial int := (public.maptec_fin_cfg('trial_dias'))::text::int;
  v_doc text := regexp_replace(coalesce(p_dados->>'documento',''), '\D', '', 'g');
  v_pag boolean := coalesce((public.maptec_fin_cfg('FEATURE_PAGAMENTOS'))::text::boolean, false) or auth.role() = 'service_role';
begin
  if coalesce(p_dados->>'site','') <> '' then return '{"ok":true}'; end if;
  select * into v_prod from public.maptec_produtos where id = p_dados->>'produto' and ativo and perfil is not null;
  if not found then raise exception 'Plano inválido' using errcode='22023'; end if;
  if v_prod.fundador and (select count(*) from public.maptec_assinaturas where fundador and status in ('trial','ativa','aguardando_pagamento'))
       >= (public.maptec_fin_cfg('fundador_limite'))::text::int then
    raise exception 'As 50 vagas de Fundador já foram preenchidas' using errcode='P0001'; end if;
  v_cad := public.maptec_cadastrar('plano', p_dados);
  select * into v_pes from public.maptec_pessoas where documento = v_doc;
  if not found then raise exception 'Cadastro não concluído' using errcode='22023'; end if;
  if exists (select 1 from public.maptec_assinaturas where pessoa_id = v_pes.id and status in ('trial','ativa','aguardando_pagamento')) then
    raise exception 'Já existe um plano ativo para este CPF/CNPJ. Veja em Minha assinatura.' using errcode='P0001'; end if;
  if coalesce(p_dados->>'indicacao','') <> '' and v_pes.indicado_por is null then
    update public.maptec_pessoas set indicado_por = (select id from public.maptec_pessoas where codigo_indicacao = upper(p_dados->>'indicacao') and id <> v_pes.id)
    where id = v_pes.id;
  end if;
  v_valor := v_prod.preco;
  if coalesce(p_dados->>'cupom','') <> '' then
    select * into v_cup from public.maptec_cupons where codigo = upper(trim(p_dados->>'cupom')) and ativo
      and (validade is null or validade >= current_date) and (limite is null or usos < limite) for update;
    if not found then raise exception 'Cupom inválido ou esgotado' using errcode='22023'; end if;
    if v_prod.fundador then raise exception 'Cupom não vale para o plano Fundador' using errcode='22023'; end if;
    if v_cup.tipo = 'pct' then v_valor := round(v_valor * (100 - least(v_cup.valor,100)) / 100, 2); else v_meses := v_cup.valor::int; end if;
    update public.maptec_cupons set usos = usos + 1 where id = v_cup.id;
  end if;
  v_status := case when v_pag then 'aguardando_pagamento' else 'interesse' end;
  insert into public.maptec_assinaturas(pessoa_id, produto_id, status, valor, cupom_id, meses_gratis, fundador, trial_fim, dia_cobranca)
  values (v_pes.id, v_prod.id, v_status, v_valor, v_cup.id, v_meses, v_prod.fundador,
          case when v_prod.periodo = 'mensal' then current_date + v_trial + 30 * v_meses end,
          case when v_prod.periodo = 'mensal' then extract(day from current_date + v_trial + 30 * v_meses)::int end)
  returning id into v_ass;
  return jsonb_build_object('ok', true, 'token', v_pes.token, 'assinatura', v_ass, 'produto', v_prod.id, 'periodo', v_prod.periodo,
                            'valor', v_valor, 'pagamentos', v_pag);
end $$;
revoke all on function public.maptec_assinar(jsonb) from public;
grant execute on function public.maptec_assinar(jsonb) to anon, authenticated, service_role;

-- "Minha assinatura" pelo link privado (token). CPF e endereço não saem daqui.
create or replace function public.maptec_minha_assinatura(p_token uuid)
returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object(
    'nome', p.nome, 'perfil', p.perfil, 'codigo_indicacao', p.codigo_indicacao,
    'assinaturas', coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'produto',pr.nome,'periodo',pr.periodo,'status',a.status,'valor',a.valor,
        'trial_fim',a.trial_fim,'periodo_fim',a.periodo_fim,'cancelar_no_fim',a.cancelar_no_fim,'fundador',a.fundador,
        'autorizacao',(select jsonb_build_object('id',z.id,'status',z.status,'qr',z.qr_payload,'expira_em',z.expira_em)
                       from public.maptec_autorizacoes_pix z where z.assinatura_id=a.id order by z.criado_em desc limit 1)) order by a.criado_em desc)
      from public.maptec_assinaturas a join public.maptec_produtos pr on pr.id=a.produto_id where a.pessoa_id=p.id), '[]'),
    'cobrancas', coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'descricao',c.descricao,'valor',c.valor,'status',c.status,
        'vencimento',c.vencimento,'expira_em',c.expira_em,'pago_em',c.pago_em,
        'qr', case when c.status in ('pendente','vencida') then c.qr_payload end) order by c.criado_em desc)
      from public.maptec_cobrancas c where c.pessoa_id=p.id), '[]'))
  from public.maptec_pessoas p where p.token = p_token
$$;
revoke all on function public.maptec_minha_assinatura(uuid) from public;
grant execute on function public.maptec_minha_assinatura(uuid) to anon, authenticated, service_role;

-- Cancelar pelo próprio link: vale no fim do período pago. Até 7 dias da contratação, pede reembolso (CDC art. 49).
create or replace function public.maptec_cancelar_minha(p_token uuid, p_assinatura uuid)
returns text language plpgsql security definer set search_path to '' as $$
declare a public.maptec_assinaturas;
begin
  select a2.* into a from public.maptec_assinaturas a2 join public.maptec_pessoas p on p.id=a2.pessoa_id
   where p.token=p_token and a2.id=p_assinatura for update of a2;
  if not found then raise exception 'Assinatura não encontrada' using errcode='22023'; end if;
  if a.status in ('cancelada','expirada') then return 'ja_cancelada'; end if;
  if a.status in ('interesse','aguardando_pagamento') then
    update public.maptec_assinaturas set status='cancelada', cancelada_em=now(), motivo_cancelamento='pedido do titular', atualizado_em=now() where id=a.id;
    return 'cancelada';
  end if;
  update public.maptec_assinaturas set cancelar_no_fim=true, motivo_cancelamento='pedido do titular',
    reembolso_solicitado = (a.criado_em > now() - interval '7 days' and exists (select 1 from public.maptec_cobrancas where assinatura_id=a.id and status='paga')),
    atualizado_em=now() where id=a.id;
  insert into public.maptec_auditoria(quem, acao, tabela, registro, detalhes) values (null, 'cancelamento_titular', 'maptec_assinaturas', a.id::text, null);
  return 'cancelamento_agendado';
end $$;
revoke all on function public.maptec_cancelar_minha(uuid,uuid) from public;
grant execute on function public.maptec_cancelar_minha(uuid,uuid) to anon, authenticated;

-- Guardar o que o gateway devolveu (só service_role).
create or replace function public.maptec_fin_guardar_autorizacao(p jsonb) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v uuid; a public.maptec_assinaturas;
begin
  select * into a from public.maptec_assinaturas where id = (p->>'assinatura_id')::uuid;
  if not found then raise exception 'Assinatura não encontrada'; end if;
  update public.maptec_autorizacoes_pix set status='expirada', atualizado_em=now() where assinatura_id=a.id and status='aguardando';
  insert into public.maptec_autorizacoes_pix(assinatura_id, provedor, gateway_id, qr_payload, valor, dia_cobranca, expira_em)
  values (a.id, p->>'provedor', p->>'gateway_id', p->>'qr_payload', a.valor, a.dia_cobranca, (p->>'expira_em')::timestamptz)
  returning id into v;
  return v;
end $$;
create or replace function public.maptec_fin_guardar_cobranca(p jsonb) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v uuid;
begin
  if p ? 'id' then
    update public.maptec_cobrancas set provedor=p->>'provedor', gateway_id=p->>'gateway_id', txid=p->>'txid', qr_payload=p->>'qr_payload',
      expira_em=(p->>'expira_em')::timestamptz, atualizado_em=now() where id=(p->>'id')::uuid returning id into v;
    return v;
  end if;
  insert into public.maptec_cobrancas(pessoa_id, assinatura_id, produto_id, descricao, tipo, valor, vencimento, expira_em, provedor, gateway_id, txid, qr_payload, uf)
  select (p->>'pessoa_id')::uuid, nullif(p->>'assinatura_id','')::uuid, p->>'produto_id', p->>'descricao', coalesce(p->>'tipo','imediata'),
         (p->>'valor')::numeric, nullif(p->>'vencimento','')::date, nullif(p->>'expira_em','')::timestamptz,
         p->>'provedor', p->>'gateway_id', p->>'txid', p->>'qr_payload', (select uf from public.maptec_pessoas where id=(p->>'pessoa_id')::uuid)
  returning id into v;
  return v;
end $$;
revoke all on function public.maptec_fin_guardar_autorizacao(jsonb) from public, anon, authenticated;
revoke all on function public.maptec_fin_guardar_cobranca(jsonb) from public, anon, authenticated;
grant execute on function public.maptec_fin_guardar_autorizacao(jsonb) to service_role;
grant execute on function public.maptec_fin_guardar_cobranca(jsonb) to service_role;

-- Liberação após pagamento confirmado (interno).
create or replace function public.maptec_fin_liberar(p_cobranca uuid) returns void
language plpgsql security definer set search_path to '' as $$
declare c public.maptec_cobrancas; a public.maptec_assinaturas; pr public.maptec_produtos; v_ind uuid; v_meta int; primeira boolean;
begin
  select * into c from public.maptec_cobrancas where id = p_cobranca;
  if c.assinatura_id is null then return; end if;
  select * into a from public.maptec_assinaturas where id = c.assinatura_id for update;
  select * into pr from public.maptec_produtos where id = a.produto_id;
  primeira := not exists (select 1 from public.maptec_cobrancas where assinatura_id=a.id and status='paga' and id <> c.id);
  update public.maptec_assinaturas set status='ativa',
    periodo_fim = greatest(coalesce(periodo_fim, current_date), coalesce(trial_fim, current_date), current_date)
                  + case when pr.periodo='anual' then interval '1 year' else interval '1 month' end,
    atualizado_em=now() where id=a.id;
  update public.maptec_pessoas set perfil = pr.perfil, fundador = fundador or a.fundador, atualizado_em=now() where id=a.pessoa_id;
  if primeira then
    perform public.maptec_fin_email(a.pessoa_id, 'Bem-vindo ao MapTec, '||pr.nome,
      'Seu pagamento foi confirmado e seu perfil agora é '||initcap(pr.perfil)||'. Obrigado por fazer parte da rede MapTec!');
    -- Indicação: a cada N indicados pagantes, quem indicou ganha 1 mês.
    select indicado_por into v_ind from public.maptec_pessoas where id=a.pessoa_id;
    v_meta := (public.maptec_fin_cfg('indicacao_meta'))::text::int;
    if v_ind is not null and (select count(distinct p.id) from public.maptec_pessoas p join public.maptec_assinaturas s on s.pessoa_id=p.id
        join public.maptec_cobrancas k on k.assinatura_id=s.id and k.status='paga' where p.indicado_por=v_ind) % v_meta = 0 then
      update public.maptec_assinaturas set periodo_fim = coalesce(periodo_fim, current_date) + interval '1 month', meses_gratis = meses_gratis + 1
       where id = (select id from public.maptec_assinaturas where pessoa_id=v_ind and status in ('ativa','trial') order by criado_em desc limit 1);
      insert into public.maptec_auditoria(acao, tabela, registro, detalhes) values ('indicacao_mes_gratis','maptec_pessoas',v_ind::text,null);
    end if;
  end if;
end $$;
revoke all on function public.maptec_fin_liberar(uuid) from public, anon, authenticated;

-- Evento do gateway (já normalizado pela Edge Function). Idempotente por (provedor, evento_id).
create or replace function public.maptec_fin_evento(p_provedor text, p_evento_id text, p_tipo text, p_ref text, p_payload jsonb, p_valido boolean)
returns text language plpgsql security definer set search_path to '' as $$
declare v_id bigint; z public.maptec_autorizacoes_pix; c public.maptec_cobrancas; a public.maptec_assinaturas; r text;
begin
  insert into public.maptec_eventos_pagamento(provedor, evento_id, tipo, referencia, payload, assinatura_valida)
  values (p_provedor, p_evento_id, p_tipo, p_ref, p_payload, p_valido)
  on conflict (provedor, evento_id) do nothing returning id into v_id;
  if v_id is null then return 'duplicado'; end if;
  if not p_valido then update public.maptec_eventos_pagamento set resultado='assinatura_invalida' where id=v_id; return 'assinatura_invalida'; end if;

  if p_tipo like 'autorizacao_%' then
    select * into z from public.maptec_autorizacoes_pix where provedor=p_provedor and gateway_id=p_ref for update;
    if not found then r := 'autorizacao_desconhecida';
    else
      select * into a from public.maptec_assinaturas where id=z.assinatura_id for update;
      if p_tipo = 'autorizacao_aprovada' then
        update public.maptec_autorizacoes_pix set status='aprovada', atualizado_em=now() where id=z.id;
        update public.maptec_assinaturas set status = case when trial_fim > current_date then 'trial' else 'ativa' end,
          periodo_fim = coalesce(periodo_fim, trial_fim), atualizado_em=now() where id=a.id;
        update public.maptec_pessoas set perfil=(select perfil from public.maptec_produtos where id=a.produto_id),
          fundador = fundador or a.fundador, atualizado_em=now() where id=a.pessoa_id;
        perform public.maptec_fin_email(a.pessoa_id, 'Pix Automático autorizado',
          'Tudo certo! Seus 30 dias grátis começaram e a primeira cobrança cai em '||to_char(a.trial_fim,'DD/MM/YYYY')||'.');
        r := 'aprovada';
      elsif p_tipo in ('autorizacao_recusada','autorizacao_cancelada','autorizacao_expirada') then
        update public.maptec_autorizacoes_pix set status=replace(p_tipo,'autorizacao_',''), atualizado_em=now() where id=z.id;
        if p_tipo = 'autorizacao_cancelada' then
          -- Cancelou a autorização: plano acaba no fim do período; Fundador perde o preço.
          update public.maptec_assinaturas set cancelar_no_fim=true, fundador=false, motivo_cancelamento='autorização cancelada pelo pagador', atualizado_em=now() where id=a.id;
        end if;
        r := replace(p_tipo,'autorizacao_','');
      else r := 'tipo_desconhecido'; end if;
    end if;

  elsif p_tipo = 'cobranca_criada' then
    -- Cobrança recorrente gerada pelo gateway para uma autorização Pix Automático.
    select * into z from public.maptec_autorizacoes_pix where provedor=p_provedor and gateway_id=p_payload->>'autorizacao' and status='aprovada';
    if not found then r := 'autorizacao_desconhecida';
    else
      select * into a from public.maptec_assinaturas where id=z.assinatura_id;
      insert into public.maptec_cobrancas(pessoa_id, assinatura_id, produto_id, descricao, tipo, valor, vencimento, provedor, gateway_id, uf)
      values (a.pessoa_id, a.id, a.produto_id, (select nome from public.maptec_produtos where id=a.produto_id), 'recorrente',
              coalesce((p_payload->>'valor')::numeric, a.valor), coalesce((p_payload->>'vencimento')::date, current_date), p_provedor, p_ref,
              (select uf from public.maptec_pessoas where id=a.pessoa_id))
      on conflict (provedor, gateway_id) do nothing;
      r := 'criada';
    end if;

  elsif p_tipo in ('cobranca_paga','cobranca_vencida','cobranca_estornada') then
    select * into c from public.maptec_cobrancas where provedor=p_provedor and gateway_id=p_ref for update;
    if not found then r := 'cobranca_desconhecida';
    elsif p_tipo = 'cobranca_paga' then
      if c.status = 'paga' then r := 'ja_paga';
      elsif (p_payload->>'valor') is not null and (p_payload->>'valor')::numeric < c.valor then r := 'valor_menor';
      else
        update public.maptec_cobrancas set status='paga', pago_em=coalesce((p_payload->>'pago_em')::timestamptz, now()),
          taxa_gateway=coalesce((p_payload->>'taxa')::numeric, 0), atualizado_em=now() where id=c.id;
        perform public.maptec_fin_liberar(c.id);
        r := 'paga';
      end if;
    elsif p_tipo = 'cobranca_vencida' then
      update public.maptec_cobrancas set status='vencida', atualizado_em=now() where id=c.id and status='pendente'; r := 'vencida';
    else
      update public.maptec_cobrancas set status='estornada', estornado_em=now(), estorno_motivo=coalesce(p_payload->>'motivo','estorno no gateway'), atualizado_em=now() where id=c.id;
      r := 'estornada';
    end if;
  else r := 'tipo_desconhecido'; end if;

  update public.maptec_eventos_pagamento set resultado=r where id=v_id;
  return r;
end $$;
revoke all on function public.maptec_fin_evento(text,text,text,text,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.maptec_fin_evento(text,text,text,text,jsonb,boolean) to service_role;

-- Régua diária: lembretes D-3/D0/D+3/D+7, vencimento, carência e rebaixamento para Leitor.
create or replace function public.maptec_fin_regua(p_hoje date default current_date)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare k record; g record; n_lem int := 0; n_venc int := 0; n_reb int := 0; n_fim int := 0; v_car int := (public.maptec_fin_cfg('carencia_dias'))::text::int;
  v_txt text; v_ass text;
begin
  if not (auth.role() = 'service_role' or public.maptec_eh_admin() or current_user = 'postgres') then raise exception 'Sem permissão' using errcode='42501'; end if;
  update public.maptec_cobrancas set status='vencida', atualizado_em=now() where status='pendente' and vencimento < p_hoje;
  get diagnostics n_venc = row_count;
  -- cobrança imediata (QR de 30 min) que expirou sem pagamento vira cancelada
  update public.maptec_cobrancas set status='cancelada', atualizado_em=now() where status='pendente' and tipo='imediata' and expira_em < now() - interval '1 day';
  for k in select c.*, p.nome, p.email from public.maptec_cobrancas c join public.maptec_pessoas p on p.id=c.pessoa_id
           where c.status in ('pendente','vencida') and c.vencimento is not null loop
    for g in select * from public.maptec_regua where ativo and k.vencimento + dias = p_hoje loop
      insert into public.maptec_lembretes(cobranca_id, etapa) values (k.id, g.etapa) on conflict do nothing;
      if found then
        v_txt := replace(replace(replace(replace(g.texto,'{nome}',split_part(k.nome,' ',1)),'{valor}','R$ '||replace(to_char(k.valor,'FM9999990.00'),'.',',')),
                 '{vencimento}',to_char(k.vencimento,'DD/MM/YYYY')),'{pix}',coalesce(k.qr_payload,'veja em Minha assinatura'));
        perform public.maptec_fin_email(k.pessoa_id, g.assunto, v_txt);
        n_lem := n_lem + 1;
      end if;
    end loop;
  end loop;
  -- Carência vencida: rebaixa para Leitor (sem apagar dados). Reativa sozinho no pagamento.
  for k in select distinct a.id, a.pessoa_id from public.maptec_assinaturas a join public.maptec_cobrancas c on c.assinatura_id=a.id
           where a.status in ('ativa','trial') and c.status='vencida' and c.vencimento + v_car < p_hoje loop
    update public.maptec_assinaturas set status='inadimplente', atualizado_em=now() where id=k.id;
    update public.maptec_pessoas set perfil='leitor', atualizado_em=now() where id=k.pessoa_id
      and not exists (select 1 from public.maptec_assinaturas s where s.pessoa_id=k.pessoa_id and s.id<>k.id and s.status in ('ativa','trial'));
    n_reb := n_reb + 1;
  end loop;
  -- Fim de período de quem cancelou, e trial sem autorização aprovada
  for k in select id, pessoa_id from public.maptec_assinaturas where status in ('ativa','trial')
           and cancelar_no_fim and coalesce(periodo_fim, trial_fim, p_hoje) < p_hoje loop
    update public.maptec_assinaturas set status='cancelada', cancelada_em=now(), atualizado_em=now() where id=k.id;
    update public.maptec_pessoas set perfil='leitor', atualizado_em=now() where id=k.pessoa_id
      and not exists (select 1 from public.maptec_assinaturas s where s.pessoa_id=k.pessoa_id and s.id<>k.id and s.status in ('ativa','trial'));
    n_fim := n_fim + 1;
  end loop;
  update public.maptec_assinaturas set status='expirada', atualizado_em=now()
   where status='aguardando_pagamento' and criado_em < now() - interval '7 days';
  return jsonb_build_object('lembretes', n_lem, 'vencidas', n_venc, 'rebaixadas', n_reb, 'encerradas', n_fim);
end $$;
revoke all on function public.maptec_fin_regua(date) from public, anon;
grant execute on function public.maptec_fin_regua(date) to authenticated, service_role;

-- ===== Ações do root (2FA obrigatório via maptec_eh_admin) =====
create or replace function public.maptec_fin_baixa_manual(p_cobranca uuid, p_motivo text, p_comprovante text default null)
returns text language plpgsql security definer set search_path to '' as $$
declare c public.maptec_cobrancas;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'Motivo obrigatório'; end if;
  select * into c from public.maptec_cobrancas where id=p_cobranca for update;
  if not found or c.status not in ('pendente','vencida') then raise exception 'Cobrança não está em aberto'; end if;
  update public.maptec_cobrancas set status='paga', pago_em=now(), baixa_manual=true, baixa_motivo=p_motivo, comprovante=p_comprovante, atualizado_em=now() where id=c.id;
  perform public.maptec_fin_liberar(c.id);
  perform public.maptec_audita('fin_baixa_manual','maptec_cobrancas',c.id::text,jsonb_build_object('motivo',p_motivo,'valor',c.valor));
  return 'paga';
end $$;

create or replace function public.maptec_fin_estornar(p_cobranca uuid, p_motivo text)
returns text language plpgsql security definer set search_path to '' as $$
declare c public.maptec_cobrancas; a public.maptec_assinaturas;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  if coalesce(trim(p_motivo),'') = '' then raise exception 'Motivo obrigatório'; end if;
  select * into c from public.maptec_cobrancas where id=p_cobranca for update;
  if not found or c.status <> 'paga' then raise exception 'Só cobrança paga pode ser estornada'; end if;
  update public.maptec_cobrancas set status='estornada', estornado_em=now(), estorno_motivo=p_motivo, atualizado_em=now() where id=c.id;
  if c.assinatura_id is not null then
    select * into a from public.maptec_assinaturas where id=c.assinatura_id for update;
    update public.maptec_assinaturas set status='cancelada', cancelada_em=now(), motivo_cancelamento='estorno: '||p_motivo, reembolso_solicitado=false, atualizado_em=now() where id=a.id;
    update public.maptec_pessoas set perfil='leitor', atualizado_em=now() where id=a.pessoa_id
      and not exists (select 1 from public.maptec_assinaturas s where s.pessoa_id=a.pessoa_id and s.id<>a.id and s.status in ('ativa','trial'));
  end if;
  perform public.maptec_audita('fin_estorno','maptec_cobrancas',c.id::text,jsonb_build_object('motivo',p_motivo,'valor',c.valor,
    'cdc_7_dias', c.pago_em > now() - interval '7 days'));
  return 'estornada';
end $$;

create or replace function public.maptec_fin_cancelar(p_assinatura uuid, p_motivo text, p_imediato boolean default false)
returns text language plpgsql security definer set search_path to '' as $$
declare a public.maptec_assinaturas;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  select * into a from public.maptec_assinaturas where id=p_assinatura for update;
  if not found then raise exception 'Assinatura não encontrada'; end if;
  if p_imediato then
    update public.maptec_assinaturas set status='cancelada', cancelada_em=now(), motivo_cancelamento=p_motivo, atualizado_em=now() where id=a.id;
    update public.maptec_pessoas set perfil='leitor', atualizado_em=now() where id=a.pessoa_id
      and not exists (select 1 from public.maptec_assinaturas s where s.pessoa_id=a.pessoa_id and s.id<>a.id and s.status in ('ativa','trial'));
    update public.maptec_autorizacoes_pix set status='cancelada', atualizado_em=now() where assinatura_id=a.id and status in ('aguardando','aprovada');
  else
    update public.maptec_assinaturas set cancelar_no_fim=true, motivo_cancelamento=p_motivo, atualizado_em=now() where id=a.id;
  end if;
  perform public.maptec_audita('fin_cancelar','maptec_assinaturas',a.id::text,jsonb_build_object('motivo',p_motivo,'imediato',p_imediato));
  return 'ok';
end $$;

-- Cobrança avulsa (ex.: anunciante): cria o registro; a Edge Function registra no gateway e devolve o QR.
create or replace function public.maptec_fin_nova_cobranca(p jsonb) returns uuid
language plpgsql security definer set search_path to '' as $$
declare v uuid; v_pes uuid := nullif(p->>'pessoa_id','')::uuid;
begin
  if not (public.maptec_eh_admin() or auth.role()='service_role') then raise exception 'Sem permissão' using errcode='42501'; end if;
  if v_pes is null then
    insert into public.maptec_pessoas(nome, email, whatsapp, documento, tipo_doc)
    values (p->>'nome', nullif(p->>'email',''), nullif(regexp_replace(coalesce(p->>'whatsapp',''),'\D','','g'),''),
            nullif(regexp_replace(coalesce(p->>'documento',''),'\D','','g'),''),
            case length(regexp_replace(coalesce(p->>'documento',''),'\D','','g')) when 11 then 'cpf' when 14 then 'cnpj' end)
    on conflict (documento) do update set nome=excluded.nome returning id into v_pes;
  end if;
  insert into public.maptec_cobrancas(pessoa_id, produto_id, descricao, tipo, valor, vencimento, uf)
  values (v_pes, coalesce(nullif(p->>'produto_id',''),'anuncio'), coalesce(nullif(p->>'descricao',''),'Cobrança MapTec'),
          case when nullif(p->>'vencimento','') is null then 'imediata' else 'vencimento' end,
          (p->>'valor')::numeric, nullif(p->>'vencimento','')::date, (select uf from public.maptec_pessoas where id=v_pes))
  returning id into v;
  perform public.maptec_audita('fin_cobranca_avulsa','maptec_cobrancas',v::text,p);
  return v;
end $$;

-- Painel financeiro do mês.
create or replace function public.maptec_fin_resumo(p_mes date default current_date)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
declare i date := date_trunc('month', p_mes)::date; f date := (date_trunc('month', p_mes) + interval '1 month')::date; r jsonb;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode='42501'; end if;
  select jsonb_build_object(
    'recebido', coalesce((select sum(valor) from public.maptec_cobrancas where status='paga' and pago_em >= i and pago_em < f),0),
    'taxas', coalesce((select sum(taxa_gateway) from public.maptec_cobrancas where status='paga' and pago_em >= i and pago_em < f),0),
    'previsto', coalesce((select sum(valor) from public.maptec_cobrancas where status in ('pendente','vencida','paga') and coalesce(vencimento, criado_em::date) >= i and coalesce(vencimento, criado_em::date) < f),0),
    'estornado', coalesce((select sum(valor) from public.maptec_cobrancas where status='estornada' and estornado_em >= i and estornado_em < f),0),
    'mrr', coalesce((select sum(case when pr.periodo='anual' then a.valor/12 else a.valor end) from public.maptec_assinaturas a join public.maptec_produtos pr on pr.id=a.produto_id where a.status='ativa'),0),
    'ativos', (select count(*) from public.maptec_assinaturas where status in ('ativa','trial')),
    'novos', (select count(*) from public.maptec_assinaturas where status not in ('interesse') and criado_em >= i and criado_em < f),
    'cancelados', (select count(*) from public.maptec_assinaturas where status='cancelada' and cancelada_em >= i and cancelada_em < f),
    'fundadores', (select count(*) from public.maptec_assinaturas where fundador and status in ('trial','ativa','aguardando_pagamento')),
    'despesas', coalesce((select sum(valor) from public.maptec_lancamentos where tipo='despesa' and data >= i and data < f),0),
    'receitas_manuais', coalesce((select sum(valor) from public.maptec_lancamentos where tipo='receita' and data >= i and data < f),0),
    'por_produto', coalesce((select jsonb_object_agg(coalesce(produto_id,'?'), t) from (select produto_id, sum(valor) t from public.maptec_cobrancas where status='paga' and pago_em >= i and pago_em < f group by 1) x),'{}'),
    'por_estado', coalesce((select jsonb_object_agg(coalesce(uf,'?'), t) from (select uf, sum(valor) t from public.maptec_cobrancas where status='paga' and pago_em >= i and pago_em < f group by 1) x),'{}')
  ) into r;
  return r || jsonb_build_object('arr', (r->>'mrr')::numeric * 12, 'liquido', (r->>'recebido')::numeric - (r->>'taxas')::numeric - (r->>'estornado')::numeric,
    'churn_pct', case when (r->>'ativos')::int + (r->>'cancelados')::int = 0 then 0 else round(100.0 * (r->>'cancelados')::int / ((r->>'ativos')::int + (r->>'cancelados')::int), 1) end);
end $$;

do $$ declare f text; begin
  foreach f in array array['maptec_fin_baixa_manual(uuid,text,text)','maptec_fin_estornar(uuid,text)','maptec_fin_cancelar(uuid,text,boolean)',
                           'maptec_fin_nova_cobranca(jsonb)','maptec_fin_resumo(date)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated, service_role', f);
  end loop;
end $$;
