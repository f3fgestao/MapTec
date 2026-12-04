-- 04/12/2026: cotacao do dolar guardada no banco. Edge Function maptec-cotacao (verify_jwt=false, sem entrada do usuario)
-- grava maptec_config.cotacao_usd {bid, fonte, em}; pg_cron a cada 10 min. Aplicado direto no Supabase.
select cron.schedule('maptec-cotacao-10min', '*/10 * * * *', $$select net.http_post(url:='https://nmzifhqivuhdfwlelmxp.supabase.co/functions/v1/maptec-cotacao', body:='{}'::jsonb, headers:='{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds:=20000)$$);
