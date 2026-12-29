-- Opt-in first-touch measurement. No URLs, account identifiers or assessment values.
CREATE SCHEMA IF NOT EXISTS pulse_metrics;
REVOKE ALL ON SCHEMA pulse_metrics FROM PUBLIC, anon, authenticated;

CREATE TABLE pulse_metrics.visits (
  visit uuid PRIMARY KEY,
  first_seen timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL,
  campaign text NOT NULL,
  started boolean NOT NULL DEFAULT false,
  completed boolean NOT NULL DEFAULT false,
  verified boolean NOT NULL DEFAULT false,
  saved boolean NOT NULL DEFAULT false
);
CREATE INDEX launch_first_seen ON pulse_metrics.visits(first_seen);
CREATE TABLE pulse_metrics.failures (
  day date NOT NULL DEFAULT (now() AT TIME ZONE 'UTC')::date,
  kind text NOT NULL,
  incidents integer NOT NULL DEFAULT 1,
  last_area text NOT NULL,
  last_version text NOT NULL,
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (day, kind)
);
ALTER TABLE pulse_metrics.visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE pulse_metrics.failures ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pulse_metrics.visits, pulse_metrics.failures FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.record_launch_step(p_visit uuid, p_source text, p_campaign text, p_step text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  arrived timestamptz;
  actor uuid;
BEGIN
  IF p_visit IS NULL OR p_source IS NULL OR p_campaign IS NULL OR p_step IS NULL
    OR p_source NOT IN ('direct','instagram','facebook','meta','google','tiktok','email','partner','qr','other')
    OR (p_campaign NOT IN ('none','pilot','pilot-a','pilot-b','doubles','assessment','signup','league','organizers','other')
      AND p_campaign !~ '^p[0-9]{3}$')
    OR p_step NOT IN ('landed','started','completed','verified','saved')
  THEN RETURN false; END IF;

  SELECT first_seen INTO arrived FROM pulse_metrics.visits WHERE visit = p_visit;
  IF arrived IS NULL THEN
    -- Serialize admission only for new visits. Excess traffic drops measurements.
    PERFORM pg_advisory_xact_lock(842024, 197);
    IF (SELECT count(*) FROM pulse_metrics.visits WHERE first_seen > now() - interval '1 minute') >= 600
      THEN RETURN false; END IF;
    INSERT INTO pulse_metrics.visits(visit, source, campaign) VALUES (p_visit, p_source, p_campaign)
      ON CONFLICT DO NOTHING;
    SELECT first_seen INTO arrived FROM pulse_metrics.visits WHERE visit = p_visit;
  END IF;
  IF arrived < now() - interval '7 days' THEN RETURN false; END IF;
  IF p_step IN ('verified','saved') THEN
    actor := auth.uid();
    IF actor IS NULL OR public.pulse_has_required_mfa() IS NOT TRUE THEN RETURN false; END IF;
    IF p_step = 'verified' AND NOT EXISTS (
      SELECT 1 FROM auth.users WHERE id = actor AND email_confirmed_at IS NOT NULL AND created_at >= arrived
    ) THEN RETURN false; END IF;
    IF p_step = 'saved' AND NOT EXISTS (
      SELECT 1 FROM public.skill_assessment_attempts
      WHERE player_id = actor AND status = 'completed' AND completed_at >= arrived
    ) THEN RETURN false; END IF;
  END IF;
  IF p_step <> 'landed' THEN
    UPDATE pulse_metrics.visits SET started = started OR p_step = 'started',
      completed = completed OR p_step = 'completed', verified = verified OR p_step = 'verified',
      saved = saved OR p_step = 'saved'
    WHERE visit = p_visit;
  END IF;
  RETURN true;
END;
$$;

-- Operational signals use independent daily counters and cannot be joined to visits.
CREATE FUNCTION public.record_launch_failure(p_kind text, p_area text, p_version text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF p_kind IN ('render','signup','resend','reset','save')
    AND p_area IN ('home','assessment','account','app')
    AND p_version ~ '^[0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,3}$' THEN
    INSERT INTO pulse_metrics.failures AS f(kind,last_area,last_version) VALUES (p_kind,p_area,p_version)
      ON CONFLICT (day, kind) DO UPDATE SET incidents = f.incidents + 1,
        last_seen = now(), last_area = p_area, last_version = p_version WHERE f.incidents < 100000;
  END IF;
END;
$$;

-- Daily expiry on hosted Postgres. The date filter also applies between runs.
DO $$
BEGIN
  IF to_regnamespace('cron') IS NOT NULL THEN
    PERFORM cron.schedule('pulse_launch_expiry', '23 2 * * *', $job$
      DELETE FROM pulse_metrics.visits WHERE first_seen < now() - interval '7 days';
      DELETE FROM pulse_metrics.failures WHERE day < (now() AT TIME ZONE 'UTC')::date - 6;
    $job$);
  END IF;
END;
$$;

CREATE FUNCTION public.admin_launch_health(p_summary boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR public.has_role(auth.uid(), 'admin'::public.app_role) IS NOT TRUE
    OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified administrator access required' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object(
    'openReports', (SELECT count(*) FROM public.message_reports
      WHERE status = 'open' AND reported_user_id <> auth.uid()),
    'latest', (SELECT jsonb_build_object('area', last_area, 'version', last_version, 'kind', kind)
      FROM pulse_metrics.failures WHERE day = (now() AT TIME ZONE 'UTC')::date ORDER BY last_seen DESC LIMIT 1),
    'campaigns', CASE WHEN p_summary THEN '[]'::jsonb ELSE coalesce((SELECT jsonb_agg(c ORDER BY c.landed DESC, c.source, c.campaign) FROM (
      SELECT source, campaign, count(*) landed, count(*) FILTER (WHERE started) started,
        count(*) FILTER (WHERE completed) completed, count(*) FILTER (WHERE verified) verified,
        count(*) FILTER (WHERE saved) saved
      FROM pulse_metrics.visits WHERE first_seen >= now() - interval '7 days' GROUP BY source, campaign
    ) c), '[]'::jsonb) END,
    'email', coalesce((SELECT jsonb_object_agg(status, total) FROM (
      SELECT status, count(*) AS total FROM public.email_send_log
      WHERE created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
        AND status IN ('sent','failed','bounced','suppressed','complained','dlq') GROUP BY status
    ) e), '{}'::jsonb),
    'failures', coalesce((SELECT jsonb_object_agg(kind, incidents) FROM pulse_metrics.failures
      WHERE day = (now() AT TIME ZONE 'UTC')::date), '{}'::jsonb)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_launch_step(uuid,text,text,text), public.record_launch_failure(text,text,text),
  public.admin_launch_health(boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_launch_step(uuid,text,text,text), public.record_launch_failure(text,text,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_launch_health(boolean) TO authenticated;
