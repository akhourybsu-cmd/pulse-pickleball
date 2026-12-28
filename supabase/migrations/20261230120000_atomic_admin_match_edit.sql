BEGIN;

-- One transaction for the existing doubles editor. Keep the caller's table
-- privileges and RLS. A denied or partial change must leave the game intact.
CREATE FUNCTION public.admin_save_match_edit(
  p_match_id uuid, p_updated_at timestamptz, p_original uuid[], p_players uuid[], p_fields jsonb
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  prior public.matches%ROWTYPE;
  edited public.matches%ROWTYPE;
  lineup uuid[];
  desired uuid[];
  approvals integer;
  affected integer;
  reset_needed boolean;
  changes jsonb;
BEGIN
  IF actor IS NULL OR public.has_role(actor, 'admin'::public.app_role) IS NOT TRUE
     OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified administrator access required' USING ERRCODE='42501';
  END IF;

  SELECT * INTO prior FROM public.matches WHERE id=p_match_id FOR UPDATE;
  IF NOT FOUND OR prior.updated_at IS DISTINCT FROM p_updated_at OR prior.voided IS TRUE THEN
    RAISE EXCEPTION 'This match changed. Reopen it before editing.' USING ERRCODE='40001';
  END IF;
  SELECT array_agg(player_id ORDER BY team, player_id) INTO lineup
  FROM public.match_participants WHERE match_id=p_match_id;
  IF lineup IS DISTINCT FROM p_original OR cardinality(lineup) IS DISTINCT FROM 4
     OR array_position(lineup, NULL) IS NOT NULL OR prior.match_format='singles'
     OR (SELECT count(*) FROM public.match_participants WHERE match_id=p_match_id AND team=1) <> 2 THEN
    RAISE EXCEPTION 'Lineup changed or unavailable. Reopen the match.' USING ERRCODE='40001';
  END IF;
  IF cardinality(p_players) IS DISTINCT FROM 4 OR (SELECT count(DISTINCT uid) FROM unnest(p_players) uid) <> 4 THEN
    RAISE EXCEPTION 'Select four different players.';
  END IF;
  SELECT array_agg(player ORDER BY pos > 2, player) INTO desired
    FROM unnest(p_players) WITH ORDINALITY AS s(player, pos);
  -- Only fields from this editor can be written. Preserve all other columns.
  edited := jsonb_populate_record(prior, p_fields);
  IF edited.team1_score < 0 OR edited.team2_score < 0 OR edited.team1_score = edited.team2_score
     OR edited.match_type IS NULL OR edited.match_type NOT IN ('ladder','league','playoffs','casual') THEN
    RAISE EXCEPTION 'Check the match type and scores.';
  END IF;
  SELECT coalesce(jsonb_object_agg(field, jsonb_build_object('from',to_jsonb(prior)->field,'to',to_jsonb(edited)->field)), '{}')
    INTO changes FROM unnest(ARRAY['match_date','team1_score','team2_score','match_type','court_id',
      'other_location','event_id','round_number','event_court_number']) field
    WHERE (to_jsonb(prior)->field) IS DISTINCT FROM (to_jsonb(edited)->field);
  IF lineup <> desired THEN
    changes := changes || jsonb_build_object('participants', jsonb_build_object('from',lineup,'to',desired));
  END IF;
  IF changes = '{}' THEN RETURN false; END IF;
  reset_needed := changes ?| ARRAY['participants','team1_score','team2_score'];
  SELECT count(*) INTO approvals FROM public.match_approvals WHERE match_id=p_match_id;

  IF lineup <> desired THEN
    -- Preserve the rows and guest links of everyone who stays in the game.
    DELETE FROM public.match_participants WHERE match_id=p_match_id AND player_id <> ALL(desired);
    UPDATE public.match_participants SET team=CASE WHEN array_position(desired,player_id)<=2 THEN 1 ELSE 2 END
      WHERE match_id=p_match_id AND player_id=ANY(desired)
        AND team<>CASE WHEN array_position(desired,player_id)<=2 THEN 1 ELSE 2 END;
    INSERT INTO public.match_participants(match_id, player_id, team)
      SELECT p_match_id, player, CASE WHEN pos<=2 THEN 1 ELSE 2 END
      FROM unnest(desired) WITH ORDINALITY AS s(player,pos) WHERE player <> ALL(lineup);
    IF (SELECT array_agg(player_id ORDER BY team, player_id) FROM public.match_participants
        WHERE match_id=p_match_id) IS DISTINCT FROM desired THEN
      RAISE EXCEPTION 'Could not save the whole lineup.' USING ERRCODE='42501';
    END IF;
  END IF;
  -- Do not carry a confirmation over to a different team or score. Only
  -- matches that already use the approval workflow go back to pending.
  IF reset_needed AND approvals > 0 THEN
    UPDATE public.match_approvals SET approved=NULL, approved_at=NULL WHERE match_id=p_match_id;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected <> approvals THEN RAISE EXCEPTION 'Could not reset approvals.' USING ERRCODE='42501'; END IF;
    IF lineup <> desired THEN
      DELETE FROM public.match_approvals WHERE match_id=p_match_id AND player_id <> ALL(desired);
      INSERT INTO public.match_approvals(match_id, player_id, approved)
        SELECT p_match_id, player, NULL FROM unnest(desired) player WHERE player <> ALL(lineup);
      IF (SELECT count(*) FROM public.match_approvals WHERE match_id=p_match_id AND player_id <> ALL(desired)) > 0 THEN
        RAISE EXCEPTION 'Could not update approval roster.' USING ERRCODE='42501';
      END IF;
    END IF;
  END IF;
  UPDATE public.matches SET match_date=edited.match_date, team1_score=edited.team1_score, team2_score=edited.team2_score,
    match_type=edited.match_type, court_id=edited.court_id, other_location=edited.other_location, event_id=edited.event_id,
    round_number=edited.round_number, event_court_number=edited.event_court_number, updated_at=now(),
    verified_by=CASE WHEN reset_needed THEN '{}' ELSE verified_by END,
    status=CASE WHEN reset_needed AND approvals>0 THEN 'pending' ELSE status END,
    verification_status=CASE WHEN reset_needed AND approvals>0 THEN 'pending' ELSE verification_status END
    WHERE id=p_match_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Could not save match.' USING ERRCODE='42501'; END IF;
  INSERT INTO public.match_edits(match_id, editor_id, changes, reason)
    VALUES (p_match_id, actor, changes, CASE WHEN reset_needed THEN 'Verification cleared due to edit' END);
  PERFORM public.recalculate_all_ratings_authenticated();
  RETURN reset_needed;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_save_match_edit(uuid,timestamptz,uuid[],uuid[],jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_match_edit(uuid,timestamptz,uuid[],uuid[],jsonb) TO authenticated;

COMMIT;
