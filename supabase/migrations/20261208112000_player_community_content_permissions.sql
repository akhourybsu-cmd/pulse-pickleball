BEGIN;

-- Preserve existing posts and venue behavior. Player community posts written
-- by regular members enter review when the owner's setting requires it.
ALTER TABLE public.group_posts ADD COLUMN approval_status text NOT NULL DEFAULT 'published'
  CHECK (approval_status IN ('published','pending','rejected'));

CREATE FUNCTION public.can_review_player_community_posts(p_group_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM groups g JOIN group_members gm ON gm.group_id = g.id
    WHERE g.id = p_group_id AND g.venue_id IS NULL AND g.type <> 'venue_official'
      AND gm.user_id = auth.uid() AND gm.status = 'active'
      AND (
        gm.role = 'owner' OR (gm.role = 'moderator'
          AND (g.settings->'moderators_can_approve_posts') IS DISTINCT FROM 'false'::jsonb)
      )
  )
$$;

REVOKE ALL ON FUNCTION public.can_review_player_community_posts(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_review_player_community_posts(uuid) TO anon, authenticated;

CREATE POLICY player_community_post_review_visibility ON public.group_posts
  AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (
    approval_status = 'published'
    OR (user_id = auth.uid() AND public.is_group_member(auth.uid(), group_id))
    OR public.can_review_player_community_posts(group_id)
  );

CREATE FUNCTION public.guard_player_community_post()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
  group_settings jsonb;
  actor_role public.group_role;
  moderator boolean;
  needs_review boolean;
BEGIN
  IF actor IS NULL THEN RETURN NEW; END IF;

  -- A post cannot be moved out of, or injected into, a player community
  -- by editing its foreign key on an existing row.
  IF TG_OP = 'UPDATE' AND OLD.group_id <> NEW.group_id
    AND EXISTS (
      SELECT 1 FROM groups g
      WHERE g.id IN (OLD.group_id, NEW.group_id)
        AND g.venue_id IS NULL AND g.type <> 'venue_official'
    ) THEN
    RAISE EXCEPTION 'A community post cannot move to a different community.' USING ERRCODE = '42501';
  END IF;

  SELECT g.settings, gm.role INTO group_settings, actor_role
  FROM groups g
  LEFT JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = actor AND gm.status = 'active'
  WHERE g.id = NEW.group_id AND g.venue_id IS NULL AND g.type <> 'venue_official';

  IF NOT FOUND THEN
    NEW.approval_status := 'published';
    RETURN NEW;
  END IF;

  IF actor_role IS NULL THEN
    RAISE EXCEPTION 'Join this community before writing posts.' USING ERRCODE = '42501';
  END IF;

  moderator := actor_role IN ('owner','moderator');
  needs_review := NOT moderator AND COALESCE(group_settings->'require_post_approval' = 'true'::jsonb, false);

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.id, NEW.user_id) IS DISTINCT FROM (OLD.id, OLD.user_id) THEN
      RAISE EXCEPTION 'A community post cannot change its author.' USING ERRCODE = '42501';
    END IF;
    IF NEW.approval_status <> OLD.approval_status THEN
      IF OLD.approval_status <> 'pending' OR NEW.approval_status NOT IN ('published','rejected')
        OR NOT public.can_review_player_community_posts(NEW.group_id)
        OR (to_jsonb(NEW) - ARRAY['approval_status','updated_at'])
            IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['approval_status','updated_at']) THEN
        RAISE EXCEPTION 'Only authorized reviewers can decide a pending post.' USING ERRCODE = '42501';
      END IF;
      RETURN NEW;
    END IF;
  END IF;

  IF NOT moderator THEN
    IF (group_settings->'allow_member_posts') = 'false'::jsonb THEN
      RAISE EXCEPTION 'Posting is limited to community organizers.' USING ERRCODE = '42501';
    END IF;
    IF NEW.type = 'lfg' AND (group_settings->'allow_member_lfg') = 'false'::jsonb THEN
      RAISE EXCEPTION 'Looking-for-players posts are limited to community organizers.' USING ERRCODE = '42501';
    END IF;
    IF (TG_OP = 'INSERT' AND (NEW.type = 'announcement' OR NEW.pinned IS TRUE))
      OR (TG_OP = 'UPDATE' AND (NEW.pinned IS DISTINCT FROM OLD.pinned
        OR (NEW.type = 'announcement' AND OLD.type <> 'announcement'))) THEN
      RAISE EXCEPTION 'Only community organizers can publish announcements or pin posts.' USING ERRCODE = '42501';
    END IF;
  END IF;

  IF TG_OP = 'INSERT' THEN
    NEW.approval_status := CASE WHEN needs_review THEN 'pending' ELSE 'published' END;
  ELSIF needs_review AND
    (NEW.type, NEW.title, NEW.content, NEW.image_url, NEW.poll_options,
      NEW.session_date, NEW.session_time, NEW.max_players, NEW.round_robin_event_id)
    IS DISTINCT FROM
    (OLD.type, OLD.title, OLD.content, OLD.image_url, OLD.poll_options,
      OLD.session_date, OLD.session_time, OLD.max_players, OLD.round_robin_event_id) THEN
    NEW.approval_status := 'pending';
    NEW.pinned := false;
  END IF;
  IF NEW.approval_status <> 'published' AND NEW.pinned IS TRUE THEN
    RAISE EXCEPTION 'Publish this post before pinning it.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.guard_player_community_post() FROM PUBLIC;
