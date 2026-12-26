-- Check the exact match version shown to the caller under the same row lock as
-- the write. Existing score functions still own eligibility, status and audit rules.
CREATE OR REPLACE FUNCTION public.apply_league_match_review(
  p_match_id uuid,
  p_expected_updated_at timestamptz,
  p_action text,
  p_team_a_score integer DEFAULT NULL,
  p_team_b_score integer DEFAULT NULL,
  p_reason text DEFAULT NULL,
  p_winner_team_id uuid DEFAULT NULL
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  v_user uuid := auth.uid();
  v_updated_at timestamptz;
BEGIN
  IF v_user IS NULL OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Please sign in and complete the required verification.' USING ERRCODE = '42501';
  END IF;

  SELECT m.updated_at INTO v_updated_at
    FROM public.league_matches m
    WHERE m.id = p_match_id AND (
      public.is_league_admin(m.league_id, v_user)
      OR (p_action IN ('submit', 'confirm', 'dispute') AND public.player_is_in_league_match(m.id))
    ) FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This match is unavailable or you cannot perform this action.' USING ERRCODE = '42501';
  END IF;
  IF p_expected_updated_at IS NULL OR v_updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RAISE EXCEPTION 'This match changed. Review the latest result and try again.' USING ERRCODE = '40001';
  END IF;

  CASE p_action
    WHEN 'submit' THEN
      PERFORM public.submit_league_match_score(p_match_id, p_team_a_score, p_team_b_score);
    WHEN 'confirm' THEN
      PERFORM public.confirm_league_match_score(p_match_id, p_team_a_score, p_team_b_score);
    WHEN 'dispute' THEN
      PERFORM public.dispute_league_match(p_match_id, p_reason);
    WHEN 'resolve' THEN
      PERFORM public.resolve_league_match_dispute(p_match_id, p_team_a_score, p_team_b_score, p_reason);
    WHEN 'forfeit' THEN
      PERFORM public.forfeit_league_match(p_match_id, p_winner_team_id, p_reason);
    ELSE
      RAISE EXCEPTION 'Unknown league match action.' USING ERRCODE = '22023';
  END CASE;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.apply_league_match_review(uuid,timestamptz,text,integer,integer,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.apply_league_match_review(uuid,timestamptz,text,integer,integer,text,uuid) TO authenticated;
NOTIFY pgrst, 'reload schema';
