BEGIN;

-- Ownership still limits who can access a note. The session must also
-- satisfy the same verification rule as other PULSE tables.
DROP POLICY IF EXISTS pulse_required_mfa ON public.guest_player_notes;
CREATE POLICY pulse_required_mfa ON public.guest_player_notes AS RESTRICTIVE
  FOR ALL TO authenticated
  USING ((SELECT public.pulse_has_required_mfa()))
  WITH CHECK ((SELECT public.pulse_has_required_mfa()));

COMMIT;
