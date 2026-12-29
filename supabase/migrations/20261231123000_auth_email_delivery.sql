-- Keep acceptance and delivery as distinct events. Retryable 429 responses
-- already have a dedicated queue status and must not consume the retry budget.
ALTER TABLE public.email_send_log DROP CONSTRAINT IF EXISTS email_send_log_status_check;
ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_status_check
  CHECK (status IN ('pending','sent','delivered','delayed','rate_limited','suppressed','failed','bounced','complained','dlq'));

CREATE UNIQUE INDEX IF NOT EXISTS email_send_log_webhook_event
  ON public.email_send_log ((metadata->>'event_id'), recipient_email)
  WHERE metadata->>'provider' = 'resend' AND metadata->>'event_id' IS NOT NULL;

-- Preserve the existing verified administrator gate and grants. Only return
-- aggregate counts. A provider event may arrive before its send record.
CREATE OR REPLACE FUNCTION public.admin_launch_health(p_summary boolean DEFAULT false) RETURNS jsonb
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
        AND status IN ('sent','delivered','delayed','rate_limited','failed','bounced','suppressed','complained','dlq') GROUP BY status
    ) e), '{}'::jsonb),
    'authEmail', CASE WHEN p_summary THEN '{}'::jsonb ELSE coalesce((SELECT jsonb_object_agg(template_name, counts) FROM (
      SELECT template_name, jsonb_build_object(
        'accepted', count(*) FILTER (WHERE status = 'sent'),
        'failed', count(*) FILTER (WHERE status = 'failed' OR EXISTS (
          SELECT 1 FROM public.email_send_log event WHERE event.message_id = request.message_id
            AND event.template_name = 'system' AND event.status IN ('failed','bounced','suppressed')
        )),
        'delivered', count(*) FILTER (WHERE status = 'sent' AND EXISTS (
          SELECT 1 FROM public.email_send_log event WHERE event.message_id = request.message_id
            AND event.status = 'delivered'
        ))
      ) AS counts FROM public.email_send_log request
      WHERE request.created_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
        AND template_name IN ('signup','recovery','mfa') AND status IN ('sent','failed')
      GROUP BY template_name
    ) t), '{}'::jsonb) END,
    'failures', coalesce((SELECT jsonb_object_agg(kind, incidents) FROM pulse_metrics.failures
      WHERE day = (now() AT TIME ZONE 'UTC')::date), '{}'::jsonb)
  );
END;
$$;
