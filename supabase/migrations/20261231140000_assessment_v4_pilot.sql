-- One development cohort. There are no account identifiers, free text, crosswalks,
-- production attempts or player-rating writes in this schema.
BEGIN;
CREATE SCHEMA pilot_v4;
REVOKE ALL ON SCHEMA pilot_v4 FROM PUBLIC, anon, authenticated;
CREATE TABLE pilot_v4.used_slots (code integer PRIMARY KEY CHECK (code BETWEEN 1 AND 24));
CREATE TABLE pilot_v4.packets (
  code integer PRIMARY KEY REFERENCES pilot_v4.used_slots,
  context text NOT NULL CHECK (context IN ('Club','Open','League')),
  focus integer[] NOT NULL,
  started timestamptz NOT NULL DEFAULT now(),
  expires timestamptz NOT NULL DEFAULT now() + interval '30 days',
  repeat_state text CHECK (repeat_state IN ('Stable','Changed','Missed','ABS','OFF'))
);
CREATE TABLE pilot_v4.sheets (
  packet integer NOT NULL REFERENCES pilot_v4.packets ON DELETE CASCADE,
  visit integer NOT NULL CHECK (visit IN (1,2)),
  lane text NOT NULL CHECK (lane IN ('P','A','B')),
  ticket bytea UNIQUE,
  device bytea UNIQUE,
  until_at timestamptz,
  revision integer NOT NULL DEFAULT 0,
  body jsonb,
  sealed boolean NOT NULL DEFAULT false,
  PRIMARY KEY (packet, visit, lane)
);
ALTER TABLE pilot_v4.used_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE pilot_v4.packets ENABLE ROW LEVEL SECURITY;
ALTER TABLE pilot_v4.sheets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA pilot_v4 FROM PUBLIC, anon, authenticated;

-- Keep only the list of unavailable slots after withdrawal/expiry. All reads and
-- writes also enforce the deadline even if the scheduled cleanup runs late.
SELECT cron.schedule('purge-pulse-pilot-v4', '*/15 * * * *',
  'DELETE FROM pilot_v4.packets WHERE expires <= now()');

