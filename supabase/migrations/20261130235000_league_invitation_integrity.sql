BEGIN;

-- Confirm the preview target under the same lock that guards enrollment.
CREATE OR REPLACE FUNCTION public.join_league_by_code(p_code text, p_expected_league_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_user uuid := auth.uid();
  v_league uuid;
  v_season uuid;
  v_member public.league_members%ROWTYPE;
  v_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;
  SELECT id INTO v_league FROM public.leagues
    WHERE lower(invite_code) = lower(trim(p_code))
      AND visibility <> 'admin_only' AND status = 'active'
      AND (p_expected_league_id IS NULL OR id = p_expected_league_id)
    FOR UPDATE;
  IF v_league IS NULL THEN
    RAISE EXCEPTION 'This league is not accepting invitations' USING ERRCODE = '02000';
  END IF;

  SELECT id INTO v_season FROM public.league_seasons
    WHERE league_id = v_league AND status = 'active'
      AND (registration_deadline IS NULL OR registration_deadline >= CURRENT_DATE)
    ORDER BY start_date DESC NULLS LAST, created_at DESC, id LIMIT 1;
  IF v_season IS NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.league_members WHERE league_id = v_league
        AND user_id = v_user AND status = 'active'
        AND (season_id IS NULL OR season_id IN (
          SELECT id FROM public.league_seasons WHERE league_id = v_league AND status = 'active'
        ))
    ) THEN RETURN v_league; END IF;
    RAISE EXCEPTION 'Registration is not open. Ask the organizer about the next season.' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_member FROM public.league_members
    WHERE league_id = v_league AND season_id = v_season AND user_id = v_user FOR UPDATE;
  IF v_member.id IS NOT NULL THEN
    IF v_member.status = 'active' THEN RETURN v_league; END IF;
    RAISE EXCEPTION 'Ask the organizer to approve or restore your membership for this season' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.league_members (league_id, season_id, user_id, role, status)
    VALUES (v_league, v_season, v_user, 'player', 'active') RETURNING id INTO v_id;
  INSERT INTO public.league_audit_log (league_id, season_id, actor_user_id, action, entity_type, entity_id, new_value)
    VALUES (v_league, v_season, v_user, 'member.joined_by_code', 'member', v_id,
      jsonb_build_object('via', 'invite_code', 'season_id', v_season));
  RETURN v_league;
END; $$;

-- Older installed clients use the same enrollment rules without a preview ID.
CREATE OR REPLACE FUNCTION public.join_league_by_code(p_code text)
RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT public.join_league_by_code(p_code, NULL::uuid);
$$;

REVOKE ALL ON FUNCTION public.join_league_by_code(text), public.join_league_by_code(text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_league_by_code(text), public.join_league_by_code(text, uuid) TO authenticated, service_role;

-- Public leagues can advertise registration without exposing their season
-- records to non-members. Use the same season ordering as invitation joins.
CREATE OR REPLACE FUNCTION public.browse_league_invitations()
RETURNS TABLE (
  id uuid, name text, description text, location text, league_type text,
  branding jsonb, invite_code text, registration_open boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT l.id, l.name, l.description, l.location, l.league_type::text, l.branding,
    l.invite_code, open_season.id IS NOT NULL
  FROM public.leagues l
  LEFT JOIN LATERAL (
    SELECT s.id FROM public.league_seasons s
    WHERE s.league_id = l.id AND s.status = 'active'
      AND (s.registration_deadline IS NULL OR s.registration_deadline >= CURRENT_DATE)
    ORDER BY s.start_date DESC NULLS LAST, s.created_at DESC, s.id LIMIT 1
  ) open_season ON true
  WHERE auth.uid() IS NOT NULL AND public.pulse_has_required_mfa()
    AND l.visibility = 'public_future' AND l.status = 'active'
    AND l.created_by <> auth.uid()
    AND (open_season.id IS NOT NULL OR NOT EXISTS (
      SELECT 1 FROM public.league_seasons s WHERE s.league_id = l.id AND s.status = 'active'
    ))
    AND NOT EXISTS (
      SELECT 1 FROM public.league_members m
      WHERE m.league_id = l.id AND m.user_id = auth.uid() AND m.status = 'active'
        AND (m.season_id IS NULL OR m.season_id = open_season.id OR open_season.id IS NULL)
    )
  ORDER BY l.name, l.id;
$$;

REVOKE ALL ON FUNCTION public.browse_league_invitations() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.browse_league_invitations() TO authenticated;

COMMIT;
