BEGIN;

-- Preserve existing memberships, requests, content and codes. Venue pages
-- and membership continue to use the facility's settings.
ALTER TABLE public.groups ADD COLUMN is_circle boolean NOT NULL DEFAULT false;

-- Normalize old clients' public/open writes before public-page hooks run.
CREATE FUNCTION private.player_group_access() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.venue_id IS NULL AND NEW.type <> 'venue_official' THEN
    NEW.visibility := 'private';
    IF NEW.join_method = 'open' THEN NEW.join_method := 'invite_only'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.player_group_access() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_player_group_access BEFORE INSERT OR UPDATE OF visibility, join_method, type, venue_id
  ON public.groups FOR EACH ROW EXECUTE FUNCTION private.player_group_access();

UPDATE public.groups SET visibility = 'private'
WHERE venue_id IS NULL AND type <> 'venue_official'
  AND (visibility <> 'private' OR join_method = 'open');

-- Give legacy communities that never had a code their first invitation.
-- Do not refresh expired invitations.
DO $$ BEGIN
  PERFORM private.issue_player_community_invite(g.id, NULL)
  FROM public.groups g WHERE g.venue_id IS NULL AND g.type <> 'venue_official'
    AND NOT EXISTS (SELECT 1 FROM private.player_community_invites i WHERE i.group_id = g.id);
END $$;

-- discover_communities, public pages and join_player_community all require
-- visibility = public. Keep the invariant even for privileged writes.
ALTER TABLE public.groups ADD CONSTRAINT player_group_invite_required CHECK (
  venue_id IS NOT NULL OR type = 'venue_official'
  OR (visibility = 'private' AND join_method IN ('invite_only','request_to_join'))
), ADD CONSTRAINT circle_is_private_chat CHECK (
  NOT is_circle OR (type = 'crew' AND venue_id IS NULL AND join_method = 'invite_only')
);
CREATE POLICY guest_venues_only ON public.groups AS RESTRICTIVE FOR SELECT TO anon
  USING (venue_id IS NOT NULL OR type = 'venue_official');
CREATE POLICY player_group_members_only ON public.groups AS RESTRICTIVE FOR SELECT TO authenticated
  USING (venue_id IS NOT NULL OR type = 'venue_official'
    OR ((SELECT public.pulse_has_required_mfa()) AND public.is_group_member((SELECT auth.uid()), id)));

-- Circles use the existing real-time group chat and read receipts. They
-- can only be created by the friends RPC and never converted or published.
CREATE POLICY create_circle_via_rpc ON public.groups AS RESTRICTIVE FOR INSERT TO anon, authenticated
  WITH CHECK (NOT is_circle);
CREATE POLICY preserve_circle_identity ON public.groups AS RESTRICTIVE FOR UPDATE TO anon, authenticated
  USING (NOT is_circle) WITH CHECK (NOT is_circle);
CREATE POLICY close_circle_via_rpc ON public.groups AS RESTRICTIVE FOR DELETE TO anon, authenticated
  USING (NOT is_circle);

DROP TRIGGER trigger_create_player_community_invite ON public.groups;
CREATE TRIGGER trigger_create_player_community_invite AFTER INSERT ON public.groups FOR EACH ROW
  WHEN (NEW.venue_id IS NULL AND NEW.type <> 'venue_official' AND NOT NEW.is_circle)
  EXECUTE FUNCTION public.create_player_community_invite();

-- Cover the owner-only rotation API too. A circle has no working join code.
CREATE FUNCTION private.require_community_for_invite() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.groups WHERE id = NEW.group_id AND is_circle) THEN
    RAISE EXCEPTION 'Add friends from the circle chat' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.require_community_for_invite() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER require_community_for_invite BEFORE INSERT OR UPDATE ON private.player_community_invites
  FOR EACH ROW EXECUTE FUNCTION private.require_community_for_invite();

