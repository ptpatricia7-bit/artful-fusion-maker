-- Grupo de WhatsApp da Comunidade Auriluna.
-- O link fica em community_settings (RLS: leitura só para membros logadas,
-- escrita só admin — políticas da migração 0017), fora do código e da
-- prévia pública, para o grupo não virar alvo de spam.
-- O valor real é gravado direto no banco pela admin; aqui só a chave.
INSERT INTO public.community_settings (key, value) VALUES ('whatsapp_group_url', '')
ON CONFLICT (key) DO NOTHING;
