import { useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Calendar, Users, Gamepad2, GraduationCap, Star, Sparkles } from "lucide-react";
import { SearchField } from "@/components/ui/search-field";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useDiscoverEvents, EventTypeFilter, DateRangeFilter } from "@/hooks/useDiscoverEvents";
import { isTournamentsEnabled } from "@/lib/tournaments/featureFlag";
import { UnifiedEventCard } from "@/components/events/UnifiedEventCard";
import { PlayContextBar } from "@/components/play/PlayContextBar";

// Player-side event type chips. Tournament was removed as part of the player/
// venue separation — tournament discovery lives behind the mode toggle on the
// venue side. The `tournament` value is still in EventTypeFilter (so existing
// `?type=tournament` deep links don't crash readTypeParam), but it's hidden
// from the chip list, and the hook excludes tournament rows when `type=all`.
const eventTypeFilters: { value: EventTypeFilter; label: string; icon: React.ReactNode }[] = [
  { value: 'all', label: 'All', icon: <Calendar className="w-3.5 h-3.5" /> },
  { value: 'round_robin', label: 'Round Robin', icon: <Users className="w-3.5 h-3.5" /> },
  { value: 'open_play', label: 'Open Play', icon: <Gamepad2 className="w-3.5 h-3.5" /> },
  { value: 'clinic', label: 'Clinic', icon: <GraduationCap className="w-3.5 h-3.5" /> },
  { value: 'league', label: 'League', icon: <Star className="w-3.5 h-3.5" /> },
  { value: 'social', label: 'Social', icon: <Sparkles className="w-3.5 h-3.5" /> },
];

const dateRangeFilters: { value: DateRangeFilter; label: string }[] = [
  { value: 'all', label: 'Any time' },
  { value: 'today', label: 'Today' },
  { value: 'this_week', label: 'This week' },
  { value: 'this_month', label: 'This month' },
];

interface FindEventsProps {
  hideHeader?: boolean;
}

// Validate that a URL `type` param is a known filter value.
const KNOWN_EVENT_TYPES: ReadonlySet<EventTypeFilter> = new Set([
  'all', 'round_robin', 'tournament', 'open_play', 'clinic', 'league', 'social',
]);
function readTypeParam(value: string | null): EventTypeFilter {
  if (value && KNOWN_EVENT_TYPES.has(value as EventTypeFilter)) {
    // While tournaments are behind their feature flag they must not be
    // reachable at all. `excludeEventTypes` below is overridden by an explicit
    // eventType, so a legacy `?type=tournament` deep link would otherwise
    // surface tournament rows in the player feed — fall back to 'all'.
    if (value === 'tournament' && !isTournamentsEnabled()) return 'all';
    return value as EventTypeFilter;
  }
  return 'all';
}

const KNOWN_DATE_RANGES: ReadonlySet<DateRangeFilter> = new Set([
  'all', 'today', 'this_week', 'this_month',
]);
function readDateRangeParam(value: string | null): DateRangeFilter {
  if (value && KNOWN_DATE_RANGES.has(value as DateRangeFilter)) {
    return value as DateRangeFilter;
  }
  return 'all';
}

