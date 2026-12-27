BEGIN;

-- A host can start alone and invite the rest on court. Adding someone directly
-- still goes through all the friendship, privacy, capacity and block checks.
CREATE OR REPLACE FUNCTION public.create_friend_circle(p_name text, p_friend_ids uuid[])
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  circle_id uuid;
BEGIN
  IF actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in to start a circle' USING ERRCODE = '42501';
  END IF;
  PERFORM public.enforce_rpc_rate_limit('create_friend_circle', 8, 60);
  IF nullif(trim(p_name), '') IS NULL OR char_length(trim(p_name)) > 50 THEN
    RAISE EXCEPTION 'Enter a circle name of up to 50 characters' USING ERRCODE = '22023';
  END IF;
  IF p_friend_ids IS NULL OR cardinality(p_friend_ids) > 31 OR
    EXISTS (SELECT 1 FROM unnest(p_friend_ids) f WHERE f IS NULL OR f = actor) THEN
    RAISE EXCEPTION 'Choose up to 31 friends' USING ERRCODE = '22023';
  END IF;
  -- The standard trigger inserts the owner. A failed addition rolls back
  -- the entire creation, including that first membership.
  INSERT INTO public.groups (name, type, visibility, join_method, created_by, is_circle, settings)
  VALUES (trim(p_name), 'crew', 'private', 'invite_only', actor, true,
    '{"chat_enabled":true,"files_enabled":false,"allow_member_posts":false}'::jsonb)
  RETURNING id INTO circle_id;
  IF cardinality(p_friend_ids) > 0 THEN
    PERFORM public.add_circle_friends(circle_id, p_friend_ids);
  END IF;
  RETURN circle_id;
END;
$$;

-- Never expose the bearer token on the group row, in its audit trail, or to
-- the community code lookup. One reusable link per Circle, valid for a week.
CREATE TABLE private.circle_invitations (
  group_id uuid PRIMARY KEY REFERENCES public.groups(id) ON DELETE CASCADE,
  token uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '7 days')
);
ALTER TABLE private.circle_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.circle_invitations FROM PUBLIC, anon, authenticated;

-- A removal must not allow the same player back in with the old link.
-- Ordinary members leaving voluntarily do not invalidate everyone else's QR.
CREATE FUNCTION private.close_circle_invitation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM private.circle_invitations WHERE group_id = OLD.group_id;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.close_circle_invitation() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER close_circle_invitation_on_removal AFTER DELETE ON public.group_members
  FOR EACH ROW WHEN (OLD.role = 'owner' OR OLD.user_id IS DISTINCT FROM auth.uid())
  EXECUTE FUNCTION private.close_circle_invitation();
CREATE TRIGGER close_circle_invitation_on_transfer AFTER UPDATE OF role, status ON public.group_members
  FOR EACH ROW WHEN ((OLD.role = 'owner' AND NEW.role <> 'owner')
    OR (OLD.status = 'active' AND NEW.status <> 'active'))
  EXECUTE FUNCTION private.close_circle_invitation();

