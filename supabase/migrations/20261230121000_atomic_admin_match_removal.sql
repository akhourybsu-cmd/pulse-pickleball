BEGIN;

-- Keep the existing match permissions and confirmations. Any failure,
-- including a stale version or a rejected audit insert, rolls back the change.
CREATE FUNCTION public.admin_void_or_delete_match(
  p_match_id uuid, p_updated_at timestamptz, p_action text, p_reason text
) RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  prior public.matches%ROWTYPE;
BEGIN
  IF actor IS NULL OR public.has_role(actor, 'admin'::public.app_role) IS NOT TRUE
     OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified administrator access required' USING ERRCODE='42501';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('void','delete') OR nullif(btrim(p_reason), '') IS NULL THEN
    RAISE EXCEPTION 'Choose an action and enter a reason.';
  END IF;
  SELECT * INTO prior FROM public.matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND OR prior.updated_at IS DISTINCT FROM p_updated_at OR (p_action='void' AND prior.voided IS TRUE) THEN
    RAISE EXCEPTION 'This match changed. Reopen it before editing.' USING ERRCODE='40001';
  END IF;

  IF p_action='void' THEN
    UPDATE public.matches SET voided=true, voided_by=actor, voided_at=now(), void_reason=btrim(p_reason), updated_at=now()
      WHERE id=p_match_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Could not void match.' USING ERRCODE='42501'; END IF;
    INSERT INTO public.match_edits(match_id, editor_id, changes, reason)
      VALUES (p_match_id, actor, '{"voided":{"from":false,"to":true}}', btrim(p_reason));
  ELSE
    DELETE FROM public.matches WHERE id=p_match_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Could not delete match.' USING ERRCODE='42501'; END IF;
    -- match_edits cascades on deletion. Keep only the required audit metadata
    -- in the existing administrator log, without a copy of the deleted game.
    INSERT INTO public.admin_audit_log(admin_user_id, action, resource_type, resource_id, details)
      VALUES (actor, 'delete_match', 'match', p_match_id::text, jsonb_build_object('reason', btrim(p_reason)));
  END IF;
  PERFORM public.recalculate_all_ratings_authenticated();
END;
$$;
REVOKE ALL ON FUNCTION public.admin_void_or_delete_match(uuid,timestamptz,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_void_or_delete_match(uuid,timestamptz,text,text) TO authenticated;

COMMIT;
