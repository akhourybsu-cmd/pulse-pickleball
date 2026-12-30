-- The signup trigger and the authenticated recovery path share one insert.
-- Existing profiles, including a state deliberately cleared later, are never updated.
BEGIN;
CREATE SCHEMA IF NOT EXISTS private;
CREATE OR REPLACE FUNCTION private.insert_signup_profile(p_id uuid, p_email text, meta jsonb, provider text)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  given text := nullif(btrim(meta->>'first_name'), '');
  family text := nullif(btrim(meta->>'last_name'), '');
  player_name text := nullif(btrim(meta->>'full_name'), '');
  region text;
BEGIN
  -- Older web clients submit the full US name. Profile editing uses postal codes.
  SELECT code INTO region FROM (VALUES
    ('AL','Alabama'), ('AK','Alaska'), ('AZ','Arizona'), ('AR','Arkansas'),
    ('CA','California'), ('CO','Colorado'), ('CT','Connecticut'), ('DE','Delaware'),
    ('DC','District of Columbia'), ('FL','Florida'), ('GA','Georgia'), ('HI','Hawaii'),
    ('ID','Idaho'), ('IL','Illinois'), ('IN','Indiana'), ('IA','Iowa'),
    ('KS','Kansas'), ('KY','Kentucky'), ('LA','Louisiana'), ('ME','Maine'),
    ('MD','Maryland'), ('MA','Massachusetts'), ('MI','Michigan'), ('MN','Minnesota'),
    ('MS','Mississippi'), ('MO','Missouri'), ('MT','Montana'), ('NE','Nebraska'),
    ('NV','Nevada'), ('NH','New Hampshire'), ('NJ','New Jersey'), ('NM','New Mexico'),
    ('NY','New York'), ('NC','North Carolina'), ('ND','North Dakota'), ('OH','Ohio'),
    ('OK','Oklahoma'), ('OR','Oregon'), ('PA','Pennsylvania'), ('RI','Rhode Island'),
    ('SC','South Carolina'), ('SD','South Dakota'), ('TN','Tennessee'), ('TX','Texas'),
    ('UT','Utah'), ('VT','Vermont'), ('VA','Virginia'), ('WA','Washington'),
    ('WV','West Virginia'), ('WI','Wisconsin'), ('WY','Wyoming')
  ) AS states(code, label)
  WHERE upper(btrim(meta->>'state')) IN (code, upper(label));

  IF given IS NOT NULL AND family IS NOT NULL THEN
    player_name := given || ' ' || family;
  END IF;
  INSERT INTO public.profiles (id, email, full_name, first_name, last_name, name_locked, state)
  VALUES (p_id, p_email, coalesce(player_name, nullif(btrim(meta->>'name'), ''), 'Player'),
          given, family, coalesce(provider, 'email') = 'email' AND given IS NOT NULL AND family IS NOT NULL, region)
  ON CONFLICT (id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION private.insert_signup_profile(uuid,text,jsonb,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.insert_signup_profile(NEW.id, NEW.email, NEW.raw_user_meta_data, NEW.raw_app_meta_data->>'provider');
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Keep signup available during a transient profile error. Retry after verified sign-in.
  RAISE LOG 'Signup profile creation failed (SQLSTATE %)', SQLSTATE;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.ensure_my_player_profile()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  player uuid := auth.uid();
BEGIN
  IF player IS NULL OR auth.role() IS DISTINCT FROM 'authenticated'
    OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified sign-in required' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT FROM public.profiles WHERE id = player) THEN RETURN; END IF;
  PERFORM private.insert_signup_profile(u.id, u.email, u.raw_user_meta_data, u.raw_app_meta_data->>'provider')
  FROM auth.users u WHERE u.id = player AND u.deleted_at IS NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_my_player_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_my_player_profile() TO authenticated;
COMMIT;