CREATE FUNCTION public.manage_circle_invite(p_group_id uuid, p_action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  invitation private.circle_invitations;
BEGIN
  IF actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in to invite players' USING ERRCODE = '42501';
  END IF;
  PERFORM public.enforce_rpc_rate_limit('manage_circle_invite', 30, 60);
  IF p_action IS NULL OR p_action NOT IN ('open','replace','disable') THEN
    RAISE EXCEPTION 'Unknown invitation action' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.groups WHERE id = p_group_id AND is_circle FOR UPDATE;
  IF NOT FOUND OR NOT public.has_group_role(actor, p_group_id, 'owner') THEN
    RAISE EXCEPTION 'Only the circle owner can share an invitation' USING ERRCODE = '42501';
  END IF;

  DELETE FROM private.circle_invitations WHERE group_id = p_group_id
    AND (p_action <> 'open' OR expires_at <= clock_timestamp());
  IF p_action = 'disable' THEN
    RETURN jsonb_build_object('status','disabled');
  END IF;

  INSERT INTO private.circle_invitations(group_id) VALUES (p_group_id)
    ON CONFLICT (group_id) DO NOTHING;
  SELECT * INTO STRICT invitation FROM private.circle_invitations WHERE group_id = p_group_id;
  RETURN jsonb_build_object('status','ready','token',invitation.token,'expires_at',invitation.expires_at);
END;
$$;

-- The landing page previews only the name and headcount after authentication.
-- The user has to affirmatively join. A second tap or a lost response is safe.
CREATE FUNCTION public.visit_circle_invite(p_token uuid, p_join boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  circle_id uuid;
  circle_name text;
  member_status text;
  players integer;
  unavailable constant jsonb := '{"status":"unavailable"}'::jsonb;
BEGIN
  IF actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in to join a circle' USING ERRCODE = '42501';
  END IF;
  PERFORM public.enforce_rpc_rate_limit('visit_circle_invite', 40, 60);
  SELECT group_id INTO circle_id FROM private.circle_invitations WHERE token = p_token;
  IF NOT FOUND THEN RETURN unavailable; END IF;

  -- Serialize capacity with direct additions, transfers, leaves and rotation.
  -- Recheck the token after taking the group lock in case it changed in flight.
  SELECT name INTO circle_name FROM public.groups WHERE id = circle_id AND is_circle FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM private.circle_invitations
    WHERE group_id = circle_id AND token = p_token AND expires_at > clock_timestamp()
  ) THEN RETURN unavailable; END IF;

  SELECT status INTO member_status FROM public.group_members WHERE group_id = circle_id AND user_id = actor;
  IF FOUND THEN
    IF member_status <> 'active' THEN RETURN unavailable; END IF;
    RETURN jsonb_build_object('status','member','group_id',circle_id,'name',circle_name);
  END IF;
  IF EXISTS (SELECT 1 FROM public.group_members WHERE group_id = circle_id
    AND status = 'active' AND public.is_blocked_between(actor, user_id)) THEN
    RETURN unavailable;
  END IF;
  SELECT count(*) INTO players FROM public.group_members WHERE group_id = circle_id AND status = 'active';
  IF players >= 32 THEN RETURN jsonb_build_object('status','full'); END IF;
  IF p_join IS NOT TRUE THEN
    RETURN jsonb_build_object('status','preview','name',circle_name,'players',players);
  END IF;

  -- No friend request, direct message or role change. Reading the existing
  -- history is allowed but the new member starts with no unread backlog.
  INSERT INTO public.group_members(group_id, user_id, role, status, last_chat_read_at)
    VALUES (circle_id, actor, 'member', 'active', now());
  RETURN jsonb_build_object('status','joined','group_id',circle_id);
END;
$$;

REVOKE ALL ON FUNCTION public.manage_circle_invite(uuid,text), public.visit_circle_invite(uuid,boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.manage_circle_invite(uuid,text), public.visit_circle_invite(uuid,boolean)
  TO authenticated;
-- Return the current viewer's actual mute setting in the existing inbox fetch.
-- PostgreSQL requires recreating the wrapper to extend the result columns.
DROP FUNCTION public.social_group_inbox();
CREATE FUNCTION public.social_group_inbox()
RETURNS TABLE(id uuid, name text, icon_url text, member_count integer, updated_at timestamptz,
  last_message jsonb, unread_count integer, is_circle boolean, is_muted boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT p.*, g.is_circle, coalesce(pref.muted_all OR NOT pref.chat, false)
  FROM public.social_group_previews() p
  JOIN public.groups g ON g.id = p.id
  LEFT JOIN public.group_notification_prefs pref ON pref.group_id = p.id AND pref.user_id = (SELECT auth.uid())
  ORDER BY coalesce((p.last_message->>'created_at')::timestamptz, p.updated_at) DESC, p.id
$$;
REVOKE ALL ON FUNCTION public.social_group_inbox() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.social_group_inbox() TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
