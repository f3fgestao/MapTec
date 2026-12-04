-- 03/12/2026: redes do rodape vem de maptec_config.redes_sociais (so aparece a que tiver endereco https). Aplicada direto no Supabase.
insert into maptec_config (chave, valor) values ('redes_sociais', '{"instagram":"https://instagram.com/map.tec","facebook":"https://facebook.com/map.tec","linkedin":"","youtube":"","tiktok":"","kwai":"","telegram":""}'::jsonb) on conflict (chave) do nothing;
