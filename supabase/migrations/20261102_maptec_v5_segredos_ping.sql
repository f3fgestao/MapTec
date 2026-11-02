-- Segredo do webhook simulado (sandbox) gerado no Vault: ninguém precisa conhecê-lo.
-- Chaves reais do gateway ficam nos secrets das Edge Functions (painel do Supabase).
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'), 'maptec_webhook_simulado', 'MapTec: HMAC do webhook do gateway simulado (sandbox)')
where not exists (select 1 from vault.secrets where name = 'maptec_webhook_simulado');

create or replace function public.maptec_segredo(p_nome text) returns text
language sql stable security definer set search_path to '' as $$
  select decrypted_secret from vault.decrypted_secrets where name = p_nome and name like 'maptec\_%'
$$;
revoke all on function public.maptec_segredo(text) from public, anon, authenticated;
grant execute on function public.maptec_segredo(text) to service_role;

-- Ping diário (mantém o projeto grátis ativo): leitura trivial e pública.
create or replace function public.maptec_ping() returns text language sql stable security definer set search_path to '' as $$
  select 'ok ' || (select count(*) from public.maptec_fabricantes where ativo)::text
$$;
revoke all on function public.maptec_ping() from public;
grant execute on function public.maptec_ping() to anon, authenticated;

-- Trava simples para a rotina diária não rodar mais de uma vez por hora.
insert into public.maptec_config(chave, valor, publico) values ('cron_ultimo', '"1970-01-01T00:00:00Z"', false) on conflict do nothing;
create or replace function public.maptec_cron_pode() returns boolean language plpgsql security definer set search_path to '' as $$
begin
  update public.maptec_config set valor = to_jsonb(now()::text), atualizado_em = now()
   where chave = 'cron_ultimo' and (valor #>> '{}')::timestamptz < now() - interval '1 hour';
  return found;
end $$;
revoke all on function public.maptec_cron_pode() from public, anon, authenticated;
grant execute on function public.maptec_cron_pode() to service_role;
