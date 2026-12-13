REVOKE ALL ON public.video_motion_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.video_motion_jobs TO authenticated;
GRANT ALL ON public.video_motion_jobs TO service_role;