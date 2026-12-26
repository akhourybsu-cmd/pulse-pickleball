import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, CalendarDays, CheckCircle2, Clock, MapPin, Users } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useAuthState } from "@/hooks/useAuthState";
import { useMyEventRegistrations } from "@/hooks/useEventRegistrations";
import { usePlayClock } from "@/hooks/usePlayClock";
import { supabase } from "@/integrations/supabase/client";
import { eventPrice, eventTimeRange, registrationLabel, registrationPhase } from "@/lib/playSchedule";
import { isTournamentsEnabled } from "@/lib/tournaments/featureFlag";

export default function PlayEventDetail() {
  const { eventId } = useParams();
  const { user } = useAuthState();
  return <EventListing key={user?.id + "/" + eventId} eventId={eventId!} viewer={user?.id} />;
}

function EventListing({ eventId, viewer }: { eventId: string; viewer?: string }) {
  const back = useReturnNavigation("/player/play", "Play");
  const now = usePlayClock();
  const schedule = useMyEventRegistrations();
  const signup = schedule.registerForEvent;
  const query = useQuery({
    queryKey: ["play-event", eventId, viewer],
    enabled: !!viewer,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("unified_events")
        .select(`
          id, title, description, start_time, end_time, status, event_type, legacy_id,
          is_published, visibility, price, price_label, waitlist_enabled, waitlist_max,
          current_participants, max_participants, location_name, location_address,
          host_group_id, host_user_id, host_venue_id, venue_id, skill_level_min, skill_level_max
        `).eq("id", eventId).abortSignal(signal).maybeSingle();
      if (error) throw error;
      if (!data || (!isTournamentsEnabled() && data.event_type === "tournament")) return null;
      const venueId = data.host_venue_id || data.venue_id;
      const venue = venueId && !data.location_name
        ? (await supabase.from("venues").select("name, city, state").eq("id", venueId).abortSignal(signal).maybeSingle()).data
        : null;
      return { ...data, venue };
    },
  });

  const backButton = (
    <button type="button" onClick={back.goBack} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium hover:underline">
      <ArrowLeft className="h-4 w-4" aria-hidden />Back to {back.label}
    </button>
  );
  const event = query.data;
  if (!event) return (
    <div className="player-page player-page--narrow">
      {backButton}
      {query.isPending ? <Skeleton className="h-52 rounded-2xl" role="status" aria-label="Loading event" /> : (
        <div role="status" className="space-y-3 py-8">
          <h1 className="text-xl font-bold">{query.error ? "Couldn’t load this event" : "This event isn’t available"}</h1>
          {query.error ? <Button disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</Button> :
            <Button asChild><Link to="/player/play">Browse events</Link></Button>}
        </div>
      )}
    </div>
  );
  const phase = registrationPhase({ event, status: "" }, now);
  const registration = schedule.getRegistrationForEvent(eventId);
  const price = eventPrice(event);
  const location = event.location_name || event.venue?.name;
  const address = event.location_address || [event.venue?.city, event.venue?.state].filter(Boolean).join(", ");
  const spots = event.max_participants == null ? null : Math.max(0, event.max_participants - (event.current_participants ?? 0));
  const full = spots === 0;
  const canJoin = phase === "upcoming" && event.status === "registration_open" && event.is_published &&
    event.visibility === "public" && !event.legacy_id && ["open_play", "clinic", "lesson", "social"].includes(event.event_type) &&
    event.price === 0 && (!price || price.toLowerCase() === "free") &&
    (!full || (event.waitlist_enabled && event.waitlist_max == null));
  const host = event.host_group_id ? "/player/community/group/" + event.host_group_id :
    event.host_user_id ? "/player/profile/" + event.host_user_id : null;
  const min = event.skill_level_min?.toFixed(1);
  const max = event.skill_level_max?.toFixed(1);
  const skill = min && max ? min + "–" + max : min ? min + "+" : max ? "Up to " + max : null;
  const state = phase === "cancelled" ? "Event cancelled" : phase === "live" ? "Live now" :
    phase === "past" ? "Event ended" : event.status === "registration_closed" ? "Registration closed" : "";

  return (
    <div className="player-page player-page--narrow [overflow-wrap:anywhere]">
      <PlayerPageHeader title={event.title} subtitle={
        <p className="mt-1 text-sm capitalize text-white/80">{event.event_type.replace(/_/g, " ")}{skill && " · " + skill}</p>
      }>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/15 pt-1 text-white">
          {backButton}
          {state && <span className="text-right text-sm font-semibold text-amber-200">{state}</span>}
        </div>
      </PlayerPageHeader>
      <section aria-label="Event details" className="divide-y divide-border/60">
        <div className="flex items-start gap-3 pb-4">
          <CalendarDays className="mt-1 h-5 w-5 shrink-0 text-amber-900 dark:text-amber-300" aria-hidden />
          <div>
            <h2 className="font-semibold">{format(new Date(event.start_time), "EEEE, MMM d, yyyy")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{eventTimeRange(event)} · Your local time</p>
          </div>
        </div>
        <div className="flex items-start gap-3 py-4">
          <MapPin className="mt-1 h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <h2 className="font-semibold">{location || address || "Location to be announced"}</h2>
            {location && address && <p className="mt-1 text-sm text-muted-foreground">{address}</p>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 py-4">
          <Users className="h-5 w-5 text-muted-foreground" aria-hidden />
          <p className="text-sm font-medium">
            {phase !== "upcoming" || spots == null ? `${event.current_participants ?? 0} registered` :
              full ? "Full" : `${spots} ${spots === 1 ? "spot" : "spots"} left`}
          </p>
          <p className="ml-auto font-semibold">{price || (event.price === 0 ? "Free" : "")}</p>
        </div>
      </section>

      {query.error || schedule.error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 text-sm">
          Couldn’t check your registration.
          <Button variant="outline" disabled={query.isFetching || schedule.isFetching}
            onClick={() => { void query.refetch(); void schedule.refetch(); }}>Try again</Button>
        </div>
      ) : schedule.isLoading ? <Skeleton className="h-12 rounded-xl" /> : registration ? (
        <Link to="/player/my-events" className="flex min-h-14 flex-wrap items-center gap-2 rounded-xl bg-muted px-4 py-2 text-sm font-semibold">
          {registration.status === "confirmed" && phase !== "cancelled"
            ? <CheckCircle2 className="h-5 w-5 text-emerald-700 dark:text-emerald-300" aria-hidden />
            : <Clock className="h-5 w-5" aria-hidden />}
          {phase === "cancelled" ? "Cancelled" : registrationLabel(registration.status)}
          <span className="ml-auto underline">My events</span>
        </Link>
      ) : canJoin ? (
        <Button className="play-action min-h-12 w-full rounded-xl" disabled={signup.isPending || query.isFetching || schedule.isFetching}
          onClick={() => signup.mutate({ eventId, waitlist: full })}>
          {signup.isPending ? "Joining…" : full ? "Join waitlist" : "Join event · Free"}
        </Button>
      ) : phase === "upcoming" && !state && (
        <p className="text-sm text-muted-foreground">Check with the organizer for registration details.</p>
      )}
      {signup.isError && !registration && <p role="alert" className="mt-3 text-sm text-destructive">
        We couldn’t confirm your spot. Check the latest availability and try again.
      </p>}
      {event.description && <p className="mt-5 whitespace-pre-line text-sm leading-relaxed">{event.description}</p>}
      {host && <Button variant="outline" className="mt-4 min-h-11 rounded-xl" asChild>
        <Link to={host}>{event.host_group_id ? "View community" : "View organizer"}</Link>
      </Button>}
    </div>
  );
}
