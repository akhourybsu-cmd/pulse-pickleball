import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, CircleHelp } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export function RoundRobinGuide({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false);
  const { data } = useQuery({
    queryKey: ["round-robin-overview", userId],
    enabled: open,
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [events, players] = await Promise.all([
        supabase.from("round_robin_events").select("num_courts", { count: "exact" }),
        supabase.from("round_robin_players").select("id", { count: "exact", head: true }),
      ]);
      if (events.error || players.error) throw events.error ?? players.error;
      return {
        events: events.count,
        players: players.count,
        // Omit an incomplete total when the server limits the number of rows.
        courts: events.data.length === events.count
          ? events.data.reduce((sum, event) => sum + (event.num_courts ?? 0), 0)
          : null,
      };
    },
  });

  return (
    <details className="mt-6 border-t border-border/60" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="group flex min-h-12 cursor-pointer list-none items-center gap-2 text-sm font-semibold">
        <CircleHelp aria-hidden className="h-4 w-4" />
        How round robins work
        <ChevronDown aria-hidden className="ml-auto h-4 w-4 motion-safe:transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-2 pb-2 text-sm leading-relaxed text-muted-foreground">
        <p><strong className="text-foreground">Playing?</strong> Browse open events or use an invite from your host. Open your event to see your court, next matchup and live standings.</p>
        <p><strong className="text-foreground">Hosting?</strong> Choose your courts, add players or share a registration link, then generate the schedule. Enter scores from your phone and open kiosk mode for a courtside display.</p>
        {data && data.events != null && data.players != null && (
          <p className="pt-1 text-xs tabular-nums">
            {data.events.toLocaleString()} events · {data.players.toLocaleString()} registrations
            {data.courts != null && ` · ${data.courts.toLocaleString()} courts across events`}
          </p>
        )}
      </div>
    </details>
  );
}
