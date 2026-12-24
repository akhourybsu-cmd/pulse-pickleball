import { isFuture, parseISO } from 'date-fns';
import { useMyEventRegistrations } from '@/hooks/useEventRegistrations';
import { useAuthState } from '@/hooks/useAuthState';
import { usePlayerRoundRobins } from '@/hooks/usePlayerRoundRobins';

/**
 * Aggregates everything a player has coming up for pickleball play into one
 * list, so the "Play" hub can showcase it above discovery. Two proven sources:
 *
 *   1. Unified-event registrations (open play, clinics, leagues, socials, and
 *      round robins registered through the unified events system) — via the
 *      same useMyEventRegistrations hook the My Events page uses.
 *   2. Round robins the player hosts or actively plays in (round_robin_events
 *      + round_robin_players), which live outside the unified-event
 *      registration table — same query shape as the My Round Robins page.
 *
 * Items are merged and sorted soonest-first. The hook is read-only and degrades
 * to just the event registrations if the round-robin query fails.
 */

export interface UpcomingPlayItem {
  key: string;
  kind: 'event' | 'round_robin';
  title: string;
  subtitle: string;
  date: Date;
  href: string;
  role?: 'host' | 'playing';
}

interface RegistrationRow {
  id: string;
  status: string;
  event?: {
    id: string;
    title: string;
    event_type: string;
    start_time: string;
  } | null;
}

export function useUpcomingPlay() {
  const { user, loading: authLoading } = useAuthState();
  const userId = user?.id;
  const { registrations, isLoading: regLoading } = useMyEventRegistrations();
  const { data, isLoading: rrLoading } = usePlayerRoundRobins(authLoading ? undefined : userId);
  const rrItems: UpcomingPlayItem[] = (data?.active ?? []).map(({ event, role }) => ({
    key: `rr-${event.id}`,
    kind: 'round_robin',
    title: event.name,
    subtitle: event.status === 'live' && event.current_round
      ? `Round robin · Round ${event.current_round}${event.num_rounds ? ` of ${event.num_rounds}` : ''}`
      : 'Round robin',
    date: parseISO(event.date),
    href: `/round-robin/${event.id}`,
    role: role === 'host' ? 'host' : 'playing',
  }));

  const eventItems: UpcomingPlayItem[] = ((registrations as RegistrationRow[] | undefined) ?? [])
    .filter((r) => r.event && r.status !== 'cancelled' && isFuture(new Date(r.event.start_time)))
    .map((r) => ({
      key: `ev-${r.id}`,
      kind: 'event' as const,
      title: r.event!.title,
      subtitle: r.event!.event_type.replace(/_/g, ' '),
      date: new Date(r.event!.start_time),
      href: `/events/${r.event!.id}`,
    }));

  const items = [...eventItems, ...rrItems].sort((a, b) => a.date.getTime() - b.date.getTime());

  return { items, loading: authLoading || regLoading || rrLoading };
}
