-- MapTec (11/11/2026): fluxo de convite.
-- A tabela public.maptec_convites já existe (migração "maptec_convites", RLS só admin).
-- Aqui entram só as duas funções públicas do link /convite/<token>:
--   maptec_convite_abrir(token)           → devolve só nome e status; marca "aceito" no primeiro acesso.
--   maptec_convite_concluir(token, dados) → aceite LGPD + dados mínimos; cria pessoa e profissional.
-- Regra: antes do aceite LGPD não existe pessoa nem profissional para o convidado, então ele não
-- tem como aparecer em nenhuma consulta pública. O token (uuid aleatório) é a única credencial.

-- Defesa em profundidade: a chave pública não toca a tabela, só chama as funções.
revoke all on public.maptec_convites from anon;

create or replace function public.maptec_convite_abrir(p_token text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare c public.maptec_convites;
begin
  if coalesce(p_token,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return jsonb_build_object('nome', null, 'status', 'invalido');
  end if;
  select * into c from public.maptec_convites where token = p_token::uuid for update;
  if not found then return jsonb_build_object('nome', null, 'status', 'invalido'); end if;
  if c.status in ('convidado','enviado') then
    update public.maptec_convites set status='aceito', aceito_em=now(), atualizado_em=now() where id=c.id;
    c.status := 'aceito';
  end if;
  if c.status in ('recusado','descadastrado') then
    return jsonb_build_object('nome', null, 'status', c.status);
  end if;
  return jsonb_build_object('nome', coalesce(nullif(trim(c.nome),''), nullif(trim(c.nome_contato),'')), 'status', c.status);
end $$;
revoke all on function public.maptec_convite_abrir(text) from public;
grant execute on function public.maptec_convite_abrir(text) to anon, authenticated;

-- p_dados: { nome, uf, cidade, segmento_principal, aceite: true }
-- uf = sigla do estado ou 'EX' (exterior; gravado assim mesmo em pessoa e profissional). A versão dos termos gravada é a vigente em maptec_config.
create or replace function public.maptec_convite_concluir(p_token text, p_dados jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  c public.maptec_convites;
  v_nome text := trim(regexp_replace(coalesce(p_dados->>'nome',''), '\s+', ' ', 'g'));
  v_uf text := upper(trim(coalesce(p_dados->>'uf','')));
  v_cid text := trim(regexp_replace(coalesce(p_dados->>'cidade',''), '\s+', ' ', 'g'));
  v_seg text := trim(coalesce(p_dados->>'segmento_principal',''));
  v_termos text; v_zap text; v_pes uuid; v_prof uuid; v_ids uuid[];
begin
  if coalesce(p_token,'') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Convite inválido' using errcode='22023'; end if;
  if p_dados is null or length(p_dados::text) > 4000 then raise exception 'Dados inválidos' using errcode='22023'; end if;
  select * into c from public.maptec_convites where token = p_token::uuid for update;
  if not found then raise exception 'Convite inválido' using errcode='22023'; end if;
  if c.status = 'lgpd_ok' then raise exception 'Este convite já foi concluído' using errcode='P0001'; end if;
  if c.status in ('recusado','descadastrado') then raise exception 'Este convite não está mais disponível' using errcode='P0001'; end if;
  if (p_dados->'aceite') is distinct from 'true'::jsonb then raise exception 'Aceite os termos de uso' using errcode='22023'; end if;
  if length(v_nome) not between 2 and 120 then raise exception 'Informe seu nome' using errcode='22023'; end if;
  if v_uf not in ('AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO','EX') then
    raise exception 'Estado inválido' using errcode='22023'; end if;
  if length(v_cid) not between 2 and 80 then raise exception 'Informe sua cidade' using errcode='22023'; end if;
  if v_seg not in ('Energia solar e GD','Redes e infraestrutura','Equipamentos e materiais','Armazenamento e mobilidade','Energia e gestão',
                   'Engenharia e serviços','Capacitação','Mão de obra','Locação de equipamentos','Projeto e arquitetura') then
    raise exception 'Escolha o segmento principal' using errcode='22023'; end if;
  select valor #>> '{}' into v_termos from public.maptec_config where chave = 'termos_versao';
  v_termos := coalesce(nullif(v_termos,''), 'sem versão');

  -- pessoa (cadastro único): reaproveita se o convite já tem uma ou se há exatamente uma com o mesmo WhatsApp
  v_zap := c.whatsapp;
  if c.pais = 'BR' and v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap, 3); end if;
  v_pes := c.pessoa_id;
  if v_pes is null then
    select array_agg(id) into v_ids from public.maptec_pessoas where whatsapp = v_zap;
    if cardinality(v_ids) = 1 then v_pes := v_ids[1]; end if;
  end if;
  if v_pes is null then
    insert into public.maptec_pessoas(nome, whatsapp, uf, cidade, termos, termos_em)
      values (v_nome, v_zap, v_uf, v_cid, v_termos, now())
      returning id into v_pes;
  else
    update public.maptec_pessoas set termos = v_termos, termos_em = now(),
      uf = coalesce(uf, v_uf), cidade = coalesce(cidade, v_cid), atualizado_em = now()
    where id = v_pes;
  end if;

  select id into v_prof from public.maptec_profissionais where pessoa_id = v_pes order by criado_em limit 1;
  if v_prof is null then
    insert into public.maptec_profissionais(pessoa_id, uf, cidade, segmento_principal, ativo)
      values (v_pes, v_uf, v_cid, v_seg, true)
      returning id into v_prof;
  else
    update public.maptec_profissionais set uf = v_uf, cidade = v_cid, segmento_principal = v_seg, ativo = true, atualizado_em = now()
    where id = v_prof;
  end if;

  update public.maptec_convites set pessoa_id = v_pes, status = 'lgpd_ok', lgpd_em = now(),
    aceito_em = coalesce(aceito_em, now()), atualizado_em = now()
  where id = c.id;
  perform public.maptec_audita('convite_concluir', 'maptec_convites', c.id::text,
    jsonb_build_object('pessoa', v_pes, 'profissional', v_prof, 'termos', v_termos));
  return jsonb_build_object('nome', v_nome, 'status', 'lgpd_ok');
end $$;
revoke all on function public.maptec_convite_concluir(text, jsonb) from public;
grant execute on function public.maptec_convite_concluir(text, jsonb) to anon, authenticated;
