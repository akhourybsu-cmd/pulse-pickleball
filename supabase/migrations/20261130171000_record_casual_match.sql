BEGIN;

CREATE FUNCTION public.record_casual_match(
  p_match_date date,
  p_format text,
  p_team1_score integer,
  p_team2_score integer,
  p_rating_eligible boolean,
  p_location text,
  p_slots jsonb
) RETURNS uuid
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  requester uuid := auth.uid();
  new_match_id uuid := gen_random_uuid();
  team_size integer;
  team1_count integer;
  team2_count integer;
  player_count integer;
  guest_count integer;
  distinct_players integer;
  distinct_guests integer;
  valid_slots boolean;
  requester_team integer;
BEGIN
  IF requester IS NULL THEN
    RAISE EXCEPTION 'Sign in to save this match.';
  END IF;
  IF p_format IS NULL OR p_format NOT IN ('singles', 'doubles')
    OR p_match_date IS NULL OR p_match_date > (now() AT TIME ZONE 'America/New_York')::date
    OR p_team1_score IS NULL OR p_team2_score IS NULL
    OR p_team1_score NOT BETWEEN 0 AND 99 OR p_team2_score NOT BETWEEN 0 AND 99
    OR abs(p_team1_score - p_team2_score) < 2 THEN
    RAISE EXCEPTION 'Check the date and final score. The winner must lead by at least two points.';
  END IF;
  IF jsonb_typeof(p_slots) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Fill both teams before saving.';
  END IF;

  team_size := CASE p_format WHEN 'singles' THEN 1 ELSE 2 END;
  IF jsonb_array_length(p_slots) <> team_size * 2 THEN
    RAISE EXCEPTION 'Fill both teams before saving.';
  END IF;
  SELECT count(*) FILTER (WHERE team = 1), count(*) FILTER (WHERE team = 2),
    count(player_id), count(guest_player_id), count(DISTINCT player_id), count(DISTINCT guest_player_id),
    bool_and(num_nonnulls(player_id, guest_player_id) = 1
      AND (guest_note IS NULL OR (guest_player_id IS NOT NULL AND char_length(guest_note) <= 300))),
    max(team) FILTER (WHERE player_id = requester)
  INTO team1_count, team2_count, player_count, guest_count, distinct_players, distinct_guests,
    valid_slots, requester_team
  FROM jsonb_to_recordset(p_slots) AS slot(team integer, player_id uuid, guest_player_id uuid, guest_note text);
  IF team1_count <> team_size OR team2_count <> team_size OR NOT valid_slots THEN
    RAISE EXCEPTION 'Fill both teams with valid players before saving.';
  END IF;
  IF player_count <> distinct_players OR guest_count <> distinct_guests THEN
    RAISE EXCEPTION 'A player can only appear once in a match.';
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_to_recordset(p_slots) AS slot(guest_player_id uuid)
    WHERE slot.guest_player_id IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.guest_players AS guest
      WHERE guest.id = slot.guest_player_id AND guest.created_by = requester
        AND guest.archived_at IS NULL AND guest.linked_user_id IS NULL
    )
  ) THEN
    RAISE EXCEPTION 'A guest is no longer available. Pick another player and try again.';
  END IF;

  INSERT INTO public.matches (
    id, match_date, team1_score, team2_score, created_by, match_type, match_format,
    other_location, status, rating_eligible
  ) VALUES (
    new_match_id, p_match_date, p_team1_score, p_team2_score, requester, 'casual', p_format,
    nullif(btrim(p_location), ''), 'pending', coalesce(p_rating_eligible, false) AND guest_count = 0
  );

  INSERT INTO public.match_participants (match_id, team, player_id, guest_player_id)
  SELECT new_match_id, team, player_id, guest_player_id
  FROM jsonb_to_recordset(p_slots) AS slot(team integer, player_id uuid, guest_player_id uuid);

  INSERT INTO public.guest_player_notes (guest_player_id, note)
  SELECT guest_player_id, btrim(guest_note)
  FROM jsonb_to_recordset(p_slots) AS slot(guest_player_id uuid, guest_note text)
  WHERE guest_note IS NOT NULL
  ON CONFLICT (guest_player_id) DO UPDATE SET note = excluded.note;

  -- Auto-confirm the recorder and their teammate. The existing approval
  -- trigger finalizes a result when its verification threshold is met.
  INSERT INTO public.match_approvals (match_id, player_id, approved, approved_at)
  SELECT new_match_id, player_id,
    CASE WHEN team = requester_team THEN true END,
    CASE WHEN team = requester_team THEN now() END
  FROM jsonb_to_recordset(p_slots) AS slot(team integer, player_id uuid)
  WHERE player_id IS NOT NULL;

  RETURN new_match_id;
END;
$$;

REVOKE ALL ON FUNCTION public.record_casual_match(date, text, integer, integer, boolean, text, jsonb)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_casual_match(date, text, integer, integer, boolean, text, jsonb)
  TO authenticated;

COMMIT;
