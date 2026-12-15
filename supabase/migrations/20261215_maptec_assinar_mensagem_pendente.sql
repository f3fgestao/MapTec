-- 15/12/2026 (item 66): quem comecou a assinar e nao pagou nao recebe mais "Ja existe um plano ativo".
-- A mensagem manda entrar pelo Login (e-mail + codigo) e continuar o pagamento. Nao devolve o token (link pessoal) de ninguem.
-- Unica mudanca em maptec_assinar: o bloco que checa assinatura existente (resto identico).
create or replace function public.maptec_assinar(p_dados jsonb)
 returns jsonb language plpgsql security definer set search_path to ''
as $function$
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
    raise exception 'As % vagas promocionais de Membro Fundador (R$ 9,90) já foram preenchidas. Escolha o plano Assinante ou Membro.', (public.maptec_fin_cfg('fundador_limite'))::text using errcode='P0001'; end if;
  v_cad := public.maptec_cadastrar('plano', p_dados);
  select * into v_pes from public.maptec_pessoas where documento = v_doc;
  if not found then raise exception 'Cadastro não concluído' using errcode='22023'; end if;
  if exists (select 1 from public.maptec_assinaturas where pessoa_id = v_pes.id and status = 'aguardando_pagamento') then
    raise exception 'Você já começou uma assinatura com este CPF/CNPJ e ela está aguardando pagamento. Toque em Login, no topo, entre com o seu e-mail e continue o pagamento.' using errcode='P0001';
  end if;
  if exists (select 1 from public.maptec_assinaturas where pessoa_id = v_pes.id and status in ('trial','ativa')) then
    raise exception 'Já existe um plano ativo para este CPF/CNPJ. Toque em Login, no topo, e veja em Minha assinatura.' using errcode='P0001';
  end if;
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
end $function$;
