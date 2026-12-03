-- FAQ do Mapbot: e-mail de contato passa para o domínio oficial (ordens 5, 18, 23, 29 e 36).
-- Já aplicada direto no Supabase em 03/12/2026.
update public.maptec_faq set resposta = replace(resposta, 'contato@maptec.app.br', 'contato@maptec.com.br')
 where resposta like '%contato@maptec.app.br%';
