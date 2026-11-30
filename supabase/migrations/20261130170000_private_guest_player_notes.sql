BEGIN;

-- A guest identity can be shared with match and event participants. Its
-- creator's note must not travel with the shared guest record.
CREATE TABLE public.guest_player_notes (
  guest_player_id uuid PRIMARY KEY REFERENCES public.guest_players(id) ON DELETE CASCADE,
  note text NOT NULL,
  CONSTRAINT guest_player_notes_length CHECK (char_length(note) <= 300)
);

ALTER TABLE public.guest_player_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guest_player_notes FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.guest_player_notes TO authenticated;
GRANT ALL ON public.guest_player_notes TO service_role;

CREATE POLICY "Creators can manage their private guest notes"
  ON public.guest_player_notes
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.guest_players AS guest
      WHERE guest.id = guest_player_notes.guest_player_id
        AND guest.created_by = (SELECT auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.guest_players AS guest
      WHERE guest.id = guest_player_notes.guest_player_id
        AND guest.created_by = (SELECT auth.uid())
    )
  );

COMMIT;
