import { supabase } from "@/integrations/supabase/client";

/** Count through the matches.event_id foreign key under the viewer's own permissions.
 * Organizer details live in a public view, so read those separately in bounded batches. */
export async function loadPlayerEvents() {
  const { data: events, error } = await supabase
    .from("events")
    .select("id, name, event_date, start_time, location, organizer_id, status, matches(count)")
    .order("created_at", { ascending: false });
  if (error) throw error;

  const ids = [...new Set(events.map(event => event.organizer_id))];
  const profiles = new Map<string, string>();
  const batchSize = 100;
  const batches = Array.from({ length: Math.ceil(ids.length / batchSize) }, (_, i) =>
    ids.slice(i * batchSize, (i + 1) * batchSize));
  await Promise.all(batches.map(async batch => {
    const { data } = await supabase.from("profiles_public")
      .select("id, display_name, full_name")
      .in("id", batch);
    // A hidden profile should never prevent someone from opening an event.
    for (const profile of data ?? []) {
      const name = profile.display_name || profile.full_name;
      if (profile.id && name) profiles.set(profile.id, name);
    }
  }));

  return events.map(({ matches, ...event }) => ({
    ...event,
    organizer: profiles.get(event.organizer_id),
    matchCount: matches[0]?.count ?? 0,
  }));
}