CREATE TRIGGER guard_player_community_post BEFORE INSERT OR UPDATE ON public.group_posts
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_community_post();

-- Pending/rejected content must not become visible through alert previews or
-- mentions. Notify when a reviewer publishes a submitted post.
DROP TRIGGER IF EXISTS on_group_post_created_notify ON public.group_posts;
CREATE TRIGGER on_group_post_created_notify AFTER INSERT ON public.group_posts
  FOR EACH ROW WHEN (NEW.approval_status = 'published')
  EXECUTE FUNCTION public.notify_group_post_created();
DROP TRIGGER IF EXISTS trg_notify_group_post_new ON public.group_posts;
CREATE TRIGGER trg_notify_group_post_new AFTER INSERT ON public.group_posts
  FOR EACH ROW WHEN (NEW.approval_status = 'published')
  EXECUTE FUNCTION public.notify_group_post_new();
DROP TRIGGER IF EXISTS on_group_post_mentions ON public.group_posts;
CREATE TRIGGER on_group_post_mentions AFTER INSERT ON public.group_posts
  FOR EACH ROW WHEN (NEW.approval_status = 'published')
  EXECUTE FUNCTION public.notify_mentions_post();
CREATE TRIGGER notify_player_community_post_approved AFTER UPDATE ON public.group_posts
  FOR EACH ROW WHEN (OLD.approval_status = 'pending' AND NEW.approval_status = 'published')
  EXECUTE FUNCTION public.notify_group_post_new();
CREATE TRIGGER mention_player_community_post_approved AFTER UPDATE ON public.group_posts
  FOR EACH ROW WHEN (OLD.approval_status = 'pending' AND NEW.approval_status = 'published')
  EXECUTE FUNCTION public.notify_mentions_post();

-- Keep unpublished content out of engagement flows, including the existing
-- security-definer poll vote RPC.
CREATE FUNCTION public.guard_player_community_post_interaction()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM group_posts WHERE id = NEW.post_id AND approval_status <> 'published') THEN
    RAISE EXCEPTION 'This post is not published.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;
REVOKE ALL ON FUNCTION public.guard_player_community_post_interaction() FROM PUBLIC;
CREATE TRIGGER guard_unpublished_post_comments BEFORE INSERT OR UPDATE ON public.group_post_comments
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_community_post_interaction();
CREATE TRIGGER guard_unpublished_post_reactions BEFORE INSERT ON public.group_post_reactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_community_post_interaction();
CREATE TRIGGER guard_unpublished_post_participants BEFORE INSERT OR UPDATE ON public.group_post_participants
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_community_post_interaction();
CREATE TRIGGER guard_unpublished_post_votes BEFORE INSERT OR UPDATE ON public.group_poll_votes
  FOR EACH ROW EXECUTE FUNCTION public.guard_player_community_post_interaction();

