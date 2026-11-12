-- 12/11/2026: nenhuma política usa mais maptec_eh_admin(); só a função de pagamentos a chama, com o token de quem está logado.
revoke execute on function public.maptec_eh_admin() from anon;
