-- Materiais prontos da Comunidade Auriluna: vídeos e ganchos que a Tereza
-- disponibiliza para as membros pegarem e postarem. Leitura só para logadas,
-- escrita só admin. Sem promessa de ganho; entrada continua gratuita.
CREATE TABLE IF NOT EXISTS public.community_materials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 140),
  product text NOT NULL DEFAULT '' CHECK (char_length(product) <= 140),
  hook text NOT NULL CHECK (char_length(hook) BETWEEN 1 AND 2000),
  video_path text CHECK (video_path IS NULL OR char_length(video_path) BETWEEN 1 AND 500),
  video_url text CHECK (video_url IS NULL OR (char_length(video_url) <= 1000 AND video_url ~* '^https://')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Configurações simples da comunidade (ex.: link de indicação da B4you,
-- preenchido depois pela admin; vazio = botão escondido para as membros).
CREATE TABLE IF NOT EXISTS public.community_settings (
  key text PRIMARY KEY CHECK (char_length(key) BETWEEN 1 AND 80),
  value text NOT NULL DEFAULT '' CHECK (char_length(value) <= 1000),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_materials, public.community_settings TO authenticated;
GRANT ALL ON public.community_materials, public.community_settings TO service_role;
ALTER TABLE public.community_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members read community materials" ON public.community_materials;
CREATE POLICY "Members read community materials" ON public.community_materials FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins add community materials" ON public.community_materials;
CREATE POLICY "Admins add community materials" ON public.community_materials FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins update community materials" ON public.community_materials;
CREATE POLICY "Admins update community materials" ON public.community_materials FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins delete community materials" ON public.community_materials;
CREATE POLICY "Admins delete community materials" ON public.community_materials FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Members read community settings" ON public.community_settings;
CREATE POLICY "Members read community settings" ON public.community_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins add community settings" ON public.community_settings;
CREATE POLICY "Admins add community settings" ON public.community_settings FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins update community settings" ON public.community_settings;
CREATE POLICY "Admins update community settings" ON public.community_settings FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins delete community settings" ON public.community_settings;
CREATE POLICY "Admins delete community settings" ON public.community_settings FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX IF NOT EXISTS community_materials_created_idx ON public.community_materials (created_at DESC);
INSERT INTO public.community_settings (key, value) VALUES ('b4you_invite_url', '')
ON CONFLICT (key) DO NOTHING;

-- Bucket privado dos vídeos prontos: membros logadas assistem/baixam por URL
-- assinada; só admin envia, troca ou apaga arquivo.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('community-materials', 'community-materials', false, 209715200,
        ARRAY['video/mp4', 'video/quicktime', 'video/webm'])
ON CONFLICT (id) DO UPDATE
  SET public = false,
      file_size_limit = 209715200,
      allowed_mime_types = ARRAY['video/mp4', 'video/quicktime', 'video/webm'];
DROP POLICY IF EXISTS "Members read community material files" ON storage.objects;
CREATE POLICY "Members read community material files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'community-materials');
DROP POLICY IF EXISTS "Admins upload community material files" ON storage.objects;
CREATE POLICY "Admins upload community material files" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'community-materials' AND (select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins update community material files" ON storage.objects;
CREATE POLICY "Admins update community material files" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'community-materials' AND (select public.has_role((select auth.uid()), 'admin'))) WITH CHECK (bucket_id = 'community-materials' AND (select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins delete community material files" ON storage.objects;
CREATE POLICY "Admins delete community material files" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'community-materials' AND (select public.has_role((select auth.uid()), 'admin')));
