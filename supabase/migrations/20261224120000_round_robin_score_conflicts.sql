-- A score changes its own court, not the schedule version. Compare the
-- result the host reviewed while holding the same locks as roster changes.
BEGIN;

-- Keep the existing approval, guest history, rating and audit pipeline intact.
-- Only the checked entry points below may call it.
DO $$
BEGIN
  IF to_regprocedure('public.rr_apply_match_score(uuid,integer,integer)') IS NULL THEN
    ALTER FUNCTION public.submit_rr_match_score(uuid,integer,integer) RENAME TO rr_apply_match_score;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.rr_apply_match_score(uuid,integer,integer) FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.rr_save_match_score(
  p_schedule_id uuid, p_team1_score integer, p_team2_score integer,
  p_expected_schedule_version integer, p_expected_match_id uuid,
  p_expected_team1_score integer, p_expected_team2_score integer
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  e public.round_robin_events%ROWTYPE;
  s public.round_robin_schedule%ROWTYPE;
  same_result boolean;
BEGIN
  IF auth.uid() IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in and complete verification.' USING ERRCODE='42501';
  END IF;
  SELECT * INTO e FROM public.round_robin_events
    WHERE id=(SELECT event_id FROM public.round_robin_schedule WHERE id=p_schedule_id) FOR UPDATE;
  IF NOT FOUND OR NOT public.can_manage_round_robin(e.id,auth.uid()) THEN
    RAISE EXCEPTION 'Not authorized to submit scores for this event' USING ERRCODE='42501';
  END IF;
  IF p_expected_schedule_version IS DISTINCT FROM coalesce(e.schedule_version,0) THEN
    RAISE EXCEPTION 'The lineup or round changed. Refresh and review the players before saving this score.' USING ERRCODE='40001';
  END IF;
  SELECT * INTO s FROM public.round_robin_schedule WHERE id=p_schedule_id AND event_id=e.id FOR UPDATE;
  IF NOT FOUND OR s.is_bye OR coalesce(s.abandoned,false) OR s.voided_at IS NOT NULL OR s.superseded_by_schedule_id IS NOT NULL THEN
    RAISE EXCEPTION 'This match is no longer playable. Refresh the event.' USING ERRCODE='40001';
  END IF;
  IF coalesce(e.voided,false) OR e.status NOT IN ('live','completed') THEN
    RAISE EXCEPTION 'Scores can only be saved for an active or completed event.' USING ERRCODE='22023';
  END IF;

  same_result := s.team1_score IS NOT NULL AND s.team2_score IS NOT NULL
    AND s.team1_score IS NOT DISTINCT FROM p_team1_score AND s.team2_score IS NOT DISTINCT FROM p_team2_score;
  -- Completion can still attach history to an existing legacy result.
  IF NOT same_result AND e.status='live' AND (e.current_round IS NULL OR s.round_no > e.current_round) THEN
    RAISE EXCEPTION 'This round has not started. Wait for the host to start it before scoring.' USING ERRCODE='22023';
  END IF;
  IF NOT same_result AND (s.match_id IS DISTINCT FROM p_expected_match_id
      OR s.team1_score IS DISTINCT FROM p_expected_team1_score
      OR s.team2_score IS DISTINCT FROM p_expected_team2_score) THEN
    RAISE EXCEPTION 'The score changed. Refresh Pulse and review the saved result in Score corrections.' USING ERRCODE='40001';
  END IF;

  -- A retry may find the original write already committed. Verify that both
  -- records agree before treating it as success or changing an existing match.
  IF s.match_id IS NOT NULL THEN
    PERFORM 1 FROM public.matches WHERE id=s.match_id AND NOT coalesce(voided,false)
      AND team1_score IS NOT DISTINCT FROM s.team1_score AND team2_score IS NOT DISTINCT FROM s.team2_score
      FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Match history and the court result disagree. Review this match before saving.' USING ERRCODE='40001';
    END IF;
    IF same_result THEN RETURN s.match_id; END IF;
  END IF;

  RETURN public.rr_apply_match_score(p_schedule_id,p_team1_score,p_team2_score);
END $$;

-- Older clients can enter a result and retry it. Replacing a result requires
-- the prior score and match ID from the updated correction screen.
CREATE OR REPLACE FUNCTION public.submit_rr_match_score(
  p_schedule_id uuid, p_team1_score integer, p_team2_score integer, p_expected_schedule_version integer
) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
  SELECT public.rr_save_match_score(p_schedule_id,p_team1_score,p_team2_score,p_expected_schedule_version,NULL,NULL,NULL)
$$;
CREATE OR REPLACE FUNCTION public.submit_rr_match_score(
  p_schedule_id uuid, p_team1_score integer, p_team2_score integer
) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$
  SELECT public.rr_save_match_score(p_schedule_id,p_team1_score,p_team2_score,
    (SELECT coalesce(e.schedule_version,0) FROM public.round_robin_events e
       JOIN public.round_robin_schedule s ON s.event_id=e.id WHERE s.id=p_schedule_id),NULL,NULL,NULL)
$$;

REVOKE ALL ON FUNCTION public.rr_save_match_score(uuid,integer,integer,integer,uuid,integer,integer),
  public.submit_rr_match_score(uuid,integer,integer,integer), public.submit_rr_match_score(uuid,integer,integer)
  FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_save_match_score(uuid,integer,integer,integer,uuid,integer,integer),
  public.submit_rr_match_score(uuid,integer,integer,integer), public.submit_rr_match_score(uuid,integer,integer)
  TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
