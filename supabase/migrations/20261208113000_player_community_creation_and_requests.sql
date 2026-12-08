BEGIN;

-- An INSERT ... RETURNING from the browser runs before the owner membership
-- trigger makes a private community readable. Return it after that trigger.
CREATE FUNCTION public.create_player_community(
  p_name text,
  p_type public.group_type,
  p_visibility public.group_visibility,
  p_join_method public.group_join_method,
  p_description text DEFAULT NULL,
  p_city text DEFAULT NULL,
  p_state text DEFAULT NULL
)
RETURNS public.groups
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  actor uuid := auth.uid();
  community_id uuid;
  created public.groups;
BEGIN
  IF actor IS NULL OR NOT public.pulse_has_required_mfa() THEN
    RAISE EXCEPTION 'Sign in to create a community' USING ERRCODE = '42501';
  END IF;
  IF p_type IS NULL OR p_type = 'venue_official' THEN
    RAISE EXCEPTION 'Choose a player community type' USING ERRCODE = '22023';
  END IF;
  IF p_visibility IS NULL OR p_join_method IS NULL THEN
    RAISE EXCEPTION 'Choose how people can find and join the community' USING ERRCODE = '22023';
  END IF;
  IF nullif(trim(p_name), '') IS NULL OR char_length(trim(p_name)) > 50 THEN
    RAISE EXCEPTION 'Enter a community name of up to 50 characters' USING ERRCODE = '22023';
  END IF;
  IF char_length(trim(p_description)) > 500 THEN
    RAISE EXCEPTION 'Keep the description under 500 characters' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.groups (name, type, visibility, join_method, description, city, state, created_by)
  VALUES (trim(p_name), p_type, p_visibility, p_join_method,
          nullif(trim(p_description), ''), nullif(trim(p_city), ''), nullif(trim(p_state), ''), actor)
  RETURNING id INTO community_id;

  SELECT * INTO STRICT created FROM public.groups WHERE id = community_id;
  RETURN created;
END;
$$;
REVOKE ALL ON FUNCTION public.create_player_community(text, public.group_type, public.group_visibility, public.group_join_method, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_player_community(text, public.group_type, public.group_visibility, public.group_join_method, text, text, text) TO authenticated;

-- An applicant can track their own request without reading a private clubhouse.
CREATE FUNCTION public.list_my_player_community_join_requests()
RETURNS TABLE (id uuid, group_id uuid, name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT member.id, member.group_id, g.name
  FROM public.group_members member
  JOIN public.groups g ON g.id = member.group_id
  WHERE member.user_id = auth.uid()
    AND member.status = 'pending'
    AND g.venue_id IS NULL
    AND g.type <> 'venue_official'
    AND public.pulse_has_required_mfa()
  ORDER BY member.joined_at DESC, member.id;
$$;
REVOKE ALL ON FUNCTION public.list_my_player_community_join_requests() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_player_community_join_requests() TO authenticated;

COMMIT;