CREATE FUNCTION public.player_community_module_enabled(p_group_id uuid, p_module text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT g.venue_id IS NOT NULL OR g.type = 'venue_official'
      OR CASE p_module
        WHEN 'files' THEN (g.settings->'files_enabled') IS DISTINCT FROM 'false'::jsonb
        WHEN 'chat' THEN (g.settings->'chat_enabled') IS DISTINCT FROM 'false'::jsonb
        ELSE false
      END
    FROM groups g WHERE g.id = p_group_id
  ), false)
$$;

CREATE FUNCTION public.player_community_file_permission(p_group_id uuid, p_action text, p_is_uploader boolean)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT g.venue_id IS NOT NULL OR g.type = 'venue_official'
      OR (gm.role IS NOT NULL AND CASE p_action
        WHEN 'upload' THEN (g.settings->'files_enabled') IS DISTINCT FROM 'false'::jsonb
          AND (gm.role = 'owner'
            OR (gm.role = 'moderator' AND (g.settings->'moderators_can_manage_files') IS DISTINCT FROM 'false'::jsonb)
            OR (g.settings->'allow_member_uploads') IS DISTINCT FROM 'false'::jsonb)
        WHEN 'remove' THEN p_is_uploader OR gm.role = 'owner'
          OR (gm.role = 'moderator' AND (g.settings->'moderators_can_manage_files') IS DISTINCT FROM 'false'::jsonb)
        ELSE false
      END)
    FROM groups g
    LEFT JOIN group_members gm ON gm.group_id = g.id AND gm.user_id = auth.uid() AND gm.status = 'active'
    WHERE g.id = p_group_id
  ), false)
$$;

