-- Paid-access gate + atomic monthly AI credit reservations.
-- Browser clients may read only their own usage. Reservations happen through
-- service-role-only RPCs called by authenticated server functions, so a user
-- cannot reset, lower, or bypass their own usage from the browser.

CREATE TABLE IF NOT EXISTS public.ai_monthly_usage (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  usage_month date NOT NULL,
  credits_used integer NOT NULL DEFAULT 0 CHECK (credits_used >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, usage_month)
);

GRANT SELECT ON public.ai_monthly_usage TO authenticated;
GRANT ALL ON public.ai_monthly_usage TO service_role;
ALTER TABLE public.ai_monthly_usage ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Users can read their own AI usage" ON public.ai_monthly_usage;
CREATE POLICY "Users can read their own AI usage"
  ON public.ai_monthly_usage
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_active_tarte_access(p_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    public.has_role(p_user_id, 'admin')
    OR EXISTS (
      SELECT 1
      FROM public.user_subscriptions AS subscription
      WHERE subscription.user_id = p_user_id
        AND subscription.status = 'active'
        AND (subscription.current_period_start IS NULL OR subscription.current_period_start <= now())
        AND (subscription.current_period_end IS NULL OR subscription.current_period_end > now())
    );
$$;

REVOKE ALL ON FUNCTION public.has_active_tarte_access(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_active_tarte_access(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_ai_credits(
  p_user_id uuid,
  p_credits integer,
  p_limit integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_month date := date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_used integer;
BEGIN
  IF p_credits IS NULL OR p_credits <= 0 OR p_limit IS NULL OR p_limit <= 0 THEN
    RAISE EXCEPTION 'invalid AI credit reservation';
  END IF;

  IF public.has_role(p_user_id, 'admin') THEN
    RETURN jsonb_build_object('status', 'ok', 'admin', true, 'used', 0, 'limit', p_limit);
  END IF;

  IF NOT public.has_active_tarte_access(p_user_id) THEN
    RETURN jsonb_build_object('status', 'no_access', 'admin', false, 'used', 0, 'limit', p_limit);
  END IF;

  INSERT INTO public.ai_monthly_usage AS usage (user_id, usage_month, credits_used)
  VALUES (p_user_id, v_month, p_credits)
  ON CONFLICT (user_id, usage_month) DO UPDATE
    SET credits_used = usage.credits_used + EXCLUDED.credits_used,
        updated_at = now()
    WHERE usage.credits_used + EXCLUDED.credits_used <= p_limit
  RETURNING credits_used INTO v_used;

  IF v_used IS NULL THEN
    SELECT credits_used INTO v_used
    FROM public.ai_monthly_usage
    WHERE user_id = p_user_id AND usage_month = v_month;
    RETURN jsonb_build_object(
      'status', 'quota_exceeded',
      'admin', false,
      'used', COALESCE(v_used, 0),
      'limit', p_limit
    );
  END IF;

  RETURN jsonb_build_object('status', 'ok', 'admin', false, 'used', v_used, 'limit', p_limit);
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_ai_credits(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_ai_credits(uuid, integer, integer) TO service_role;

-- Reserve the existing three-per-day fal.ai slot and the monthly credits in
-- one transaction. A daily-limit refusal must not consume monthly credits,
-- and a credit refusal must not consume the daily fal.ai slot.
CREATE OR REPLACE FUNCTION public.reserve_fal_video_with_credits(
  p_user_id uuid,
  p_credits integer,
  p_limit integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_day date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  v_daily_used integer;
  v_credit_result jsonb;
BEGIN
  IF NOT public.has_active_tarte_access(p_user_id) THEN
    RETURN jsonb_build_object('status', 'no_access', 'daily_used', 0, 'used', 0, 'limit', p_limit);
  END IF;

  INSERT INTO public.fal_video_daily_usage (user_id, usage_date, used)
  VALUES (p_user_id, v_day, 0)
  ON CONFLICT (user_id, usage_date) DO NOTHING;

  SELECT used INTO v_daily_used
  FROM public.fal_video_daily_usage
  WHERE user_id = p_user_id AND usage_date = v_day
  FOR UPDATE;

  IF v_daily_used >= 3 THEN
    RETURN jsonb_build_object(
      'status', 'daily_limit',
      'daily_used', v_daily_used,
      'used', 0,
      'limit', p_limit
    );
  END IF;

  v_credit_result := public.reserve_ai_credits(p_user_id, p_credits, p_limit);
  IF v_credit_result ->> 'status' <> 'ok' THEN
    RETURN v_credit_result || jsonb_build_object('daily_used', v_daily_used);
  END IF;

  UPDATE public.fal_video_daily_usage
  SET used = used + 1, updated_at = now()
  WHERE user_id = p_user_id AND usage_date = v_day
  RETURNING used INTO v_daily_used;

  RETURN v_credit_result || jsonb_build_object('daily_used', v_daily_used);
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_fal_video_with_credits(uuid, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_fal_video_with_credits(uuid, integer, integer) TO service_role;

COMMENT ON TABLE public.ai_monthly_usage IS
  'Atomic monthly AI credit reservations. Reservations are retained after uncertain provider failures to prevent duplicate billable requests.';
