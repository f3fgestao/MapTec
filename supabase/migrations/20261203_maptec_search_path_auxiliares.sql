-- Fixa o search_path das duas funções auxiliares (alerta function_search_path_mutable do Supabase).
-- Já aplicada direto no Supabase em 03/12/2026.
alter function public.maptec_sem_acento(text) set search_path = pg_catalog, public;
alter function public.maptec_txt_arr(jsonb) set search_path = pg_catalog, public;
