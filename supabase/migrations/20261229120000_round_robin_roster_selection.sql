BEGIN;

-- Only the authenticated schedule planner can submit a prepared rotation.
-- A host editing a draft with no courts can also change its roster without
-- accidentally publishing a schedule or requiring four players.
CREATE OR REPLACE FUNCTION public.rr_apply_roster_selection(
  p_request_id uuid, p_event_id uuid, p_actor_id uuid, p_expected_version integer,
  p_additions jsonb, p_reason text, p_draft_only boolean DEFAULT false,
  p_remove text DEFAULT NULL, p_regenerate_from_round integer DEFAULT NULL,
  p_num_courts integer DEFAULT NULL, p_num_rounds integer DEFAULT NULL,
  p_games_per_player integer DEFAULT NULL, p_schedule jsonb DEFAULT NULL,
  p_impact jsonb DEFAULT NULL, p_allocation jsonb DEFAULT NULL
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  e public.round_robin_events%ROWTYPE;
  existing public.round_robin_players%ROWTYPE;
  seat text;
  player uuid;
  guest uuid;
  impact jsonb := coalesce(p_impact, '{}'::jsonb) || jsonb_build_object('roster_additions', p_additions);
  audit_players jsonb := '[]'::jsonb;
  returning_count integer := 0;
  result jsonb;
BEGIN
  SELECT * INTO e FROM public.round_robin_events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'RR_EVENT_NOT_FOUND'; END IF;
  IF p_actor_id IS NULL OR public.can_manage_round_robin(p_event_id,p_actor_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'RR_UNAUTHORIZED';
  END IF;
  IF p_draft_only IS NULL OR jsonb_typeof(p_additions) IS DISTINCT FROM 'array'
     OR (p_remove IS NOT NULL AND NOT p_draft_only)
     OR (p_remove IS NULL AND jsonb_array_length(p_additions) = 0) THEN
    RAISE EXCEPTION 'RR_INVALID_ROSTER';
  END IF;

  -- The rebuild fingerprints the full command, including the new identities.
  -- Replay before touching any players, including those now active.
  IF NOT p_draft_only AND EXISTS (
    SELECT 1 FROM public.rr_schedule_mutation_requests WHERE request_id = p_request_id
  ) THEN
    RETURN public.rr_apply_schedule_rebuild(p_request_id,p_event_id,p_actor_id,p_expected_version,
      p_regenerate_from_round,p_num_courts,p_num_rounds,p_games_per_player,p_schedule,
      impact,p_reason,NULL,p_allocation);
  END IF;
  IF p_expected_version IS DISTINCT FROM coalesce(e.schedule_version,0) THEN
    RAISE EXCEPTION 'RR_STALE_VERSION';
  END IF;
  IF coalesce(e.voided,false) OR e.status::text NOT IN ('draft','live') THEN
    RAISE EXCEPTION 'RR_EVENT_CLOSED';
  END IF;
  IF p_draft_only AND (e.status::text <> 'draft' OR EXISTS (
    SELECT 1 FROM public.round_robin_schedule WHERE event_id=p_event_id
      AND voided_at IS NULL AND superseded_by_schedule_id IS NULL
  )) THEN RAISE EXCEPTION 'RR_STALE_VERSION'; END IF;

  -- Match the rebuild's lock order. Two hosts on different events must
  -- not both take a row-exclusive lock and then try to upgrade it.
  IF NOT p_draft_only THEN
    LOCK TABLE public.round_robin_players IN SHARE ROW EXCLUSIVE MODE;
  END IF;

  IF p_remove IS NOT NULL THEN
    UPDATE public.round_robin_players
       SET active=false, status='removed', registration_status=NULL, withdrawn_at=now(),
           withdrawal_reason=p_reason, updated_by=p_actor_id, updated_at=now()
     WHERE event_id=p_event_id AND active
       AND CASE WHEN player_id IS NOT NULL THEN 'p:'||player_id::text ELSE 'g:'||guest_player_id::text END=p_remove;
    IF NOT FOUND THEN RAISE EXCEPTION 'RR_STALE_VERSION'; END IF;
  END IF;

  FOR seat IN SELECT jsonb_array_elements_text(p_additions) LOOP
    IF seat IS NULL OR seat !~ '^[pg]:[0-9a-f-]{36}$' OR seat=p_remove THEN
      RAISE EXCEPTION 'RR_INVALID_ROSTER';
    END IF;
    player := CASE WHEN left(seat,2)='p:' THEN substr(seat,3)::uuid END;
    guest := CASE WHEN left(seat,2)='g:' THEN substr(seat,3)::uuid END;
    IF player IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=player) THEN
      RAISE EXCEPTION 'RR_INVALID_ROSTER:Unknown player';
    END IF;
    SELECT * INTO existing FROM public.round_robin_players
      WHERE event_id=p_event_id AND (player_id=player OR guest_player_id=guest) FOR UPDATE;
    IF FOUND THEN
      IF existing.active THEN RAISE EXCEPTION 'RR_STALE_VERSION'; END IF;
      UPDATE public.round_robin_players
         SET status='active', active=true, registration_status='confirmed',
             withdrawn_at=NULL, withdrawal_reason=NULL, effective_round=NULL,
             updated_by=p_actor_id, updated_at=now()
       WHERE id=existing.id;
      returning_count := returning_count+1;
    ELSE
      IF guest IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.guest_players g WHERE g.id=guest AND
          (g.created_by=e.organizer_id OR g.group_id=e.group_id
           OR public.has_role(p_actor_id,'admin'::public.app_role))
      ) THEN RAISE EXCEPTION 'RR_UNAUTHORIZED:Guest unavailable'; END IF;
      INSERT INTO public.round_robin_players(event_id,player_id,guest_player_id,status,active,
        registration_status,effective_round,updated_by)
        VALUES(p_event_id,player,guest,'active',true,'confirmed',p_regenerate_from_round,p_actor_id);
    END IF;
    audit_players := audit_players || jsonb_build_array(jsonb_build_object(
      'player_id',player,'guest_player_id',guest,'was_reactivated',existing.id IS NOT NULL));
  END LOOP;

  IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(p_additions) AS added(identity_key)
             WHERE added.identity_key LIKE 'g:%') THEN
    UPDATE public.round_robin_events SET rating_eligible=false,
      rating_exclusion_reason=coalesce(rating_exclusion_reason,'Guest added to Round Robin'),updated_at=now()
      WHERE id=p_event_id;
  END IF;

  IF p_draft_only THEN
    UPDATE public.round_robin_events SET schedule_version=p_expected_version+1, updated_at=now()
      WHERE id=p_event_id;
    result := jsonb_build_object('schedule_version',p_expected_version+1);
  ELSE
    -- Any conflict, invalid plan or audit failure rolls back the whole batch.
    result := public.rr_apply_schedule_rebuild(p_request_id,p_event_id,p_actor_id,p_expected_version,
      p_regenerate_from_round,p_num_courts,p_num_rounds,p_games_per_player,p_schedule,
      impact,p_reason,NULL,p_allocation);
  END IF;
  INSERT INTO public.round_robin_audit(event_id,editor_id,change_type,changes,reason)
    VALUES(p_event_id,p_actor_id,CASE WHEN p_remove IS NULL THEN 'player_add' ELSE 'roster_adjusted' END,
      jsonb_build_object('request_id',p_request_id,'players',audit_players,'removed',p_remove,
        'added_count',jsonb_array_length(p_additions),'reactivated_count',returning_count),p_reason);
  RETURN result;
END; $$;

REVOKE ALL ON FUNCTION public.rr_apply_roster_selection(uuid,uuid,uuid,integer,jsonb,text,boolean,text,integer,integer,integer,integer,jsonb,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rr_apply_roster_selection(uuid,uuid,uuid,integer,jsonb,text,boolean,text,integer,integer,integer,integer,jsonb,jsonb,jsonb) TO service_role;

COMMIT;
