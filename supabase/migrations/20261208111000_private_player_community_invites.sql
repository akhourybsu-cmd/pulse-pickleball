BEGIN;

-- Player community metadata can be public without giving viewers an invitation.
-- Keep the existing venue code fields and APIs for venue-specific surfaces.
CREATE SCHEMA IF NOT EXISTS private;
CREATE TABLE private.player_community_invites (
  group_id uuid PRIMARY KEY REFERENCES public.groups(id) ON DELETE CASCADE,
  code text NOT NULL UNIQUE,
  expires_at timestamptz
);
ALTER TABLE private.player_community_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.player_community_invites FROM PUBLIC, anon, authenticated;
CREATE INDEX player_community_invites_normalized_code_idx
  ON private.player_community_invites (public.normalize_invite_code(code));

-- Retain existing links without recording the storage move as activity or rotation.
ALTER TABLE public.groups DISABLE TRIGGER trigger_audit_groups_changes;
ALTER TABLE public.groups DISABLE TRIGGER trigger_groups_updated_at;
INSERT INTO private.player_community_invites (group_id, code, expires_at)
SELECT id, invite_code, invite_code_expires_at
FROM public.groups
WHERE venue_id IS NULL AND type <> 'venue_official'
  AND invite_code IS NOT NULL AND public.normalize_invite_code(invite_code) <> '';

UPDATE public.groups SET invite_code = NULL, invite_code_expires_at = NULL
WHERE venue_id IS NULL AND type <> 'venue_official'
  AND (invite_code IS NOT NULL OR invite_code_expires_at IS NOT NULL);

ALTER TABLE public.groups ENABLE TRIGGER trigger_groups_updated_at;
ALTER TABLE public.groups ENABLE TRIGGER trigger_audit_groups_changes;
ALTER TABLE public.groups ADD CONSTRAINT player_community_invite_columns_private
  CHECK (venue_id IS NOT NULL OR type = 'venue_official'
    OR (invite_code IS NULL AND invite_code_expires_at IS NULL));

-- Continue issuing the existing short venue format without reusing a migrated code.
CREATE OR REPLACE FUNCTION public.generate_group_invite_code()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_token text;
BEGIN
  LOOP
    v_token := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    IF NOT EXISTS (
      SELECT 1 FROM public.groups
      WHERE invite_code IS NOT NULL AND public.normalize_invite_code(invite_code) = v_token
    ) AND NOT EXISTS (
      SELECT 1 FROM private.player_community_invites
      WHERE public.normalize_invite_code(code) = v_token
    ) THEN
      RETURN substr(v_token, 1, 4) || '-' || substr(v_token, 5, 4);
    END IF;
  END LOOP;
END;
$$;

CREATE FUNCTION private.issue_player_community_invite(
  p_group_id uuid, p_expires_at timestamptz
)
RETURNS text LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  v_token text;
  v_code text;
BEGIN
  LOOP
    v_token := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
    v_code := substr(v_token, 1, 4) || '-' || substr(v_token, 5, 4) || '-' || substr(v_token, 9, 4);
    CONTINUE WHEN EXISTS (
      SELECT 1 FROM private.player_community_invites
      WHERE public.normalize_invite_code(code) = v_token
    ) OR EXISTS (
      SELECT 1 FROM public.groups
      WHERE invite_code IS NOT NULL AND public.normalize_invite_code(invite_code) = v_token
    );

    BEGIN
      INSERT INTO private.player_community_invites (group_id, code, expires_at)
      VALUES (p_group_id, v_code, p_expires_at)
      ON CONFLICT (group_id) DO UPDATE SET code = EXCLUDED.code, expires_at = EXCLUDED.expires_at;
      RETURN v_code;
    EXCEPTION WHEN unique_violation THEN
      -- Another transaction used the same random value.
      NULL;
    END;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION private.issue_player_community_invite(uuid, timestamptz) FROM PUBLIC, anon, authenticated;

