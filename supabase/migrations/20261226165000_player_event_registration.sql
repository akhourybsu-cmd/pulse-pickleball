BEGIN;
-- Keep registration under the player's existing access policies. A cancelled
-- place owns the event/user unique key, so rejoining must reuse that row.
CREATE FUNCTION public.register_free_play_event(
  p_event_id uuid, p_user_id uuid, p_waitlist boolean
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  listing public.unified_events;
  full_event boolean;
  result_status text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'Sign in to join this event.';
  END IF;
  -- Serialize this flow's last-spot decisions. The registration trigger
  -- refreshes current_participants in the same transaction.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('pulse:play:' || p_event_id::text, 0));
  SELECT * INTO listing FROM public.unified_events e
   WHERE e.id = p_event_id AND e.visibility = 'public' AND e.is_published
     AND e.status = 'registration_open' AND e.start_time > clock_timestamp()
     AND e.legacy_id IS NULL AND e.event_type IN ('open_play', 'social', 'clinic', 'lesson')
     AND e.price = 0 AND lower(btrim(coalesce(e.price_label, ''))) IN ('', 'free');
  IF NOT FOUND THEN RAISE EXCEPTION 'Registration is unavailable. Refresh the event.'; END IF;

  full_event := listing.max_participants IS NOT NULL
    AND coalesce(listing.current_participants, 0) >= listing.max_participants;
  -- Never silently trade a confirmed place for a waitlist entry or vice versa.
  -- Capped waitlists require organizer visibility of the entire queue.
  IF full_event IS DISTINCT FROM p_waitlist OR
     (full_event AND (listing.waitlist_enabled IS NOT TRUE OR listing.waitlist_max IS NOT NULL)) THEN
    RAISE EXCEPTION 'Availability changed. Check the latest event details.';
  END IF;

  INSERT INTO public.event_registrations AS r (event_id, user_id, status, confirmed_at)
  VALUES (p_event_id, p_user_id, CASE WHEN full_event THEN 'waitlisted' ELSE 'confirmed' END,
    CASE WHEN NOT full_event THEN now() END)
  ON CONFLICT (event_id, user_id) DO UPDATE SET
    status = excluded.status, registered_at = now(), cancelled_at = NULL,
    confirmed_at = excluded.confirmed_at, checked_in_at = NULL, waitlist_position = NULL,
    promoted_at = NULL, promotion_deadline = NULL, promotion_notified_at = NULL, auto_expired = false
  WHERE r.status = 'cancelled' AND r.team_id IS NULL
  RETURNING status INTO result_status;
  IF NOT FOUND THEN RAISE EXCEPTION 'Check your current registration in My Events.'; END IF;
  RETURN result_status;
END;
$$;
REVOKE ALL ON FUNCTION public.register_free_play_event(uuid, uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_free_play_event(uuid, uuid, boolean) TO authenticated;
COMMIT;
