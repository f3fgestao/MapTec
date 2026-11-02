-- MapTec: categorias (inversores, módulos, equipamentos e acessórios, ferramentas).
-- O mesmo fabricante pode aparecer em mais de uma categoria (ex.: WEG em inversores e módulos).
-- Aplicada em 31/10/2026.

alter table public.maptec_fabricantes drop constraint maptec_fabricantes_nome_key;
alter table public.maptec_fabricantes alter column segmento set not null;
alter table public.maptec_fabricantes add constraint maptec_fabricantes_segmento_check
  check (segmento in ('inversores','modulos','equipamentos','ferramentas'));
create unique index maptec_fabricantes_seg_nome_key on public.maptec_fabricantes (segmento, lower(nome));

alter table public.maptec_sugestoes add column segmento text not null default 'inversores'
  check (segmento in ('inversores','modulos','equipamentos','ferramentas'));

drop function public.maptec_sugerir(text,text,text,text,text,text,text,text,boolean,text);
create function public.maptec_sugerir(p_fabricante text, p_tipo text, p_novo text, p_substitui text, p_nome text, p_whatsapp text, p_empresa text, p_cidade text, p_opt_in boolean, p_site text default null, p_segmento text default 'inversores')
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_ip text := split_part(coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-forwarded-for', ''), ',', 1);
  v_zap text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
  v_seg text := coalesce(nullif(p_segmento,''), 'inversores');
  v_fab uuid; v_tec uuid;
begin
  if coalesce(p_site, '') <> '' then return 'ok'; end if;  -- honeypot: robô preencheu o campo oculto
  if length(trim(coalesce(p_fabricante,''))) not between 1 and 80
     or length(trim(coalesce(p_novo,''))) not between 1 and 200
     or length(trim(coalesce(p_nome,''))) not between 2 and 80
     or length(coalesce(p_substitui,'')) > 200 or length(coalesce(p_empresa,'')) > 120 or length(coalesce(p_cidade,'')) > 80
     or p_tipo not in ('telefone','email','remocao','outro')
     or v_seg not in ('inversores','modulos','equipamentos','ferramentas') then
    raise exception 'Dados inválidos' using errcode = '22023';
  end if;
  if v_zap ~ '^55\d{10,11}$' then v_zap := substr(v_zap, 3); end if;
  if v_zap !~ '^\d{10,11}$' then raise exception 'WhatsApp inválido' using errcode = '22023'; end if;
  if v_ip <> '' and (select count(*) from public.maptec_sugestoes where ip = v_ip and criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'Muitas sugestões em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.maptec_sugestoes s join public.maptec_tecnicos t on t.id = s.tecnico_id
      where t.whatsapp = v_zap and s.criado_em > now() - interval '1 hour') >= 5 then
    raise exception 'Muitas sugestões em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
  end if;

  select id into v_fab from public.maptec_fabricantes where segmento = v_seg and lower(nome) = lower(trim(p_fabricante));
  insert into public.maptec_tecnicos (whatsapp, nome, empresa, cidade, opt_in, contribuicoes)
    values (v_zap, trim(p_nome), nullif(trim(p_empresa),''), nullif(trim(p_cidade),''), coalesce(p_opt_in,false), 1)
  on conflict (whatsapp) do update set
    nome = excluded.nome,
    empresa = coalesce(excluded.empresa, public.maptec_tecnicos.empresa),
    cidade = coalesce(excluded.cidade, public.maptec_tecnicos.cidade),
    opt_in = public.maptec_tecnicos.opt_in or excluded.opt_in,
    contribuicoes = public.maptec_tecnicos.contribuicoes + 1,
    atualizado_em = now()
  returning id into v_tec;

  insert into public.maptec_sugestoes (fabricante_id, fabricante_nome, segmento, tipo, novo, substitui, tecnico_id, ip)
    values (v_fab, trim(p_fabricante), v_seg, p_tipo, trim(p_novo), nullif(trim(p_substitui),''), v_tec, nullif(v_ip,''));
  return 'ok';
end $function$;
revoke all on function public.maptec_sugerir(text,text,text,text,text,text,text,text,boolean,text,text) from public;
grant execute on function public.maptec_sugerir(text,text,text,text,text,text,text,text,boolean,text,text) to anon, authenticated, service_role;

create or replace function public.maptec_decidir(p_id uuid, p_acao text)
 returns text
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare s public.maptec_sugestoes; f public.maptec_fabricantes; i int; dig text;
begin
  if not public.maptec_eh_admin() then raise exception 'Sem permissão' using errcode = '42501'; end if;
  select * into s from public.maptec_sugestoes where id = p_id for update;
  if not found or s.status <> 'pendente' then raise exception 'Sugestão não está pendente'; end if;
  if p_acao = 'recusar' then
    update public.maptec_sugestoes set status='recusada', decidido_em=now(), decidido_por=auth.uid() where id=p_id;
    return 'recusada';
  end if;
  if p_acao not in ('substituir','adicionar','vista') then raise exception 'Ação inválida'; end if;

  if p_acao <> 'vista' and s.tipo <> 'outro' then
    select * into f from public.maptec_fabricantes
      where id = s.fabricante_id or (segmento = s.segmento and lower(nome) = lower(s.fabricante_nome))
      order by (id = s.fabricante_id) desc limit 1;
    if not found then
      insert into public.maptec_fabricantes (nome, segmento) values (s.fabricante_nome, s.segmento) returning * into f;
    end if;
    if s.tipo = 'email' then
      if s.novo is not null then f.email := s.novo; end if;
    elsif s.tipo = 'remocao' then
      dig := right(regexp_replace(coalesce(nullif(s.substitui,''), s.novo), '\D', '', 'g'), 8);
      if position('@' in coalesce(nullif(s.substitui,''), s.novo)) > 0 then f.email := null;
      else f.telefones := array(select t from unnest(f.telefones) t where right(regexp_replace(t,'\D','','g'),8) <> dig); end if;
    else
      i := null;
      if p_acao = 'substituir' and s.substitui is not null then
        dig := right(regexp_replace(s.substitui, '\D', '', 'g'), 8);
        select ord into i from unnest(f.telefones) with ordinality u(t, ord)
          where right(regexp_replace(t,'\D','','g'),8) = dig limit 1;
      end if;
      if i is not null then f.telefones[i] := s.novo; else f.telefones := f.telefones || s.novo; end if;
    end if;
    update public.maptec_fabricantes set telefones = f.telefones, email = f.email where id = f.id;
    update public.maptec_sugestoes set fabricante_id = f.id where id = p_id;
  end if;
  update public.maptec_sugestoes set status='aprovada', decidido_em=now(), decidido_por=auth.uid() where id=p_id;
  return 'aprovada';
end $function$;