-- Check all prospective members together. Do not disclose which pair is
-- blocked or which player has disabled messaging.
CREATE FUNCTION public.add_circle_friends(p_group_id uuid, p_friend_ids uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  members uuid[];
  additions uuid[];
BEGIN
  IF actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in to add friends' USING ERRCODE = '42501';
  END IF;
  PERFORM public.enforce_rpc_rate_limit('add_circle_friends', 20, 60);
  PERFORM 1 FROM public.groups WHERE id = p_group_id AND is_circle FOR UPDATE;
  IF NOT FOUND OR NOT EXISTS (
    SELECT 1 FROM public.group_members WHERE group_id = p_group_id
    AND user_id = actor AND status = 'active' AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Only the circle owner can add friends' USING ERRCODE = '42501';
  END IF;

  IF coalesce(cardinality(p_friend_ids), 0) NOT BETWEEN 1 AND 31 THEN
    RAISE EXCEPTION 'Choose up to 31 friends' USING ERRCODE = '22023';
  END IF;
  SELECT array_agg(user_id) INTO members FROM public.group_members WHERE group_id = p_group_id AND status = 'active';
  SELECT array_agg(DISTINCT friend_id) INTO additions FROM unnest(p_friend_ids) friend_id
    WHERE friend_id IS NOT NULL AND friend_id <> ALL(members);
  IF additions IS NULL THEN RETURN; END IF;
  IF cardinality(members) + cardinality(additions) > 32 THEN
    RAISE EXCEPTION 'A circle can have up to 32 players' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1 FROM unnest(additions) f
    WHERE NOT public.are_friends(actor, f)
      OR EXISTS (SELECT 1 FROM public.user_messaging_prefs WHERE user_id = f AND dm_privacy = 'nobody')
      OR EXISTS (SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = f)
  ) OR EXISTS (
    SELECT 1 FROM unnest(additions) f CROSS JOIN unnest(members || additions) other
    WHERE f <> other AND public.is_blocked_between(f, other)
  ) THEN
    RAISE EXCEPTION 'Some players cannot join this circle. Check your selection.' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.group_members (group_id, user_id, role, status)
    SELECT p_group_id, f, 'member', 'active' FROM unnest(additions) f;
END;
$$;

CREATE FUNCTION public.create_friend_circle(p_name text, p_friend_ids uuid[])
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
  IF coalesce(cardinality(p_friend_ids), 0) NOT BETWEEN 2 AND 31 OR
    (SELECT count(DISTINCT f) FROM unnest(p_friend_ids) f WHERE f <> actor) < 2 THEN
    RAISE EXCEPTION 'Choose 2 to 31 friends' USING ERRCODE = '22023';
  END IF;
  -- The standard trigger inserts the owner. A failed addition rolls back
  -- the entire creation, including that first membership.
  INSERT INTO public.groups (name, type, visibility, join_method, created_by, is_circle, settings)
  VALUES (trim(p_name), 'crew', 'private', 'invite_only', actor, true,
    '{"chat_enabled":true,"files_enabled":false,"allow_member_posts":false}'::jsonb)
  RETURNING id INTO circle_id;
  PERFORM public.add_circle_friends(circle_id, p_friend_ids);
  RETURN circle_id;
END;
$$;

CREATE FUNCTION public.leave_friend_circle(p_group_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  actor uuid := auth.uid();
  successor uuid;
BEGIN
  IF actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in to leave a circle' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM public.groups WHERE id = p_group_id AND is_circle FOR UPDATE;
  IF NOT FOUND OR NOT public.is_group_member(actor, p_group_id) THEN
    RAISE EXCEPTION 'Circle unavailable' USING ERRCODE = '42501';
  END IF;
  IF public.has_group_role(actor, p_group_id, 'owner') THEN
    SELECT user_id INTO successor FROM public.group_members
    WHERE group_id = p_group_id AND user_id <> actor AND status = 'active'
    ORDER BY joined_at, id LIMIT 1 FOR UPDATE;
    IF successor IS NULL THEN
      DELETE FROM public.groups WHERE id = p_group_id;
      RETURN;
    END IF;
    PERFORM public.transfer_group_ownership(p_group_id, successor);
  END IF;
  DELETE FROM public.group_members WHERE group_id = p_group_id AND user_id = actor;
END;
$$;

REVOKE ALL ON FUNCTION public.create_friend_circle(text,uuid[]), public.add_circle_friends(uuid,uuid[]),
  public.leave_friend_circle(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_friend_circle(text,uuid[]), public.add_circle_friends(uuid,uuid[]),
  public.leave_friend_circle(uuid) TO authenticated;

-- Blocks after creation also apply to thread reads, realtime and previews.
CREATE POLICY circle_message_visibility ON public.group_messages AS RESTRICTIVE FOR SELECT TO authenticated
  USING (NOT EXISTS (SELECT 1 FROM public.groups g WHERE g.id = group_id AND g.is_circle)
    OR NOT public.is_blocked_between((SELECT auth.uid()), user_id));

-- Retain the RLS-protected inbox query and its bounded unread counts.
ALTER FUNCTION public.social_group_inbox() RENAME TO social_group_previews;
CREATE FUNCTION public.social_group_inbox()
RETURNS TABLE(id uuid, name text, icon_url text, member_count integer, updated_at timestamptz, last_message jsonb, unread_count integer, is_circle boolean)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT p.*, g.is_circle FROM public.social_group_previews() p JOIN public.groups g ON g.id = p.id
  ORDER BY coalesce((p.last_message->>'created_at')::timestamptz, p.updated_at) DESC, p.id
$$;
REVOKE ALL ON FUNCTION public.social_group_inbox() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.social_group_inbox() TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
