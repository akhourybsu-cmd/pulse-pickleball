import { isBefore, startOfDay } from "date-fns";
import { useMyEventRegistrations } from "@/hooks/useEventRegistrations";
import { useAuthState } from "@/hooks/useAuthState";
import { usePlayerRoundRobins } from "@/hooks/usePlayerRoundRobins";
import { usePlayClock } from "@/hooks/usePlayClock";
import { groupRegistrations, playEventPath, registrationLabel, registrationPhase, roundRobinStart } from "@/lib/playSchedule";

export interface UpcomingPlayItem {
  key: string;
  kind: "event" | "round_robin";
  title: string;
  subtitle: string;
  date: Date;
  href: string;
  live: boolean;
  currentRound?: number | null;
  totalRounds?: number;
  dateOnly?: boolean;
  role?: "host" | "playing";
}

export function useUpcomingPlay() {
  const { user, loading: authLoading } = useAuthState();
  const events = useMyEventRegistrations();
  const rounds = usePlayerRoundRobins(authLoading ? undefined : user?.id);
  const now = usePlayClock();
  const items: UpcomingPlayItem[] = [];
  for (const { event, role } of rounds.data?.active ?? []) {
    const date = roundRobinStart(event);
    const live = event.status === "live";
    if (!Number.isFinite(date.getTime()) || (!live && isBefore(date, startOfDay(now)))) continue;
    items.push({
      key: "rr-" + event.id, kind: "round_robin", title: event.name, live, date, dateOnly: !event.start_time,
      currentRound: event.current_round, totalRounds: event.num_rounds,
      subtitle: live && event.current_round
        ? `Round ${event.current_round}${event.num_rounds ? " of " + event.num_rounds : ""}`
        : "Round robin",
      href: "/round-robin/" + event.id,
      role: role === "host" ? "host" : "playing",
    });
  }
  const { upcoming, unavailable } = groupRegistrations(events.registrations, now);
  for (const registration of upcoming) {
    const event = registration.event!;
    const type = event.event_type.replace(/_/g, " ");
    items.push({
      key: "ev-" + registration.id, kind: "event", title: event.title,
      subtitle: type + " · " + registrationLabel(registration.status),
      date: new Date(event.start_time), live: registrationPhase(registration, now) === "live",
      href: playEventPath(event),
    });
  }
  items.sort((a, b) => Number(b.live) - Number(a.live) || a.date.getTime() - b.date.getTime());

  return {
    items,
    loading: authLoading || events.isLoading || rounds.isLoading,
    incomplete: !!(rounds.error || events.error || unavailable.length),
    retrying: rounds.isFetching || events.isFetching,
    retry: () => { void events.refetch(); void rounds.refetch(); },
  };
}
