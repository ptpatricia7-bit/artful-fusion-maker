CREATE TABLE public.video_motion_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, provider_id text UNIQUE, storage_path text, status text NOT NULL DEFAULT 'submitting' CHECK (status IN ('submitting', 'queued', 'in_progress', 'completed', 'failed', 'unknown')), created_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT ON public.video_motion_jobs TO authenticated;
GRANT ALL ON public.video_motion_jobs TO service_role;
ALTER TABLE public.video_motion_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users read own motion jobs" ON public.video_motion_jobs FOR SELECT TO authenticated USING (user_id = (select auth.uid()));
CREATE INDEX video_motion_jobs_user_created_idx ON public.video_motion_jobs(user_id, created_at DESC);
CREATE UNIQUE INDEX video_motion_jobs_one_active_idx ON public.video_motion_jobs(user_id) WHERE status IN ('submitting','queued','in_progress','unknown');
CREATE POLICY "Owners read motion video files" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'motion-videos' AND (storage.foldername(name))[1] = (select auth.uid())::text);