-- This existing BEFORE INSERT trigger still issues venue codes. Player codes
-- need the group FK, so issue them with a separate AFTER INSERT trigger.
CREATE OR REPLACE FUNCTION public.set_group_invite_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.venue_id IS NULL AND NEW.type <> 'venue_official' THEN
    NEW.invite_code := NULL;
    NEW.invite_code_expires_at := NULL;
  ELSIF NEW.invite_code IS NULL THEN
    NEW.invite_code := public.generate_group_invite_code();
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.create_player_community_invite()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.issue_player_community_invite(NEW.id, NULL);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.create_player_community_invite() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trigger_create_player_community_invite
  AFTER INSERT ON public.groups FOR EACH ROW
  WHEN (NEW.venue_id IS NULL AND NEW.type <> 'venue_official')
  EXECUTE FUNCTION public.create_player_community_invite();

CREATE FUNCTION public.get_player_community_invite(p_group_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_invite private.player_community_invites%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in and complete verification to view an invitation.' USING ERRCODE = '42501';
  END IF;

  SELECT i.* INTO v_invite
  FROM private.player_community_invites i
  JOIN public.group_members m ON m.group_id = i.group_id
  WHERE i.group_id = p_group_id AND m.user_id = auth.uid() AND m.status = 'active';

  RETURN jsonb_build_object('invite_code', v_invite.code, 'expires_at', v_invite.expires_at);
END;
$$;
REVOKE ALL ON FUNCTION public.get_player_community_invite(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_player_community_invite(uuid) TO authenticated;

-- Keep the rotation API, its owner restriction, and the existing audit event.
CREATE OR REPLACE FUNCTION public.regenerate_group_invite_code(
  p_group_id uuid, p_expires_in_seconds int DEFAULT NULL
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_caller uuid := auth.uid();
  v_player_group boolean;
  v_new_code text;
  v_old_expiry timestamptz;
  v_expires timestamptz;
BEGIN
  IF v_caller IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '28000';
  END IF;
  SELECT g.venue_id IS NULL AND g.type <> 'venue_official' INTO v_player_group
  FROM public.groups g WHERE g.id = p_group_id FOR UPDATE;

  IF NOT FOUND OR NOT public.can_access_private_group(p_group_id) OR NOT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = v_caller AND role = 'owner' AND status = 'active'
  ) THEN
    RAISE EXCEPTION 'Only the community owner can regenerate the invite code' USING ERRCODE = '42501';
  END IF;
  IF v_player_group AND NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Complete verification to regenerate the invite code.' USING ERRCODE = '42501';
  END IF;

  v_expires := CASE WHEN p_expires_in_seconds > 0
    THEN now() + make_interval(secs => p_expires_in_seconds) ELSE NULL END;

  IF v_player_group THEN
    SELECT expires_at INTO v_old_expiry
    FROM private.player_community_invites WHERE group_id = p_group_id;
    v_new_code := private.issue_player_community_invite(p_group_id, v_expires);
    INSERT INTO public.group_audit_log (group_id, actor_user_id, action, metadata)
    VALUES (p_group_id, v_caller, 'invite_code_rotated',
      jsonb_build_object(
        'before', jsonb_build_object('expires_at', v_old_expiry),
        'after', jsonb_build_object('expires_at', v_expires)
      ));
  ELSE
    v_new_code := public.generate_group_invite_code();
    UPDATE public.groups SET invite_code = v_new_code, invite_code_expires_at = v_expires
    WHERE id = p_group_id;
  END IF;

  RETURN jsonb_build_object('invite_code', v_new_code, 'expires_at', v_expires);
END;
$$;
REVOKE ALL ON FUNCTION public.regenerate_group_invite_code(uuid, int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.regenerate_group_invite_code(uuid, int) TO authenticated;

-- Internal lookup. A normalized match accepts pasted codes in varied formats.
-- Prefer an exact code when older punctuation variants normalize the same way.
CREATE FUNCTION private.lookup_community_invite(p_code text)
RETURNS TABLE (group_id uuid, expires_at timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH input AS (SELECT public.normalize_invite_code(p_code) AS token),
  candidates AS (
    SELECT i.group_id, i.expires_at, i.code
    FROM private.player_community_invites i, input
    WHERE input.token <> '' AND public.normalize_invite_code(i.code) = input.token
    UNION ALL
    SELECT g.id, g.invite_code_expires_at, g.invite_code
    FROM public.groups g, input
    WHERE input.token <> '' AND g.invite_code IS NOT NULL
      AND public.normalize_invite_code(g.invite_code) = input.token
  )
  SELECT c.group_id, c.expires_at FROM candidates c
  WHERE public.can_access_private_group(c.group_id)
  ORDER BY (lower(c.code) = lower(btrim(p_code))) DESC, c.group_id
  LIMIT 1
$$;
REVOKE ALL ON FUNCTION private.lookup_community_invite(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.find_group_by_invite_code(p_code text)
RETURNS TABLE (
  id uuid, name text, description text, type text, visibility text,
  join_method text, cover_url text, icon_url text, member_count integer, is_expired boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM public.enforce_rpc_rate_limit('find_group_by_invite_code', 60, 60);
  RETURN QUERY
  SELECT g.id, g.name, g.description, g.type::text, g.visibility::text,
    g.join_method::text, g.cover_url, g.icon_url, g.member_count,
    coalesce(i.expires_at <= now(), false)
  FROM private.lookup_community_invite(p_code) i
  JOIN public.groups g ON g.id = i.group_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.join_group_by_code(p_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_user uuid := auth.uid();
  v_invite record;
  v_status text;
  v_inserted boolean := false;
BEGIN
  IF v_user IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'Not authenticated');
  END IF;

  PERFORM public.enforce_rpc_rate_limit('join_group_by_code', 10, 60);
  SELECT g.id, g.name, g.join_method, g.venue_id, g.type, i.expires_at INTO v_invite
  FROM private.lookup_community_invite(p_code) i
  JOIN public.groups g ON g.id = i.group_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found', 'message', 'Invalid invite code');
  END IF;
  IF v_invite.venue_id IS NULL AND v_invite.type <> 'venue_official'
    AND NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in and complete verification to join the community.' USING ERRCODE = '42501';
  END IF;
  IF v_invite.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'expired', 'message', 'This invite code has expired');
  END IF;

  SELECT status INTO v_status FROM public.group_members
  WHERE group_id = v_invite.id AND user_id = v_user;
  IF NOT FOUND THEN
    INSERT INTO public.group_members (group_id, user_id, role, status)
    VALUES (v_invite.id, v_user, 'member',
      CASE WHEN v_invite.join_method = 'request_to_join' THEN 'pending' ELSE 'active' END)
    ON CONFLICT (group_id, user_id) DO NOTHING
    RETURNING status INTO v_status;
    v_inserted := FOUND;
    IF NOT v_inserted THEN
      SELECT status INTO v_status FROM public.group_members
      WHERE group_id = v_invite.id AND user_id = v_user;
    END IF;
  END IF;

  IF v_status = 'banned' THEN
    RETURN jsonb_build_object('status', 'banned', 'message', 'This account cannot join the community.');
  END IF;
  IF v_status IS NULL THEN
    RETURN jsonb_build_object('status', 'error', 'message', 'We could not confirm your membership. Please try again.');
  END IF;
  RETURN jsonb_build_object(
    'status', CASE WHEN v_status = 'pending' THEN 'pending'
                   WHEN v_inserted THEN 'joined' ELSE 'already_member' END,
    'group_id', v_invite.id, 'group_name', v_invite.name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.find_group_by_invite_code(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.find_group_by_invite_code(text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.join_group_by_code(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_group_by_code(text) TO authenticated;

COMMIT;
