-- 15/12/2026 (item 66): trocar e-mail ou WhatsApp em "Meu perfil" NAO aplica na hora quando ja ha um valor cadastrado:
-- vira pedido na fila (maptec_solicitacoes: alterar_dados / alterar_telefone), que cai na Central de mensagens e no alerta do Telegram.
-- Motivo: o e-mail e a chave do login (Supabase Auth); troca direta permitiria sequestro de perfil. Primeiro preenchimento (campo vazio) continua direto.
-- Resto de maptec_perfil_salvar identico. Retorna tambem {pendentes:[...]}.
create or replace function public.maptec_perfil_salvar(p_token uuid, p jsonb)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare pes maptec_pessoas; pr_id uuid; v_email text; v_zap text; v_uf text; v_ufs text[]; v_seg text[]; v_not text[]; v_disp text;
        v_raio int; v_hh numeric; v_vkm numeric; v_pend text[] := '{}'; v_email_ok text; v_zap_ok text; v_zap_atual text;
begin
  select * into pes from maptec_pessoas where token = p_token;
  if not found then return jsonb_build_object('ok',false,'erro','link_invalido'); end if;

  v_email := nullif(lower(trim(coalesce(p->'pessoa'->>'email',''))),'');
  if v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then return jsonb_build_object('ok',false,'erro','email_invalido'); end if;
  v_zap := regexp_replace(coalesce(p->'pessoa'->>'whatsapp',''),'\D','','g');
  if v_zap <> '' and v_zap !~ '^\d{10,13}$' then return jsonb_build_object('ok',false,'erro','whatsapp_invalido'); end if;
  v_uf := upper(nullif(trim(coalesce(p->'pessoa'->>'uf','')),''));
  if v_uf is not null and v_uf !~ '^[A-Z]{2}$' then return jsonb_build_object('ok',false,'erro','uf_invalida'); end if;

  v_email_ok := v_email; v_zap_ok := v_zap;
  if v_email is not null and coalesce(pes.email,'') <> '' and lower(trim(pes.email)) <> v_email then
    if not exists (select 1 from maptec_solicitacoes where tipo = 'alterar_dados' and status in ('novo','em_analise')
                     and dados->>'pessoa_id' = pes.id::text and dados->>'campo' = 'email' and dados->>'para' = v_email) then
      insert into maptec_solicitacoes(tipo, dados, status, origem_canal)
      values ('alterar_dados', jsonb_build_object('pessoa_id', pes.id, 'nome', pes.nome, 'campo', 'email', 'de', pes.email, 'para', v_email), 'novo', 'site');
    end if;
    v_pend := array_append(v_pend, 'email'); v_email_ok := null;
  end if;
  v_zap_atual := regexp_replace(regexp_replace(coalesce(pes.whatsapp,''),'\D','','g'),'^55(\d{10,11})$','\1');
  if v_zap <> '' and v_zap_atual <> '' and regexp_replace(v_zap,'^55(\d{10,11})$','\1') <> v_zap_atual then
    if not exists (select 1 from maptec_solicitacoes where tipo = 'alterar_telefone' and status in ('novo','em_analise')
                     and dados->>'pessoa_id' = pes.id::text and dados->>'para' = v_zap) then
      insert into maptec_solicitacoes(tipo, dados, status, origem_canal)
      values ('alterar_telefone', jsonb_build_object('pessoa_id', pes.id, 'nome', pes.nome, 'campo', 'whatsapp', 'de', pes.whatsapp, 'para', v_zap), 'novo', 'site');
    end if;
    v_pend := array_append(v_pend, 'whatsapp'); v_zap_ok := '';
  end if;

  update maptec_pessoas set
    nome = coalesce(nullif(left(trim(p->'pessoa'->>'nome'),120),''), nome),
    email = coalesce(v_email_ok, email),
    whatsapp = case when v_zap_ok <> '' then v_zap_ok else whatsapp end,
    cep = case when p->'pessoa' ? 'cep' then nullif(regexp_replace(coalesce(p->'pessoa'->>'cep',''),'\D','','g'),'') else cep end,
    uf = coalesce(v_uf, uf),
    cidade = case when p->'pessoa' ? 'cidade' then nullif(left(trim(p->'pessoa'->>'cidade'),80),'') else cidade end,
    atualizado_em = now()
  where id = pes.id;

  if p ? 'profissional' and jsonb_typeof(p->'profissional') = 'object' then
    select id into pr_id from maptec_profissionais where pessoa_id = pes.id order by criado_em desc limit 1;
    if pr_id is not null then
      v_seg := array(select left(trim(x),60) from jsonb_array_elements_text(coalesce(p->'profissional'->'segmentos','[]'::jsonb)) x where trim(x) <> '' limit 30);
      v_ufs := array(select upper(x) from jsonb_array_elements_text(coalesce(p->'profissional'->'ufs_extra','[]'::jsonb)) x where upper(x) ~ '^[A-Z]{2}$' limit 27);
      v_disp := nullif(p->'profissional'->>'disponibilidade','');
      if v_disp is not null and v_disp not in ('agora','manha','tarde','ocupado') then return jsonb_build_object('ok',false,'erro','disponibilidade_invalida'); end if;
      v_raio := least(greatest(coalesce(nullif(p->'profissional'->>'raio_km','')::int,0),0),5000);
      v_hh := least(greatest(coalesce(nullif(p->'profissional'->>'hora_homem','')::numeric,0),0),100000);
      v_vkm := least(greatest(coalesce(nullif(p->'profissional'->>'valor_km','')::numeric,0),0),1000);
      update maptec_profissionais set
        segmentos = v_seg,
        uf = coalesce(v_uf, uf),
        cidade = case when p->'pessoa' ? 'cidade' then nullif(left(trim(p->'pessoa'->>'cidade'),80),'') else cidade end,
        raio_km = v_raio, ufs_extra = v_ufs, hora_homem = v_hh,
        cobra_km = coalesce((p->'profissional'->>'cobra_km')::boolean,cobra_km), valor_km = v_vkm,
        disponibilidade = coalesce(v_disp, disponibilidade),
        disponivel_ate = case when p->'profissional' ? 'disponivel_ate' then nullif(p->'profissional'->>'disponivel_ate','')::timestamptz else disponivel_ate end,
        nome = coalesce(nullif(left(trim(p->'pessoa'->>'nome'),120),''), nome),
        whatsapp = case when v_zap_ok <> '' then v_zap_ok else whatsapp end,
        email = coalesce(v_email_ok, email),
        atualizado_em = now()
      where id = pr_id;
    end if;
  end if;

  v_not := array(select left(trim(x),40) from jsonb_array_elements_text(coalesce(p->'preferencias'->'noticias','[]'::jsonb)) x where trim(x) <> '' limit 12);
  insert into maptec_preferencias (pessoa_id, receber_novidades, noticias, atualizado_em)
  values (pes.id, coalesce((p->'preferencias'->>'receber_novidades')::boolean, true), v_not, now())
  on conflict (pessoa_id) do update set receber_novidades = excluded.receber_novidades, noticias = excluded.noticias, atualizado_em = now();

  return jsonb_build_object('ok', true, 'pendentes', to_jsonb(v_pend));
end $function$;
