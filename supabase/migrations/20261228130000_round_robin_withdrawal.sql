-- A participant may release their own place before play starts. Serialize with
-- joins and starts on the event, and never apply a stale waitlist confirmation
-- to a newly promoted playing seat.
BEGIN;
CREATE OR REPLACE FUNCTION public.rr_withdraw_registration(
  p_event_id uuid, p_expected_registration text
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  e public.round_robin_events%ROWTYPE;
  seat public.round_robin_players%ROWTYPE;
  actual text;
BEGIN
  IF actor IS NULL OR public.pulse_has_required_mfa() IS NOT TRUE THEN
    RAISE EXCEPTION 'Sign in and verify your account to withdraw.' USING ERRCODE = '42501';
  END IF;
  -- Use the same lock order as join_round_robin_event.
  SELECT * INTO e FROM public.round_robin_events WHERE id = p_event_id FOR UPDATE;
  IF NOT FOUND OR e.organizer_id = actor
     OR public.can_access_private_group(e.group_id) IS NOT TRUE
     OR public.can_access_private_venue(e.venue_id) IS NOT TRUE THEN
    RAISE EXCEPTION 'No eligible registration was found.' USING ERRCODE = '42501';
  END IF;
  SELECT r.* INTO seat FROM public.round_robin_players r
    WHERE r.event_id = e.id AND (r.player_id = actor OR (
      r.player_id IS NULL AND EXISTS (
        SELECT 1 FROM public.guest_players gp
        WHERE gp.id = r.guest_player_id AND gp.linked_user_id = actor
      )))
    ORDER BY (r.player_id IS NOT NULL) DESC, r.joined_at, r.id LIMIT 1 FOR UPDATE OF r;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No eligible registration was found.' USING ERRCODE = '42501';
  END IF;
  IF e.venue_id IS NOT NULL OR EXISTS (
    SELECT 1 FROM public.venue_round_robin_links link WHERE link.round_robin_id = e.id
  ) THEN
    RAISE EXCEPTION 'Manage this booking through the venue.';
  END IF;
  IF e.status IS DISTINCT FROM 'draft' OR coalesce(e.voided, false)
     OR e.date < CURRENT_DATE OR e.registration_deadline <= clock_timestamp() THEN
    RAISE EXCEPTION 'Withdrawals have closed. Contact the organizer.';
  END IF;
  IF seat.status = 'withdrawn' AND NOT seat.active THEN RETURN true; END IF;
  actual := CASE WHEN seat.registration_status = 'waitlisted' THEN 'waitlisted'
                 WHEN seat.active AND coalesce(seat.registration_status, 'confirmed') = 'confirmed' THEN 'confirmed' END;
  IF actual IS NULL OR actual IS DISTINCT FROM p_expected_registration THEN
    RAISE EXCEPTION 'Your registration changed. Reopen the event to check your place.';
  END IF;

  UPDATE public.round_robin_players
    SET active = false, status = 'withdrawn', registration_status = NULL,
        withdrawn_at = clock_timestamp(), withdrawal_reason = 'Player withdrew before start'
    WHERE id = seat.id;

  -- Invalidate a host's pre-withdrawal schedule preview. Some deployments
  -- already bump this version via the roster trigger.
  IF actual = 'confirmed' THEN
    UPDATE public.round_robin_events SET schedule_version = coalesce(schedule_version, 0) + 1
      WHERE id = e.id AND schedule_version IS NOT DISTINCT FROM e.schedule_version;
  END IF;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.rr_withdraw_registration(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rr_withdraw_registration(uuid,text) TO authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