CREATE FUNCTION public.admin_pilot_v4(p_action text, p_code integer DEFAULT NULL, p_args jsonb DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  target pilot_v4.packets;
  v integer;
  who text := p_args->>'lane';
  state text := p_args->>'state';
  focus_ids integer[];
  token text;
  deadline timestamptz;
BEGIN
  IF public.is_platform_superadmin() IS NOT TRUE THEN
    RAISE EXCEPTION 'Verified owner required' USING ERRCODE = '42501';
  END IF;
  IF p_action = 'list' THEN
    RETURN jsonb_build_object(
      'used', coalesce((SELECT jsonb_agg(code ORDER BY code) FROM pilot_v4.used_slots),'[]'),
      'packets', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'code',p.code,'context',p.context,'focus',p.focus,'started',p.started,'expires',p.expires,'repeat',p.repeat_state,
        'sheets',(SELECT jsonb_agg(jsonb_build_object(
          'visit',s.visit,'lane',s.lane,'sealed',s.sealed,'until',s.until_at,
          'connected',s.device IS NOT NULL AND NOT s.sealed AND s.until_at > now(),
          'saved',s.revision > 0,
          'body',CASE WHEN s.sealed THEN s.body END
        ) ORDER BY s.visit, s.lane) FROM pilot_v4.sheets s WHERE s.packet=p.code)
      ) ORDER BY p.code) FROM pilot_v4.packets p WHERE p.expires > now()), '[]'));
  END IF;
  IF p_action = 'enroll' THEN
    IF p_args->'consent' IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Permission required'; END IF;
    SELECT array_agg(i::integer ORDER BY pos) INTO focus_ids
      FROM jsonb_array_elements_text(p_args->'focus') WITH ORDINALITY AS f(i,pos);
    IF cardinality(focus_ids) IS DISTINCT FROM 4 OR
       (SELECT count(DISTINCT x) FROM unnest(focus_ids) x WHERE x BETWEEN 0 AND 63) <> 4 THEN
      RAISE EXCEPTION 'Select four distinct V4 items';
    END IF;
    INSERT INTO pilot_v4.used_slots VALUES (p_code);
    INSERT INTO pilot_v4.packets(code,context,focus) VALUES (p_code,p_args->>'context',focus_ids);
    v := 1;
  ELSE
    SELECT * INTO target FROM pilot_v4.packets WHERE code=p_code AND expires > now() FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Packet unavailable'; END IF;
    IF p_action = 'withdraw' THEN
      DELETE FROM pilot_v4.packets WHERE code=p_code;
      RETURN '{}'::jsonb;
    ELSIF p_action = 'return' THEN
      IF target.repeat_state IS NOT NULL OR EXISTS (
        SELECT 1 FROM pilot_v4.sheets WHERE packet=p_code AND NOT sealed
      ) THEN RAISE EXCEPTION 'Finish visit one first'; END IF;
      IF state IS NULL OR state NOT IN ('ABS','OFF','Missed','Stable','Changed') OR
         (state NOT IN ('ABS','OFF') AND p_args->'consent' IS DISTINCT FROM 'true'::jsonb)
        THEN RAISE EXCEPTION 'Check return status and permission'; END IF;
      IF state='Stable' AND ((now() AT TIME ZONE 'UTC')::date -
        (target.started AT TIME ZONE 'UTC')::date) NOT BETWEEN 7 AND 14 THEN
        RAISE EXCEPTION 'Stable visits must be 7 to 14 days apart';
      END IF;
      UPDATE pilot_v4.packets SET repeat_state=state WHERE code=p_code;
      v := 2;
    ELSE
      v := (p_args->>'visit')::integer;
      IF p_action IN ('issue','revoke') THEN
        IF who IN ('A','B') AND NOT EXISTS (SELECT 1 FROM pilot_v4.sheets
          WHERE packet=p_code AND visit=v AND lane='P' AND sealed) THEN
          RAISE EXCEPTION 'Finish private assessment first';
        END IF;
        IF p_action = 'issue' THEN
          token := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
          deadline := least(target.expires,now()+interval '2 hours');
        END IF;
        UPDATE pilot_v4.sheets SET ticket=sha256(convert_to(token,'UTF8')),device=NULL,until_at=deadline
          WHERE packet=p_code AND visit=v AND lane=who AND NOT sealed;
        IF NOT FOUND THEN RAISE EXCEPTION 'Sheet closed'; END IF;
        RETURN jsonb_build_object('ticket',token,'until',deadline);
      ELSIF p_action='close' AND state IN ('ABS','OFF') THEN
        -- Only unfinished sheets without calls may be closed as missing.
        IF EXISTS (SELECT 1 FROM pilot_v4.sheets WHERE packet=p_code AND visit=v AND NOT sealed AND body IS NOT NULL)
          THEN RAISE EXCEPTION 'Seal saved observations from the assigned device'; END IF;
        UPDATE pilot_v4.sheets SET sealed=true,body=jsonb_build_object('missing',state),ticket=NULL,device=NULL,until_at=NULL
          WHERE packet=p_code AND visit=v AND NOT sealed AND body IS NULL;
        IF NOT FOUND THEN RAISE EXCEPTION 'No open sheets'; END IF;
        RETURN '{}'::jsonb;
      ELSE
        RAISE EXCEPTION 'Unknown operation';
      END IF;
    END IF;
  END IF;
  INSERT INTO pilot_v4.sheets(packet,visit,lane) VALUES (p_code,v,'P'),(p_code,v,'A'),(p_code,v,'B');
  IF v=2 AND state IN ('Missed','ABS','OFF') THEN
    UPDATE pilot_v4.sheets SET sealed=true,body=jsonb_build_object('missing',state)
      WHERE packet=p_code AND visit=v AND (lane='P' OR state<>'Missed');
  END IF;
  RETURN '{}'::jsonb;
