-- Políticas com "publico or maptec_eh_admin()" davam 401 para visitantes: a função precisa ser executável
-- por anon (para anon ela sempre devolve false, pois não há auth.uid()).
grant execute on function public.maptec_eh_admin() to anon;