export default function FindEvents({ hideHeader = false }: FindEventsProps = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // One URL update per interaction keeps restored searches and shared links in sync.
  const searchQuery = searchParams.get("q") ?? "";
  const eventType = readTypeParam(searchParams.get("type"));
  const dateRange = readDateRangeParam(searchParams.get("when"));
  const filtered = eventType !== "all" || dateRange !== "all";
  const update = (values: { type?: EventTypeFilter; when?: DateRangeFilter; q?: string }) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(values)) {
      if (value === "" || (key !== "q" && value === "all")) next.delete(key);
      else next.set(key, value);
    }
    setSearchParams(next, { replace: true, state: { preserveScroll: true } });
  };
  const clearFilters = () => update({ type: "all", when: "all" });

  const { data: events, isLoading, error } = useDiscoverEvents({
    eventType,
    // Exclude tournament events from the player-side feed — tournaments are
    // a venue/organizer concern now. If a user arrives via legacy
    // /player/play?type=tournament deep link, eventType wins over the
    // exclusion list (handled in the hook), so they still see their target.
    excludeEventTypes: ['tournament'],
    dateRange,
    limit: 50,
  });

  // Client-side search filtering
  const filteredEvents = useMemo(() => {
    if (!events) return [];
    if (!searchQuery.trim()) return events;

    const query = searchQuery.toLowerCase();
    return events.filter(event =>
      event.title.toLowerCase().includes(query) ||
      event.venue_name?.toLowerCase().includes(query) ||
      event.venue_city?.toLowerCase().includes(query) ||
      event.description?.toLowerCase().includes(query)
    );
  }, [events, searchQuery]);

  // Per-filter empty-state copy. Honest language — no fake distances or
  // "near you" claims, just useful next-steps for whatever filter is active.
  const emptyStateCopy: Record<EventTypeFilter, { title: string; description: string }> = {
    all: {
      title: "No events found",
      description: filtered ? "Try another date or view all upcoming events." : "Check back later for upcoming play.",
    },
    round_robin: {
      title: "No round robins available",
      description: "Nothing scheduled yet. Try viewing all events, or host your own.",
    },
    tournament: {
      title: "No tournaments listed",
      description: "Nothing on the schedule right now. Try viewing all events.",
    },
    open_play: {
      title: "No open play sessions",
      description: "Nothing scheduled. Try viewing all events.",
    },
    clinic: {
      title: "No clinics or lessons",
      description: "Nothing scheduled. Try viewing all events.",
    },
    league: {
      title: "No leagues running",
      description: "Try viewing all events.",
    },
    social: {
      title: "No socials scheduled",
      description: "Try viewing all events.",
    },
  };

  return (
    <div className={hideHeader ? undefined : "min-h-screen bg-background"}>
      {!hideHeader && (
        <div className="player-page player-page--narrow pb-0">
          <PlayerPageHeader icon={Calendar} title="Find Events" />
        </div>
      )}
      <div className="mx-auto max-w-3xl space-y-3 px-4 pt-3 sm:px-6">
        <SearchField
          aria-label="Search events"
          placeholder="Search events"
          value={searchQuery}
          onValueChange={(q) => update({ q })}
          className="h-11 rounded-xl border-border/70 bg-card text-base shadow-none lg:text-sm"
        />
        <div className="grid grid-cols-4 gap-1 rounded-2xl border border-border/70 bg-muted/50 p-1" role="group" aria-label="Event dates">
          {dateRangeFilters.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              aria-pressed={dateRange === value}
              onClick={() => update({ when: value })}
              className="pulse-press min-h-11 rounded-xl px-1 text-xs font-semibold leading-tight text-muted-foreground hover:text-foreground aria-pressed:bg-primary/15 aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-primary/50 sm:text-sm"
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="sticky top-[var(--player-shell-header-height,0px)] z-10 border-b border-border/40 bg-background/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-3xl grid-cols-3 gap-1.5 px-4 py-3 sm:grid-cols-6 sm:px-6" role="group" aria-label="Event types">
          {eventTypeFilters.map(({ value, label, icon }) => (
            <button
              key={value}
              type="button"
              aria-pressed={eventType === value}
              onClick={() => update({ type: value })}
              className={cn(
                "pulse-press flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-1 py-1.5 text-xs font-semibold leading-tight max-[359px]:flex-col max-[359px]:gap-1",
                eventType === value
                  ? "border-transparent bg-primary text-[#17191c] shadow-sm"
                  : "border-border/70 bg-card text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="shrink-0" aria-hidden="true">{icon}</span>{label}
            </button>
          ))}
        </div>
      </div>

      <div key={eventType + ":" + dateRange} className="pulse-panel-in mx-auto max-w-3xl px-4 pb-8 pt-4 sm:px-6">
        <PlayContextBar eventType={eventType} />

        {isLoading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-border/70 bg-card px-4 py-12 text-center">
            <div className="w-12 h-12 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-3">
              <Calendar className="w-5 h-5 text-destructive" />
            </div>
            <h3 className="text-base font-medium text-foreground mb-1">Couldn't load events</h3>
            <p className="text-sm text-muted-foreground mb-4">Something went wrong. Try again in a moment.</p>
            <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => window.location.reload()}>
              Try Again
            </Button>
          </div>
        ) : filteredEvents.length === 0 ? (
          // Per-filter empty state — honest copy, helpful CTAs
          <div className="play-controls rounded-2xl border border-border/70 bg-card px-4 py-10 text-center sm:py-12">
            <div className="w-12 h-12 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
              <Calendar className="w-5 h-5 text-muted-foreground/70" />
            </div>
            <h3 className="text-base font-medium text-foreground mb-1">
              {searchQuery
                ? "No results"
                : emptyStateCopy[eventType].title}
            </h3>
            <p className="mx-auto mb-5 max-w-xs break-words text-sm text-muted-foreground">
              {searchQuery
                ? `Nothing matched "${searchQuery}". Try a different search or clear filters.`
                : emptyStateCopy[eventType].description}
            </p>
            <div className="flex flex-col sm:flex-row gap-2 justify-center items-center">
              {searchQuery ? (
                <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => update({ q: "" })}>
                  Clear search
                </Button>
              ) : filtered && (
                <Button className="play-action min-h-11 rounded-xl" onClick={clearFilters}>
                  View all events
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {/* Results Count */}
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                {filteredEvents.length} event{filteredEvents.length !== 1 ? 's' : ''}
              </p>
              {filtered && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="min-h-11 rounded-xl text-xs"
                >
                  Clear filters
                </Button>
              )}
            </div>

            {filteredEvents.map((event) => (
              <div key={event.id}>
                <UnifiedEventCard
                  event={event}
                  onClick={() => {
                    if (event.event_type === 'round_robin') {
                      navigate(`/round-robin/${event.id}`);
                    } else if (event.event_type === 'tournament') {
                      navigate(`/tournaments/${event.id}`);
                    } else {
                      navigate(`/events/${event.id}`);
                    }
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
