BEGIN;

CREATE FUNCTION private.is_player_community(p_group_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.groups g
    WHERE g.id = p_group_id AND g.venue_id IS NULL AND g.type <> 'venue_official'
  )
$$;

CREATE FUNCTION private.can_read_player_community_membership(
  p_group_id uuid, p_user_id uuid, p_role public.group_role, p_status text
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT coalesce((
    SELECT g.venue_id IS NOT NULL OR g.type = 'venue_official'
      OR (auth.uid() IS NOT NULL AND public.pulse_has_required_mfa() AND (
        p_user_id = auth.uid()
        OR (p_status = 'active' AND public.is_group_member(auth.uid(), g.id))
        OR public.has_group_role(auth.uid(), g.id, 'owner')
        OR (
          p_role = 'member'
          AND public.has_group_role(auth.uid(), g.id, 'moderator')
          AND (
            (p_status = 'pending' AND coalesce(g.settings->'moderators_can_approve_members', 'true'::jsonb) = 'true'::jsonb)
            OR (p_status = 'banned' AND g.settings->'moderators_can_remove_members' = 'true'::jsonb)
          )
        )
      ))
    FROM public.groups g
    WHERE g.id = p_group_id
  ), false)
$$;

REVOKE ALL ON FUNCTION private.is_player_community(uuid),
  private.can_read_player_community_membership(uuid, uuid, public.group_role, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_player_community(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION private.can_read_player_community_membership(uuid, uuid, public.group_role, text)
  TO anon, authenticated;

CREATE POLICY player_membership_read_scope ON public.group_members
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (private.can_read_player_community_membership(group_id, user_id, role, status));

CREATE POLICY player_membership_self_read ON public.group_members
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id AND private.is_player_community(group_id));

CREATE FUNCTION private.guard_player_community_membership()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_group public.groups%ROWTYPE;
  v_actor uuid := auth.uid();
  v_actor_role public.group_role;
  v_can_approve boolean;
  v_can_remove boolean;
BEGIN
  SELECT * INTO v_group FROM public.groups
  WHERE id = CASE WHEN TG_OP = 'INSERT' THEN NEW.group_id ELSE OLD.group_id END;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Community membership is unavailable' USING ERRCODE = '42501';
  END IF;

  IF v_group.venue_id IS NOT NULL OR v_group.type = 'venue_official' THEN
    IF TG_OP = 'UPDATE' AND NEW.group_id IS DISTINCT FROM OLD.group_id
      AND private.is_player_community(NEW.group_id) THEN
      RAISE EXCEPTION 'Membership cannot move to another community' USING ERRCODE = '42501';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF v_actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    -- Old clients still use direct inserts for public joins and requests.
    IF NEW.user_id = v_actor AND NEW.role = 'member' AND v_group.visibility = 'public'
      AND ((v_group.join_method = 'open' AND NEW.status = 'active')
        OR (v_group.join_method = 'request_to_join' AND NEW.status = 'pending')) THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'The community requires an invitation or approval' USING ERRCODE = '42501';
  END IF;

  SELECT gm.role INTO v_actor_role FROM public.group_members gm
  WHERE gm.group_id = v_group.id AND gm.user_id = v_actor AND gm.status = 'active';

  v_can_approve := v_actor_role = 'owner' OR (
    v_actor_role = 'moderator' AND coalesce(v_group.settings->'moderators_can_approve_members', 'true'::jsonb) = 'true'::jsonb
  );
  v_can_remove := v_actor_role = 'owner' OR (
    v_actor_role = 'moderator' AND v_group.settings->'moderators_can_remove_members' = 'true'::jsonb
  );

  IF TG_OP = 'DELETE' THEN
    IF OLD.role <> 'owner' AND (
      (OLD.user_id = v_actor AND OLD.status IN ('active', 'pending'))
      OR (OLD.user_id <> v_actor AND OLD.role = 'member' AND OLD.status = 'pending' AND v_can_approve)
      OR (OLD.user_id <> v_actor AND OLD.status = 'active' AND v_can_remove
        AND (v_actor_role = 'owner' OR OLD.role = 'member'))
    ) THEN
      RETURN OLD;
    END IF;
    RAISE EXCEPTION 'This community membership cannot be removed by your account' USING ERRCODE = '42501';
  END IF;

  IF NEW.group_id IS DISTINCT FROM OLD.group_id OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.id IS DISTINCT FROM OLD.id OR NEW.joined_at IS DISTINCT FROM OLD.joined_at THEN
    RAISE EXCEPTION 'Community membership identity cannot be changed' USING ERRCODE = '42501';
  END IF;

  IF OLD.user_id = v_actor THEN
    IF OLD.status = 'active' AND NEW.status = OLD.status AND NEW.role = OLD.role THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Your community role or status cannot be changed directly' USING ERRCODE = '42501';
  END IF;

  IF OLD.role = 'owner' OR NEW.role = 'owner'
    OR (to_jsonb(NEW) - ARRAY['role', 'status']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['role', 'status']) THEN
    RAISE EXCEPTION 'Only ownership transfer can change the community owner' USING ERRCODE = '42501';
  END IF;

  IF (OLD.role = 'member' AND NEW.role = OLD.role AND OLD.status = 'pending' AND NEW.status = 'active' AND v_can_approve)
    OR (NEW.role = OLD.role AND OLD.status = 'active' AND NEW.status = 'banned' AND v_can_remove
      AND (v_actor_role = 'owner' OR OLD.role = 'member'))
    OR (v_actor_role = 'owner' AND OLD.status = 'active' AND NEW.status = 'active'
      AND NEW.role IS DISTINCT FROM OLD.role) THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'This change requires additional community permissions' USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION private.guard_player_community_membership() FROM PUBLIC, anon, authenticated;
-- The WHEN expression runs as the writer before entering the definer function.
-- Trusted RPCs and FK cascades retain their own authority and existing checks.
CREATE TRIGGER enforce_player_community_membership
  BEFORE INSERT OR UPDATE OR DELETE ON public.group_members
  FOR EACH ROW WHEN (current_user IN ('anon', 'authenticated'))
  EXECUTE FUNCTION private.guard_player_community_membership();

CREATE FUNCTION public.join_player_community(p_group_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_name text;
  v_join_method public.group_join_method;
  v_status text;
  v_inserted boolean := false;
BEGIN
  IF v_actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  SELECT g.name, g.join_method INTO v_name, v_join_method
  FROM public.groups g
  WHERE g.id = p_group_id AND g.venue_id IS NULL AND g.type <> 'venue_official'
    AND g.visibility = 'public'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'not_found', 'message', 'Community unavailable');
  END IF;

  SELECT status INTO v_status FROM public.group_members
  WHERE group_id = p_group_id AND user_id = v_actor;

  IF NOT FOUND THEN
    IF v_join_method = 'invite_only' THEN
      RETURN jsonb_build_object('status', 'invite_required', 'message', 'Ask a community member for an invitation');
    END IF;

    INSERT INTO public.group_members (group_id, user_id, role, status)
    VALUES (p_group_id, v_actor, 'member', CASE WHEN v_join_method = 'request_to_join' THEN 'pending' ELSE 'active' END)
    ON CONFLICT (group_id, user_id) DO NOTHING
    RETURNING status INTO v_status;
    v_inserted := FOUND;

    IF NOT v_inserted THEN
      SELECT status INTO v_status FROM public.group_members
      WHERE group_id = p_group_id AND user_id = v_actor;
      IF NOT FOUND THEN
        RAISE EXCEPTION 'Membership changed while joining. Please try again.' USING ERRCODE = '40001';
      END IF;
    END IF;
  END IF;

  IF v_status = 'banned' THEN
    RETURN jsonb_build_object('status', 'banned', 'message', 'This account cannot join the community');
  END IF;

  RETURN jsonb_build_object(
    'status', CASE WHEN v_status = 'pending' THEN 'pending' WHEN v_inserted THEN 'joined' ELSE 'already_member' END,
    'group_id', p_group_id,
    'group_name', v_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.join_player_community(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.join_player_community(uuid) TO authenticated;

-- The creator foreign key cascades on account deletion. For player groups it
-- must follow the current owner so a former owner cannot delete a group they
-- transferred by later closing their account.
CREATE FUNCTION private.guard_player_community_custody()
RETURNS trigger
LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Transfer ownership to change community custody' USING ERRCODE = '42501';
END;
$$;

REVOKE ALL ON FUNCTION private.guard_player_community_custody() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_player_community_custody
  BEFORE UPDATE OF created_by ON public.groups
  FOR EACH ROW WHEN (
    current_user IN ('anon', 'authenticated')
    AND OLD.venue_id IS NULL AND OLD.type <> 'venue_official'
    AND NEW.created_by IS DISTINCT FROM OLD.created_by
  )
  EXECUTE FUNCTION private.guard_player_community_custody();

ALTER FUNCTION public.transfer_group_ownership(uuid, uuid) SET SCHEMA private;
ALTER FUNCTION private.transfer_group_ownership(uuid, uuid) RENAME TO transfer_group_ownership_impl;
REVOKE ALL ON FUNCTION private.transfer_group_ownership_impl(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.transfer_group_ownership(p_group_id uuid, p_new_owner_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_player_community boolean := private.is_player_community(p_group_id);
  v_result jsonb;
BEGIN
  IF v_player_community AND NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in required' USING ERRCODE = '42501';
  END IF;

  -- The existing transfer locks the group, verifies both active roles, and
  -- handles venue ownership separately. Its lock remains held for custody.
  v_result := private.transfer_group_ownership_impl(p_group_id, p_new_owner_id);
  IF v_player_community THEN
    UPDATE public.groups SET created_by = p_new_owner_id WHERE id = p_group_id;
    INSERT INTO public.group_audit_log (group_id, actor_user_id, action, target_user_id, metadata)
    VALUES (p_group_id, auth.uid(), 'ownership_transferred', p_new_owner_id,
      jsonb_build_object('previous_owner_id', v_result->>'previous_owner_id', 'new_owner_id', p_new_owner_id));
  END IF;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.transfer_group_ownership(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.transfer_group_ownership(uuid, uuid) TO authenticated;

-- Reconcile existing transfers only where one active owner determines custody.
-- An ownerless group or a group with conflicting active owners needs review.
WITH custody AS (
  SELECT g.id, g.created_by AS previous_custodian, gm.user_id AS active_owner
  FROM public.groups g
  JOIN public.group_members gm ON gm.group_id = g.id AND gm.role = 'owner' AND gm.status = 'active'
  WHERE g.venue_id IS NULL AND g.type <> 'venue_official' AND g.created_by <> gm.user_id
    AND NOT EXISTS (
      SELECT 1 FROM public.group_members other
      WHERE other.group_id = g.id AND other.role = 'owner' AND other.status = 'active' AND other.user_id <> gm.user_id
    )
), reconciled AS (
  UPDATE public.groups g SET created_by = custody.active_owner
  FROM custody WHERE g.id = custody.id
  RETURNING g.id, custody.previous_custodian, custody.active_owner
)
INSERT INTO public.group_audit_log (group_id, action, target_user_id, metadata)
SELECT id, 'ownership_custody_reconciled', active_owner,
  jsonb_build_object('previous_custodian_id', previous_custodian, 'current_owner_id', active_owner)
FROM reconciled;

COMMIT;
