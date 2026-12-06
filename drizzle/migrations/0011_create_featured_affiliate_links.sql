CREATE TABLE public.featured_affiliate_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  url text NOT NULL CHECK (char_length(url) <= 500 AND url ~* '^https://'),
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.featured_affiliate_links TO authenticated;
GRANT ALL ON public.featured_affiliate_links TO service_role;
ALTER TABLE public.featured_affiliate_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed in users read affiliate links" ON public.featured_affiliate_links FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins add affiliate links" ON public.featured_affiliate_links FOR INSERT TO authenticated WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins update affiliate links" ON public.featured_affiliate_links FOR UPDATE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin'))) WITH CHECK ((select public.has_role((select auth.uid()), 'admin')));
CREATE POLICY "Admins delete affiliate links" ON public.featured_affiliate_links FOR DELETE TO authenticated USING ((select public.has_role((select auth.uid()), 'admin')));
CREATE INDEX featured_affiliate_links_position_idx ON public.featured_affiliate_links (position, created_at);