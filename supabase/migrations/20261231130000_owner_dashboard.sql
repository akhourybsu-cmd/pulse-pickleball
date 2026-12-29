-- Keep the original owner binding. Never provision an administrator on sign-in.
BEGIN;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.user_roles WHERE role = 'admin') <> 1
    OR NOT EXISTS (
      SELECT 1 FROM public.platform_admin_identity i
      JOIN public.user_roles r ON r.user_id = i.user_id AND r.role = 'admin'
      JOIN auth.users u ON u.id = i.user_id
      WHERE i.singleton AND u.email_confirmed_at IS NOT NULL AND u.deleted_at IS NULL
    )
    OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid = 'public.user_roles'::regclass
      AND tgname = 'protect_platform_admin_identity' AND tgenabled IN ('O','A'))
    THEN RAISE EXCEPTION 'Owner binding or assignment guard is missing. No changes applied.';
  END IF;
END $$;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.user_roles, public.platform_admin_identity FROM PUBLIC, anon, authenticated;

-- A role alone is insufficient, including inside older SECURITY DEFINER RPCs.
-- Do not call has_role from here. It delegates its admin branch to this function.
CREATE FUNCTION public.platform_admin_access(p_user_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE proof jsonb;
BEGIN
  IF p_user_id IS NULL OR auth.uid() IS DISTINCT FROM p_user_id OR auth.role() IS DISTINCT FROM 'authenticated'
    OR NOT EXISTS (
      SELECT 1 FROM public.platform_admin_identity i
      JOIN public.user_roles r ON r.user_id = i.user_id AND r.role = 'admin'
      JOIN auth.users u ON u.id = i.user_id
      WHERE i.singleton AND i.user_id = p_user_id AND u.email_confirmed_at IS NOT NULL
        AND u.deleted_at IS NULL AND (u.banned_until IS NULL OR u.banned_until <= now())
    ) THEN RETURN 'denied';
  END IF;
  proof := public.pulse_mfa_status();
  IF proof->>'userId' IS DISTINCT FROM p_user_id::text OR proof->>'sessionId' IS NULL
    OR proof->'verified' IS DISTINCT FROM 'true'::jsonb THEN RETURN 'denied'; END IF;
  IF proof->>'method' = 'none' THEN RETURN 'setup'; END IF;
  IF proof->>'method' IN ('email','authenticator') THEN RETURN 'granted'; END IF;
  RETURN 'denied';
END $$;

CREATE OR REPLACE FUNCTION public.is_platform_superadmin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.platform_admin_access(auth.uid()) = 'granted'
$$;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT CASE WHEN _role = 'admin' THEN public.platform_admin_access(_user_id) = 'granted'
    ELSE EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) END
$$;

-- Also cover policies that read role rows directly.
CREATE POLICY owner_role_visibility ON public.user_roles AS RESTRICTIVE FOR SELECT TO authenticated
  USING (role <> 'admin' OR (SELECT public.is_platform_superadmin()));

-- A single bounded aggregate. No identifiers, message text, scores, or URLs in
-- the result. Only the actor gets credit, never recipients or other players.
CREATE FUNCTION public.admin_usage(p_days integer DEFAULT 30) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  today date := (now() AT TIME ZONE 'UTC')::date;
  start_day date;
  prior_day date;
  earliest timestamptz;
