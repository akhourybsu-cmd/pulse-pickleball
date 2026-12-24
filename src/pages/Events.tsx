import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useQuery } from "@tanstack/react-query";
import { Link, Navigate } from "react-router-dom";
import { Calendar, ChevronLeft, ChevronRight, MapPin, Plus } from "lucide-react";
import { format, parseISO } from "date-fns";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Footer } from "@/components/Footer";
import { useAuthState } from "@/hooks/useAuthState";
import { loadPlayerEvents } from "@/lib/playerEvents";

export default function Events({ embedded = false }: { embedded?: boolean }) {
  const back = useReturnNavigation("/player/dashboard", "Home");
  const { user, loading } = useAuthState();
  const { data: events, isLoading, isError, refetch } = useQuery({
    queryKey: ["player-events", user?.id],
    enabled: !loading && !!user,
    queryFn: loadPlayerEvents,
    staleTime: 0,
  });
  if (!loading && !user) return <Navigate to="/auth" replace />;

  return (
    <div className={embedded ? undefined : "player-shell min-h-screen overflow-x-clip bg-background"}>
      {!embedded && (
        <nav className="player-toolbar">
          <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-2 sm:px-6">
            <Button variant="ghost" onClick={back.goBack}>
              <ChevronLeft aria-hidden /> Back to {back.label}
            </Button>
            <ThemeToggle />
          </div>
        </nav>
      )}
      <div className="player-page player-page--narrow">
        <PlayerPageHeader
          title="Events"
          icon={Calendar}
          action={
            <Button asChild className="play-action">
              <Link to="/events/new"><Plus aria-hidden /> Create event</Link>
            </Button>
          }
        />
        {isError && (
          <div role="alert" className="flex items-center justify-between gap-3 py-4">
            Couldn’t refresh your events.
            <Button variant="outline" onClick={() => void refetch()}>Retry</Button>
          </div>
        )}
        {loading || isLoading ? (
          <div role="status" className="space-y-3 py-4">
            <span className="sr-only">Loading events</span>
            <Skeleton className="h-20" />
            <Skeleton className="h-20" />
          </div>
        ) : events?.length === 0 && !isError ? (
          <div className="px-4 py-12 text-center">
            <Calendar aria-hidden className="mx-auto mb-4 h-8 w-8 text-muted-foreground" />
            <h2 className="font-semibold">No events yet</h2>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
              Create an event to organize games and track matches with your group.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-border/60">
            {events?.map(event => (
              <li key={event.id}>
                <Link
                  to={`/events/${event.id}`}
                  className="pulse-press -mx-2 flex items-center gap-3 rounded-xl px-2 py-4 hover:bg-muted/70 focus-visible:outline-offset-2"
                >
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                      <span>{event.event_date ? format(parseISO(event.event_date), "PP") : "Date TBD"}</span>
                      {event.start_time && <span>{format(parseISO("2000-01-01T" + event.start_time), "p")}</span>}
                      {event.status && <span className="font-semibold capitalize">{event.status}</span>}
                    </span>
                    <span className="block break-words text-base font-bold">{event.name}</span>
                    {event.location && (
                      <span className="flex items-center gap-1 text-sm text-muted-foreground">
                        <MapPin aria-hidden className="h-4 w-4 shrink-0" />
                        <span className="truncate">{event.location}</span>
                      </span>
                    )}
                    <span className="block break-words text-sm text-muted-foreground">
                      {event.organizer_id === user?.id ? "Hosting · " : event.organizer && `By ${event.organizer} · `}
                      {event.matchCount} {event.matchCount === 1 ? "match" : "matches"}
                    </span>
                  </span>
                  <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {!embedded && <Footer />}
    </div>
  );
}
