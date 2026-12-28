-- Only the server can close a report or assign its reviewer. Keep existing
-- reporter reads and the original chat insert payload compatible.
REVOKE UPDATE, INSERT ON public.message_reports FROM PUBLIC, anon, authenticated;
GRANT INSERT (reporter_id, reported_user_id, conversation_id, message_id, reason, details)
  ON public.message_reports TO authenticated;

CREATE FUNCTION public.admin_review_message_report(p_report uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE actor uuid := auth.uid();
BEGIN
  IF actor IS NULL OR public.has_role(actor, 'admin'::public.app_role) IS NOT TRUE
    OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified administrator access required' USING ERRCODE='42501';
  END IF;
  UPDATE public.message_reports SET status = 'reviewed', reviewed_at = now(), reviewed_by = actor
    WHERE id = p_report AND status = 'open' AND reported_user_id <> actor;
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_review_message_report(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_message_report(uuid) TO authenticated;

-- An admin who is the subject of a report cannot read it in the queue.
CREATE POLICY message_report_independent_review ON public.message_reports AS RESTRICTIVE
  FOR SELECT TO authenticated USING (reported_user_id <> auth.uid());
