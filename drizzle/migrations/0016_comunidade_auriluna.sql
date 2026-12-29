-- Comunidade Auriluna: mural de dicas (posts só de admin) e comentários das membros.
-- Entrada gratuita com cadastro por e-mail; a IA continua só para assinantes.
CREATE TABLE IF NOT EXISTS public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  author_name text NOT NULL DEFAULT 'Auriluna' CHECK (char_length(author_name) BETWEEN 1 AND 80),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 140),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.community_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_name text NOT NULL DEFAULT '' CHECK (char_length(author_name) <= 80),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1000),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.community_posts, public.community_comments TO authenticated;
GRANT ALL ON public.community_posts, public.community_comments TO service_role;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Members read community posts" ON public.community_posts;
CREATE POLICY "Members read community posts" ON public.community_posts FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins add community posts" ON public.community_posts;
CREATE POLICY "Admins add community posts" ON public.community_posts FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins update community posts" ON public.community_posts;
CREATE POLICY "Admins update community posts" ON public.community_posts FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Admins delete community posts" ON public.community_posts;
CREATE POLICY "Admins delete community posts" ON public.community_posts FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
DROP POLICY IF EXISTS "Members read community comments" ON public.community_comments;
CREATE POLICY "Members read community comments" ON public.community_comments FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Members comment as themselves" ON public.community_comments;
CREATE POLICY "Members comment as themselves" ON public.community_comments FOR INSERT TO authenticated WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Members edit own comments" ON public.community_comments;
CREATE POLICY "Members edit own comments" ON public.community_comments FOR UPDATE TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Members delete own comments or admins moderate" ON public.community_comments;
CREATE POLICY "Members delete own comments or admins moderate" ON public.community_comments FOR DELETE TO authenticated USING (user_id = (select auth.uid()) OR (select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX IF NOT EXISTS community_posts_created_idx ON public.community_posts (created_at DESC);
CREATE INDEX IF NOT EXISTS community_comments_post_idx ON public.community_comments (post_id, created_at);

INSERT INTO public.community_posts (author_name, title, body)
SELECT * FROM (VALUES
  ('Tereza · Auriluna', 'Bem-vinda à Comunidade Auriluna 🌙', 'Que bom te ver aqui! Esta comunidade é gratuita: aqui a gente troca dicas para postar no TikTok, melhorar o perfil e criar vídeos com constância, sem promessa de ganho fácil. Se apresenta nos comentários: qual é o seu nicho e o que você vende ou quer vender?'),
  ('Auriana · Auriluna', 'Dica 1: poste mesmo sem aparecer', 'Você não precisa mostrar o rosto para começar. Um vídeo simples funciona: mostre o produto na mão, fale o benefício principal em uma frase e termine com uma pergunta para o povo comentar. Constância vale mais que perfeição: um vídeo por dia, mesmo curtinho, ensina o algoritmo e você mesma.'),
  ('Auriana · Auriluna', 'Dica 2: arrume seu perfil em 10 minutos', 'Foto clara, nome fácil de lembrar e uma bio que diz o que você faz e para quem. Exemplo: "Achadinhos para casa | posto todo dia". Deixe um link só, o mais importante. Perfil arrumado passa confiança e faz a pessoa ficar.'),
  ('Auriana · Auriluna', 'Dica 3: ideia de vídeo para hoje', 'Pegue um produto que você usa em casa e grave: "3 coisas que eu não sabia antes de usar isso". Mostre cada uma em poucos segundos e pergunte no final: "Você já conhecia?" Pergunta simples no fim é o que faz o povo comentar.') AS seed(author_name, title, body)
WHERE NOT EXISTS (SELECT 1 FROM public.community_posts);