BEGIN
  IF public.is_platform_superadmin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified owner access required' USING ERRCODE = '42501';
  END IF;
  IF p_days IS NULL OR p_days NOT IN (7, 30, 90) THEN
    RAISE EXCEPTION 'Choose 7, 30 or 90 days' USING ERRCODE = '22023';
  END IF;
  start_day := today - (p_days - 1);
  prior_day := start_day - p_days;
  earliest := least(prior_day, today - 29)::timestamp AT TIME ZONE 'UTC';

  RETURN (
    WITH people AS MATERIALIZED (
      SELECT u.id, (u.created_at AT TIME ZONE 'UTC')::date AS joined,
        u.email_confirmed_at IS NOT NULL AS verified,
        (u.last_sign_in_at AT TIME ZONE 'UTC')::date AS signed_in
      FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
      WHERE u.id <> auth.uid() AND u.deleted_at IS NULL AND u.created_at <= now()
        AND u.is_anonymous IS NOT TRUE AND p.is_test_account IS NOT TRUE
        AND coalesce(u.email, '') NOT ILIKE '%@pulsetest.local'
    ), appearances AS (
      -- Being named in an approved match is distinct from taking an app action.
      SELECT m.id AS match_id, mp.player_id
      FROM public.matches m JOIN public.match_participants mp ON mp.match_id = m.id
      JOIN people p ON p.id = mp.player_id
      WHERE m.status = 'approved' AND m.voided IS NOT TRUE
        AND m.created_at BETWEEN (start_day::timestamp AT TIME ZONE 'UTC') AND now()
    ), events(actor, occurred, feature) AS (
      SELECT created_by, created_at, CASE WHEN source = 'round_robin' THEN 'roundRobinScores' ELSE 'matches' END
        FROM public.matches WHERE voided IS NOT TRUE
        AND NOT EXISTS (SELECT 1 FROM public.league_matches l WHERE l.linked_match_id = matches.id)
      UNION ALL SELECT score_submitted_by, score_submitted_at, 'leagueScores' FROM public.league_matches
      UNION ALL SELECT organizer_id, created_at, 'roundRobins' FROM public.round_robin_events WHERE voided IS NOT TRUE
      UNION ALL SELECT created_by, created_at, 'leagues' FROM public.leagues
      UNION ALL SELECT created_by, created_at, CASE WHEN is_circle THEN 'circles' ELSE 'communities' END
        FROM public.groups WHERE venue_id IS NULL
      UNION ALL SELECT player_id, completed_at, 'assessments' FROM public.skill_assessment_attempts WHERE status = 'completed'
      UNION ALL SELECT sender_id, created_at, 'directMessages' FROM public.direct_messages
      UNION ALL SELECT user_id, created_at, 'groupMessages' FROM public.group_messages
      UNION ALL SELECT user_id, created_at, 'groupMessages' FROM public.channel_messages
    ), activity AS MATERIALIZED (
      SELECT actor, (occurred AT TIME ZONE 'UTC')::date AS day, feature, count(*) AS actions
      FROM events JOIN people ON people.id = actor
      WHERE occurred BETWEEN earliest AND now()
      GROUP BY 1, 2, 3
    ), by_player AS (
      SELECT actor, count(DISTINCT day) FILTER (WHERE day >= start_day) AS days,
        bool_or(day >= prior_day AND day < start_day) AS previous,
        max(day) AS latest
      FROM activity GROUP BY actor
    ), records AS (
      SELECT day, count(DISTINCT actor) AS engaged, sum(actions) AS actions FROM activity GROUP BY day
    ), registrations AS (
      SELECT joined AS day, count(*) AS signups FROM people WHERE joined >= prior_day GROUP BY joined
    ), days AS (
      SELECT today - n AS day, coalesce(engaged, 0) AS engaged, coalesce(actions, 0) AS actions,
        coalesce(signups, 0) AS signups
      FROM generate_series(0, p_days * 2 - 1) AS n
      LEFT JOIN records ON records.day = today - n
      LEFT JOIN registrations ON registrations.day = today - n
    ), by_feature AS (
      SELECT feature, count(DISTINCT actor) FILTER (WHERE day >= start_day) AS players,
        coalesce(sum(actions) FILTER (WHERE day >= start_day), 0) AS actions,
        coalesce(sum(actions) FILTER (WHERE day < start_day), 0) AS previous
      FROM activity WHERE day >= prior_day GROUP BY feature
    )
    SELECT jsonb_build_object(
      'asOf', now(), 'days', p_days,
      'daily', (SELECT jsonb_agg(d ORDER BY d.day) FROM days d),
      'features', coalesce((SELECT jsonb_agg(f ORDER BY f.actions DESC, f.feature) FROM by_feature f), '[]'::jsonb),
      'play', jsonb_build_object(
        'matches', (SELECT count(DISTINCT match_id) FROM appearances),
        'players', (SELECT count(DISTINCT player_id) FROM appearances),
        'multiple', (SELECT count(*) FROM (
          SELECT player_id FROM appearances GROUP BY player_id HAVING count(DISTINCT match_id) > 1
        ) recurring)
      ),
      'accounts', count(*), 'verified', count(*) FILTER (WHERE verified),
      'confirmedNew', count(*) FILTER (WHERE joined >= start_day AND verified),
      'activated', count(*) FILTER (WHERE joined >= start_day AND days > 0),
      'engaged', count(*) FILTER (WHERE days > 0),
      'previousEngaged', count(*) FILTER (WHERE previous),
      'retained', count(*) FILTER (WHERE days > 0 AND previous),
      'repeat', count(*) FILTER (WHERE days > 1),
      'access', (SELECT jsonb_agg(jsonb_build_object('days', n, 'signedIn',
        (SELECT count(*) FROM people WHERE signed_in BETWEEN today - (n - 1) AND today),
        'engaged', (SELECT count(*) FROM by_player WHERE latest >= today - (n - 1))) ORDER BY n)
        FROM unnest(ARRAY[1,7,30]) n)
    ) FROM people LEFT JOIN by_player ON by_player.actor = people.id
  );
END $$;
REVOKE ALL ON FUNCTION public.platform_admin_access(uuid), public.admin_usage(integer)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.platform_admin_access(uuid), public.admin_usage(integer) TO authenticated;

DO $$
BEGIN
  IF has_function_privilege('anon', 'public.admin_usage(integer)', 'EXECUTE')
    OR has_function_privilege('anon', 'public.platform_admin_access(uuid)', 'EXECUTE')
    OR NOT has_function_privilege('authenticated', 'public.admin_usage(integer)', 'EXECUTE')
    OR has_table_privilege('authenticated','public.user_roles','INSERT,UPDATE,DELETE,TRUNCATE')
    OR has_table_privilege('authenticated','public.platform_admin_identity','INSERT,UPDATE,DELETE,TRUNCATE')
    OR public.is_platform_superadmin() IS NOT FALSE THEN
    RAISE EXCEPTION 'Platform access verification failed';
  END IF;
END $$;
COMMIT;
