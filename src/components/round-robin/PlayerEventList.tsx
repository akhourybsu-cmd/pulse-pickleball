import { Link } from "react-router-dom";
import { RoundProgress, ScheduleMark } from "@/components/play/ScheduleMark";
import { ChevronRight, LogOut } from "lucide-react";
import { format } from "date-fns";
import { roundRobinStart } from "@/lib/playSchedule";
import type { RoundRobinUserEventEntry } from "@/lib/roundRobin/userEvents";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const statusLabel = { live: "Live", draft: "Draft", voided: "Voided", completed: "Completed" };

interface PlayerEventListProps {
  entries: RoundRobinUserEventEntry[];
  showDetails?: boolean;
  onLeave?: (event: RoundRobinUserEventEntry["event"]) => void;
}

export function PlayerEventList({ entries, onLeave, showDetails }: PlayerEventListProps) {
  return (
    <ul className="schedule-list">
      {entries.map(({ event, role }) => {
        const status = event.voided ? "voided" : event.status;
        const live = status === "live";
        const start = roundRobinStart(event);
        const date = format(start, event.start_time ? "PP · h:mm a" : "PP");
        const round = live && event.current_round ? `Round ${event.current_round}${event.num_rounds ? ` of ${event.num_rounds}` : ""}` : null;
        const details = showDetails ? [
          round ? date : event.num_rounds && `${event.num_rounds} ${event.num_rounds === 1 ? "round" : "rounds"}`,
          event.num_courts && `${event.num_courts} ${event.num_courts === 1 ? "court" : "courts"}`,
        ].filter(Boolean).join(" · ") : "";
        return (
          <li key={event.id} className="flex items-center gap-2">
            <Link
              className="schedule-entry pulse-press group min-w-0 flex-1"
              data-live={live || undefined}
              to={`/round-robin/${event.id}`}
            >
              <ScheduleMark date={start} live={live} />
              <span className="min-w-0 flex-1">
                <span className={cn("text-[.9375rem] font-bold", showDetails ? "line-clamp-2 break-words" : "block truncate")}>{event.name}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
                  <span className={live ? "schedule-live" : "font-semibold"}>
                    {statusLabel[status]}
                  </span>
                  <span>· {round ?? date}</span>
                  <span>· {role === "host" ? "Hosting" : "Playing"}</span>
                </span>
                {live && <RoundProgress current={event.current_round} total={event.num_rounds} />}
                {details && <span className="mt-0.5 block text-xs text-muted-foreground">{details}</span>}
              </span>
              <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
            </Link>
            {onLeave && role === "player" && status === "draft" && !event.venue_id &&
              (!event.registration_deadline || new Date(event.registration_deadline).getTime() > Date.now()) && (
              <Button
                variant="ghost"
                size="icon"
                className="h-11 w-11 shrink-0 rounded-full text-muted-foreground hover:text-destructive"
                aria-label={`Leave ${event.name}`}
                onClick={() => onLeave(event)}
              >
                <LogOut aria-hidden />
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function EventListError({ retry }: { retry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-2 text-sm">
      Couldn’t refresh your round robins.
      <Button variant="outline" onClick={retry}>Retry</Button>
    </div>
  );
}
