import { Link } from 'react-router-dom';
import { useViewState } from '@/hooks/useNavigationTrail';
import { Button } from '@/components/ui/button';
import { Calendar, Users, ChevronRight, CalendarClock } from 'lucide-react';
import { format, isToday, isTomorrow } from 'date-fns';
import { Skeleton } from '@/components/ui/skeleton';
import { useUpcomingPlay } from '@/hooks/useUpcomingPlay';

function whenLabel(d: Date, dateOnly: boolean): string {
  if (dateOnly) return isToday(d) ? "Today" : isTomorrow(d) ? "Tomorrow" : format(d, "EEE, MMM d");
  if (isToday(d)) return `Today · ${format(d, 'h:mm a')}`;
  if (isTomorrow(d)) return `Tomorrow · ${format(d, 'h:mm a')}`;
  return format(d, 'EEE, MMM d · h:mm a');
}

/**
 * "Your upcoming play" — the player's registered events + active round robins,
 * shown at the top of the Play hub. Renders nothing when there's nothing coming
 * up, so it never clutters the discovery feed for new users.
 */
export function UpcomingPlaySection() {
  const [expanded, setExpanded] = useViewState('play:schedule', false);
  const { items, loading, incomplete, retrying, retry } = useUpcomingPlay();

  if (loading && !items.length) {
    return (
      <div className="px-4 sm:px-6 pt-4 max-w-3xl mx-auto space-y-2">
        <Skeleton className="h-5 w-44 rounded" />
        {[1, 2].map((i) => (
          <Skeleton key={i} className="h-16 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (!items.length && !incomplete) return null;

  const shown = expanded ? items : items.slice(0, 5);
  const more = items.length - 5;

  return (
    <section className="px-4 sm:px-6 pt-4 max-w-3xl mx-auto">
      <div className="flex items-center gap-2 mb-2">
        <CalendarClock className="h-4 w-4 text-primary" />
        <h2 className="text-sm font-semibold tracking-tight font-display">Your upcoming play</h2>
        {!!items.length && <span className="text-xs text-muted-foreground">{items.length}</span>}
        <Link to="/player/my-events" className="ml-auto inline-flex min-h-11 items-center text-xs font-semibold text-amber-900 dark:text-amber-300">My events</Link>
      </div>

      {incomplete && <div role="status" className="flex items-center justify-between gap-3 text-sm text-muted-foreground">
        Some of your schedule couldn’t load.
        <Button variant="outline" className="min-h-11" disabled={retrying} onClick={retry}>Try again</Button>
      </div>}
      <div className="divide-y divide-border/70">
        {shown.map((it) => {
          const Icon = it.kind === 'round_robin' ? Users : Calendar;
          return (
            <Link
              key={it.key}
              to={it.href}
              className="pulse-press w-full flex items-center gap-3 py-3 rounded-xl hover:bg-muted/40 text-left"
            >
              <div className="h-10 w-10 rounded-full bg-primary/15 text-amber-900 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Icon className="h-4 w-4" />
              </div>
              <div className="flex-1 min-w-0 [overflow-wrap:anywhere]">
                <p className="text-sm font-semibold leading-snug">{it.title}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {it.live ? <span className="font-semibold text-emerald-800 dark:text-emerald-300">Live now</span> : whenLabel(it.date, !!it.dateOnly)} · {it.subtitle}
                  {it.role === 'host' ? ' · Hosting' : ''}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
            </Link>
          );
        })}
      </div>

      {more > 0 && (
        <Button variant="ghost" className="mt-1 min-h-11 w-full rounded-xl" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : `Show ${more} more`}
        </Button>
      )}
    </section>
  );
}