REVOKE ALL ON FUNCTION public.player_community_module_enabled(uuid,text), public.player_community_file_permission(uuid,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.player_community_module_enabled(uuid,text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.player_community_file_permission(uuid,text,boolean) TO authenticated;

CREATE POLICY player_community_files_enabled ON public.group_files AS RESTRICTIVE FOR SELECT TO anon, authenticated
  USING (public.player_community_module_enabled(group_id, 'files'));
CREATE POLICY player_community_file_upload ON public.group_files AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (public.player_community_file_permission(group_id, 'upload', false));
CREATE POLICY player_community_file_remove ON public.group_files AS RESTRICTIVE FOR DELETE TO authenticated
  USING (public.player_community_file_permission(group_id, 'remove', uploader_id = auth.uid()));

-- Apply the same write rules to the existing bucket, including uploads that
-- never create a group_files metadata row. Existing public URLs still resolve.
CREATE POLICY player_community_file_object_upload ON storage.objects
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK (
    bucket_id <> 'group-files' OR CASE
      WHEN split_part(name,'/',1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        THEN public.player_community_file_permission(split_part(name,'/',1)::uuid, 'upload', false)
      ELSE false
    END
  );
CREATE POLICY player_community_file_object_remove ON storage.objects
  AS RESTRICTIVE FOR DELETE TO authenticated USING (
    bucket_id <> 'group-files' OR CASE
      WHEN split_part(name,'/',1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        THEN public.player_community_file_permission(split_part(name,'/',1)::uuid, 'remove', owner_id::text = auth.uid()::text)
      ELSE false
    END
  );

-- Public object URLs remain usable, but the Storage API must not enumerate
-- player-community paths for outsiders or expose photos still in review.
CREATE FUNCTION private.can_list_player_community_media(
  p_group_id uuid, p_bucket text, p_name text, p_is_uploader boolean
)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT g.venue_id IS NOT NULL OR g.type = 'venue_official'
      OR (public.is_group_member(auth.uid(), g.id) AND CASE p_bucket
        WHEN 'group-files' THEN (g.settings->'files_enabled') IS DISTINCT FROM 'false'::jsonb
        WHEN 'group-message-images' THEN (g.settings->'chat_enabled') IS DISTINCT FROM 'false'::jsonb
        WHEN 'group-post-images' THEN COALESCE(p_is_uploader, false)
          OR public.can_review_player_community_posts(g.id)
          OR EXISTS (
            SELECT 1 FROM public.group_posts p
            WHERE p.group_id = g.id AND p.approval_status = 'published'
              AND split_part(split_part(p.image_url, '?', 1), '/storage/v1/object/public/group-post-images/', 2) = p_name
          )
        ELSE false
      END)
    FROM public.groups g WHERE g.id = p_group_id
  ), true)
$$;
REVOKE ALL ON FUNCTION private.can_list_player_community_media(uuid,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_list_player_community_media(uuid,text,text,boolean) TO anon, authenticated;

CREATE POLICY player_community_media_listing ON storage.objects
  AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (
    CASE WHEN bucket_id IN ('group-files', 'group-post-images', 'group-message-images')
      AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    THEN private.can_list_player_community_media(
      split_part(name, '/', 1)::uuid, bucket_id, name, owner_id::text = auth.uid()::text
    )
    ELSE true END
  );

-- Sending already respects the chat settings. A disabled player-community
-- chat also leaves the inbox and stops serving message history or reactions.
CREATE POLICY player_community_chat_enabled ON public.group_messages
  AS RESTRICTIVE FOR SELECT TO authenticated
  USING (public.player_community_module_enabled(group_id, 'chat'));

CREATE FUNCTION public.guard_disabled_player_community_chat()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE target_group uuid;
BEGIN
  IF auth.uid() IS NULL THEN RETURN NEW; END IF;
  IF TG_TABLE_NAME = 'group_messages' THEN
    target_group := NEW.group_id;
  ELSE
    SELECT group_id INTO target_group FROM group_messages WHERE id = NEW.message_id;
  END IF;
  IF NOT public.player_community_module_enabled(target_group, 'chat') THEN
    RAISE EXCEPTION 'Chat is disabled for this community.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END
$$;

REVOKE ALL ON FUNCTION public.guard_disabled_player_community_chat() FROM PUBLIC;
CREATE TRIGGER guard_disabled_player_community_chat_edit BEFORE UPDATE ON public.group_messages
  FOR EACH ROW EXECUTE FUNCTION public.guard_disabled_player_community_chat();
CREATE TRIGGER guard_disabled_player_community_chat_reaction BEFORE INSERT ON public.group_message_reactions
  FOR EACH ROW EXECUTE FUNCTION public.guard_disabled_player_community_chat();

CREATE OR REPLACE FUNCTION public.social_group_inbox()
RETURNS TABLE(id uuid, name text, icon_url text, member_count integer, updated_at timestamptz, last_message jsonb, unread_count integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT g.id, g.name, g.icon_url, coalesce(g.member_count, 0)::integer, coalesce(g.updated_at, 'epoch'::timestamptz),
    CASE WHEN latest.id IS NULL THEN NULL ELSE jsonb_build_object(
      'content', latest.content, 'image_url', latest.image_url, 'created_at', coalesce(latest.created_at, 'epoch'::timestamptz),
      'senderName', coalesce(p.display_name, p.full_name),
      'senderIsMe', latest.user_id = (SELECT auth.uid())) END,
    unread.amount
  FROM public.group_members mine
  JOIN public.groups g ON g.id = mine.group_id
  LEFT JOIN LATERAL (
    SELECT m.id, m.user_id, m.content, m.image_url, m.created_at FROM public.group_messages m
    WHERE m.group_id = g.id ORDER BY m.created_at DESC NULLS LAST, m.id DESC LIMIT 1
  ) latest ON true
  LEFT JOIN public.profiles_public p ON p.id = latest.user_id
  CROSS JOIN LATERAL (
    SELECT count(*)::integer AS amount FROM (
      SELECT 1 FROM public.group_messages m WHERE m.group_id = g.id
        AND m.user_id <> (SELECT auth.uid())
        AND (coalesce(mine.last_chat_read_at, mine.last_read_at) IS NULL
          OR m.created_at > coalesce(mine.last_chat_read_at, mine.last_read_at))
      LIMIT 100
    ) bounded
  ) unread
  WHERE mine.user_id = (SELECT auth.uid()) AND mine.status = 'active'
    AND public.player_community_module_enabled(g.id, 'chat')
  ORDER BY coalesce(latest.created_at, g.updated_at, 'epoch'::timestamptz) DESC, g.id;
$$;
NOTIFY pgrst, 'reload schema';
COMMIT;
