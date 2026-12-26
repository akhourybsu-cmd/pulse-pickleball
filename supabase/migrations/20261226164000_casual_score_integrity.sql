BEGIN;

-- The casual recorder writes rating_eligible (also false for guests), while
-- the rating engine reads count_for_rating. Honor an opt-out before insert
-- and again when a pending game from an older client becomes a result.
CREATE FUNCTION public.respect_casual_rating_opt_out()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' OR OLD.status = 'pending' THEN
    NEW.count_for_rating := false;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.respect_casual_rating_opt_out() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER respect_casual_rating_opt_out
BEFORE INSERT OR UPDATE OF status ON public.matches
FOR EACH ROW WHEN (
  NEW.match_type = 'casual' AND coalesce(NEW.source, 'manual') IN ('manual', 'casual')
  AND NEW.rating_eligible IS FALSE AND NEW.count_for_rating IS DISTINCT FROM false
)
EXECUTE FUNCTION public.respect_casual_rating_opt_out();

-- Save just the signed-in player's outstanding vote. The usual RLS policies
-- and approval triggers own access, the confirmation threshold and ratings.
CREATE FUNCTION public.confirm_pending_match_score(
  p_match_id uuid, p_player_id uuid, p_team integer, p_team1_score integer, p_team2_score integer
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  result_status text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_player_id OR NOT EXISTS (
    SELECT 1 FROM public.match_approvals
    WHERE match_id = p_match_id AND player_id = p_player_id AND approved IS NULL
  ) THEN
    RETURN 'changed';
  END IF;

  -- Two players confirming together must see each other's votes before
  -- the threshold is counted. Only serialize requests for this match.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pulse:confirm:' || p_match_id::text, 0));

  UPDATE public.match_approvals a SET approved = true, approved_at = now()
  WHERE a.match_id = p_match_id AND a.player_id = p_player_id AND a.approved IS NULL
    AND EXISTS (
      SELECT 1 FROM public.matches m
      JOIN public.match_participants mp ON mp.match_id = m.id
      WHERE m.id = p_match_id AND m.status = 'pending' AND m.voided IS NOT TRUE
        AND m.team1_score = p_team1_score AND m.team2_score = p_team2_score
        AND mp.player_id = p_player_id AND mp.team = p_team
    );
  IF NOT FOUND THEN RETURN 'changed'; END IF;

  SELECT status INTO result_status FROM public.matches WHERE id = p_match_id;
  RETURN result_status;
END;
$$;
REVOKE ALL ON FUNCTION public.confirm_pending_match_score(uuid, uuid, integer, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_pending_match_score(uuid, uuid, integer, integer, integer) TO authenticated;
COMMIT;