END $$;
REVOKE ALL ON FUNCTION public.admin_pilot_v4(text,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_pilot_v4(text,integer,jsonb) TO authenticated;

-- Only bounded categorical/number inputs can be saved. Missing (M) on the
-- observation ledger is generated by the matching algorithm, never a coach.
CREATE FUNCTION pilot_v4.validate_sheet(who text, focus_ids integer[], payload jsonb, final boolean)
RETURNS void LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  line jsonb;
  event jsonb;
  n integer;
  idx integer := 0;
  seen integer[] := '{}';
  id integer;
  keynum integer;
  prev integer;
  mode text;
  numeric_opening boolean := false;
  us integer; them integer; is_close boolean; game_point boolean;
BEGIN
  IF payload IS NULL OR final IS NULL OR pg_column_size(payload)>16384 THEN RAISE EXCEPTION 'Invalid sheet'; END IF;
  IF who='P' THEN
    IF NOT final OR jsonb_typeof(payload->'answers') IS DISTINCT FROM 'array'
      OR jsonb_typeof(payload->'stopped') IS DISTINCT FROM 'boolean'
      OR payload - 'answers' - 'stopped' <> '{}' THEN RAISE EXCEPTION 'Invalid response'; END IF;
    n := jsonb_array_length(payload->'answers');
    IF n>48 THEN RAISE EXCEPTION 'Too many answers'; END IF;
    FOR line IN SELECT * FROM jsonb_array_elements(payload->'answers') LOOP
      IF jsonb_array_length(line) IS DISTINCT FROM 2 OR jsonb_typeof(line->0)<>'number' OR jsonb_typeof(line->1)<>'number'
        OR line->>0 !~ '^([0-9]|[1-5][0-9]|6[0-3])$' OR line->>1 !~ '^(-1|[0-9]|10)$'
        THEN RAISE EXCEPTION 'Invalid count'; END IF;
      id := (line->>0)::integer;
      IF id=ANY(seen) OR (idx<32 AND id<>idx) OR (idx BETWEEN 32 AND 34 AND id<>(ARRAY[33,41,52])[idx-31])
        THEN RAISE EXCEPTION 'Invalid question path'; END IF;
      IF idx<16 AND line->>1 <> '-1' THEN numeric_opening := true; END IF;
      seen := array_append(seen,id);
      idx := idx+1;
    END LOOP;
    IF (n>16 AND NOT numeric_opening) OR (payload->'stopped'='false'::jsonb AND n<37 AND (n<>16 OR numeric_opening))
      THEN RAISE EXCEPTION 'Incomplete assessment'; END IF;
    RETURN;
  END IF;
  IF jsonb_array_length(payload) IS DISTINCT FROM 4 THEN RAISE EXCEPTION 'Four rows required'; END IF;
  FOR line IN SELECT * FROM jsonb_array_elements(payload) LOOP
    idx := idx+1;
    mode := line->>0;
    n := jsonb_array_length(line->1);
    IF jsonb_array_length(line)<>2 OR mode IS NULL OR mode NOT IN ('','PLAY','CUT','NONE','OFF')
      OR (mode='' AND final) OR n IS NULL OR n>10 OR (mode='PLAY' AND n=0) OR (mode NOT IN ('PLAY','CUT') AND n>0)
      THEN RAISE EXCEPTION 'Invalid disposition'; END IF;
    prev := 0;
    FOR event IN SELECT * FROM jsonb_array_elements(line->1) LOOP
      IF jsonb_array_length(event)<>6 OR event->>3 IS NULL OR event->>3 NOT IN ('S','F','I','V','X')
        OR (event->>3='I' AND focus_ids[idx] NOT IN (18,19,6,54,57,26))
        OR EXISTS (SELECT 1 FROM jsonb_array_elements(event) WITH ORDINALITY f(x,pos)
            WHERE pos<>4 AND (jsonb_typeof(x)<>'number' OR x::text !~ '^[0-9]{1,3}$'))
        OR (event->>0)::integer NOT BETWEEN 1 AND 3 OR (event->>1)::integer<1 OR (event->>2)::integer<1
        OR (event->>4)::integer>99 OR (event->>5)::integer>99
        THEN RAISE EXCEPTION 'Invalid event'; END IF;
      us := (event->>4)::integer;
      them := (event->>5)::integer;
      IF focus_ids[idx] IN (48,49,50,51,53,54,55,56,57,58,59,61,63) AND event->>3 IN ('S','F','I') THEN
        is_close := least(us,them)>=8 AND abs(us-them)<=2;
        game_point := greatest(us,them)>=10 AND us<>them;
        IF (greatest(us,them)>=11 AND abs(us-them)>=2) OR
           (focus_ids[idx]=48 AND NOT (game_point AND us>them)) OR
           (focus_ids[idx] IN (49,54,59) AND NOT is_close) OR
           NOT (is_close OR game_point) THEN
          RAISE EXCEPTION 'Score does not match this situation';
        END IF;
      END IF;
      keynum := (event->>0)::int*1000000+(event->>1)::int*1000+(event->>2)::int;
      IF keynum<=prev THEN RAISE EXCEPTION 'Check duplicate or unsorted events'; END IF;
      prev := keynum;
    END LOOP;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION pilot_v4.validate_sheet(text,integer[],jsonb,boolean) FROM PUBLIC,anon,authenticated;

-- A one-use invitation binds a fresh, tab-scoped device key. Neither secret
-- is stored in plaintext. No field caller can enumerate packets or other sheets.
CREATE FUNCTION public.field_pilot_v4(p_key text, p_ticket text DEFAULT NULL,
  p_version integer DEFAULT NULL, p_body jsonb DEFAULT NULL, p_seal boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  s pilot_v4.sheets;
  targets integer[];
  h bytea;
  invitation bytea;
BEGIN
  IF p_key IS NULL OR p_key !~ '^[a-f0-9]{64}$' OR (p_ticket IS NOT NULL AND
     (p_ticket !~ '^[a-f0-9]{64}$' OR p_ticket=p_key)) THEN
    RAISE EXCEPTION 'Access ended' USING ERRCODE='42501';
  END IF;
  h := sha256(convert_to(p_key,'UTF8'));
  invitation := sha256(convert_to(p_ticket,'UTF8'));
  SELECT t.* INTO s FROM pilot_v4.sheets t
    WHERE (t.device=h OR (t.ticket=invitation AND t.device IS NULL)) AND t.until_at>now()
    FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access ended' USING ERRCODE='42501'; END IF;
  SELECT focus INTO targets FROM pilot_v4.packets WHERE code=s.packet AND expires>now();
  IF NOT FOUND THEN RAISE EXCEPTION 'Access ended' USING ERRCODE='42501'; END IF;
  IF s.sealed THEN RETURN '{"sealed":true}'::jsonb; END IF;
  IF s.device IS NULL THEN
    UPDATE pilot_v4.sheets SET device=h,ticket=NULL WHERE packet=s.packet AND visit=s.visit AND lane=s.lane;
  END IF;
  IF p_version IS NOT NULL THEN
    IF p_version = s.revision THEN
      PERFORM pilot_v4.validate_sheet(s.lane,targets,p_body,p_seal);
      -- A stopped second form is discarded, never treated as a stable repeat.
      IF s.lane='P' AND s.visit=2 AND p_body->'stopped'='true'::jsonb THEN
        p_body := '{"missing":"Missed"}'::jsonb;
      END IF;
      UPDATE pilot_v4.sheets SET body=p_body,revision=revision+1,sealed=p_seal
        WHERE packet=s.packet AND visit=s.visit AND lane=s.lane RETURNING * INTO s;
    ELSIF NOT (p_version=s.revision-1 AND p_body IS NOT DISTINCT FROM s.body AND p_seal IS FALSE) THEN
      RAISE EXCEPTION 'Sheet already updated' USING ERRCODE='40001';
    END IF;
  END IF;
  IF s.sealed THEN RETURN '{"sealed":true}'::jsonb; END IF;
  RETURN jsonb_build_object('code',s.packet,'visit',s.visit,'lane',s.lane,
    'focus',CASE WHEN s.lane<>'P' THEN targets END,'until',s.until_at,'revision',s.revision,'body',s.body);
END $$;
REVOKE ALL ON FUNCTION public.field_pilot_v4(text,text,integer,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.field_pilot_v4(text,text,integer,jsonb,boolean) TO anon;
COMMIT;
