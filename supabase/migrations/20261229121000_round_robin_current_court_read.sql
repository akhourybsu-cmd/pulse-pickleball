BEGIN;

-- A one-round sub need not have a roster row. A departing player may also
-- keep their current assignment. Limit this exception to reads for that
-- specific live round. Do not change membership or any write permissions.
CREATE OR REPLACE FUNCTION public.rr_current_court_events()
RETURNS TABLE(event_id uuid) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT DISTINCT e.id
    FROM public.round_robin_events e
    JOIN public.round_robin_schedule s ON s.event_id=e.id AND s.round_no=e.current_round
   WHERE auth.uid() IS NOT NULL AND public.pulse_has_required_mfa()
     AND e.status='live' AND NOT coalesce(e.voided,false)
     AND NOT s.is_bye AND NOT coalesce(s.abandoned,false)
     AND s.voided_at IS NULL AND s.superseded_by_schedule_id IS NULL
     AND (auth.uid() IN (s.a1_player_id,s.a2_player_id,s.b1_player_id,s.b2_player_id)
       OR EXISTS (SELECT 1 FROM public.guest_players g WHERE g.linked_user_id=auth.uid()
          AND g.id IN (s.a1_guest_id,s.a2_guest_id,s.b1_guest_id,s.b2_guest_id)))
     AND public.can_access_private_venue(e.venue_id)
     AND public.can_access_private_group(e.group_id);
$$;
REVOKE ALL ON FUNCTION public.rr_current_court_events() FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_current_court_events() TO authenticated,service_role;

DROP POLICY IF EXISTS "Current court event read" ON public.round_robin_events;
CREATE POLICY "Current court event read" ON public.round_robin_events FOR SELECT TO authenticated
  USING (id IN (SELECT event_id FROM public.rr_current_court_events()));
DROP POLICY IF EXISTS "Current court schedule read" ON public.round_robin_schedule;
CREATE POLICY "Current court schedule read" ON public.round_robin_schedule FOR SELECT TO authenticated
  USING (event_id IN (SELECT event_id FROM public.rr_current_court_events()));
DROP POLICY IF EXISTS "Current court roster read" ON public.round_robin_players;
CREATE POLICY "Current court roster read" ON public.round_robin_players FOR SELECT TO authenticated
  USING (event_id IN (SELECT event_id FROM public.rr_current_court_events()));

-- Keep guest display access aligned with the existing participant policy.
CREATE OR REPLACE FUNCTION public.rr_can_read_participant_guest(_guest_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT auth.uid() IS NOT NULL AND public.pulse_has_required_mfa() AND EXISTS (
    SELECT 1 FROM public.round_robin_players p WHERE p.guest_player_id = _guest_id
      AND (public.is_event_participant(p.event_id, auth.uid())
        OR p.event_id IN (SELECT event_id FROM public.rr_current_court_events())));
$$;
REVOKE ALL ON FUNCTION public.rr_can_read_participant_guest(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.rr_can_read_participant_guest(uuid) TO authenticated,service_role;

CREATE OR REPLACE FUNCTION public.my_round_robin_registrations(_include_inactive boolean DEFAULT false)
RETURNS TABLE (event_id uuid) LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp AS $$
  SELECT p.event_id FROM public.round_robin_players p
    WHERE auth.uid() IS NOT NULL AND public.pulse_has_required_mfa()
      AND p.player_id = auth.uid() AND (_include_inactive OR p.active)
  UNION
  SELECT p.event_id FROM public.guest_players g JOIN public.round_robin_players p ON p.guest_player_id = g.id
    WHERE auth.uid() IS NOT NULL AND public.pulse_has_required_mfa()
      AND g.linked_user_id = auth.uid() AND (_include_inactive OR p.active)
  UNION
  SELECT event_id FROM public.rr_current_court_events();
$$;
REVOKE ALL ON FUNCTION public.my_round_robin_registrations(boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.my_round_robin_registrations(boolean) TO authenticated,service_role;

-- Extend only preview visibility and can_open in the existing shared-entry
-- function. Retain invite, venue, claimed-guest and registration behavior.
DO $migration$
DECLARE
  definition text := pg_get_functiondef('public.get_round_robin_entry(uuid,text)'::regprocedure);
  membership text := 'coalesce(manager,false) OR (verified AND coalesce(is_event_participant(e.id,auth.uid()),false)';
BEGIN
  IF position('rr_current_court_events()' IN definition)>0 THEN RETURN; END IF;
  IF array_length(string_to_array(definition,membership),1) IS DISTINCT FROM 3 THEN
    RAISE EXCEPTION 'Unrecognized Round Robin entry checks';
  END IF;
  EXECUTE replace(definition, membership,
    '(verified AND e.id IN (SELECT event_id FROM public.rr_current_court_events())) OR ' || membership);
END
$migration$;
NOTIFY pgrst, 'reload schema';
COMMIT;
