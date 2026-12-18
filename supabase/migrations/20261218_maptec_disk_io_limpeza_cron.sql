-- 18/12/2026: aviso de Disk IO (94%) e banco travado (erro 522). Aplicado direto no Supabase F3F (nmzifhqivuhdfwlelmxp).
-- 1) Limpeza unica do historico do pg_cron (5.870 linhas com mais de 3 dias apagadas) e VACUUM em maptec_noticias e cron.job_run_details.
delete from cron.job_run_details where end_time < now() - interval '3 days';
-- (rodados a parte, fora de transacao) vacuum full public.maptec_noticias; vacuum cron.job_run_details;

-- 2) maptec-msg-varrer: de a cada 5 min para a cada 15 min (corta ~96 execucoes por dia).
select cron.alter_job(job_id := 4, schedule := '*/15 * * * *');

-- 3) Limpeza automatica diaria do historico do cron, 06:30 UTC (03:30 de Brasilia).
select cron.schedule('maptec-limpar-historico-cron', '30 6 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
