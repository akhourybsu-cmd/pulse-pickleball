import { ScheduleMark } from "@/components/play/ScheduleMark";
import { PlayerEmptyState } from "@/components/layout/PlayerEmptyState";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Calendar, ChevronRight, Search } from "lucide-react";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { useViewState } from "@/hooks/useNavigationTrail";
import { useMyEventRegistrations } from "@/hooks/useEventRegistrations";
import { usePlayClock } from "@/hooks/usePlayClock";
import { eventTimeRange, groupRegistrations, playEventPath, registrationLabel, registrationPhase } from "@/lib/playSchedule";
import { cn } from "@/lib/utils";

const tabs = [
  { value: "upcoming", label: "Upcoming" },
  { value: "past", label: "Past" },
  { value: "cancelled", label: "Cancelled" },
] as const;

export default function MyEvents() {
  const [tab, setTab] = useViewState<typeof tabs[number]["value"]>("my-events:tab", "upcoming");
  const { registrations, isLoading, isFetching, error, refetch, cancelRegistration } = useMyEventRegistrations();
  const [cancelling, setCancelling] = useState<{ id: string; status: string }>();
  const lock = useRef(false);
  const now = usePlayClock();
  const groups = groupRegistrations(registrations, now);
  const selected = groups.upcoming.find(reg => reg.id === cancelling?.id && reg.status === cancelling.status);
  const incomplete = !!error || !!groups.unavailable.length;
  const saving = cancelRegistration.isPending;
  const canCancel = (reg: typeof registrations[number]) =>
    registrationPhase(reg, now) === "upcoming" && ["confirmed", "waitlisted", "pending"].includes(reg.status);

  function cancel() {
    if (lock.current || !selected || !canCancel(selected) || error) return;
    lock.current = true;
    cancelRegistration.mutate({ id: selected.id, status: selected.status }, {
      onSuccess: () => setCancelling(undefined),
      onError: () => { void refetch(); },
      onSettled: () => { lock.current = false; },
    });
  }

  return (
    <div className="player-page player-page--narrow">
      <PlayerPageHeader icon={Calendar} title="My Events" action={
        <Button asChild className="play-action min-h-11 rounded-xl px-3">
          <Link to="/player/play"><Search className="h-4 w-4" aria-hidden />Find play</Link>
        </Button>
      } />
      {isLoading ? (
        <div className="space-y-3" role="status" aria-label="Loading registrations">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 rounded-xl" />)}
        </div>
      ) : (
        <PlayerSegmentedControl<typeof tab>
          ariaLabel="Event registrations" value={tab} onValueChange={setTab}
          options={tabs.map(item => ({ ...item, count: groups[item.value].length }))}
          panelClassName="space-y-3"
        >
          {incomplete && (
            <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-sm">
              {error ? "Couldn’t refresh your registrations." : "Some event details are unavailable."}
              <Button className="min-h-11" disabled={isFetching} variant="outline" onClick={() => void refetch()}>Try again</Button>
            </div>
          )}
          {!groups[tab].length && !incomplete && (
            <PlayerEmptyState
              icon={Calendar}
              title={tab === "cancelled" ? "No cancelled registrations" : tab === "past" ? "No past events" : "No upcoming events"}
              description={tab === "cancelled" ? "Events you withdraw from or an organizer cancels will appear here." :
                tab === "past" ? "After you play, find your past registrations here." : "Join an event to see your court time, venue and registration status here."}
              action={tab === "upcoming" && <Button asChild className="play-action"><Link to="/player/play"><Search aria-hidden />Browse events</Link></Button>}
            />
          )}
          {groups[tab].map(reg => {
            const event = reg.event;
            if (!event) return <p key={reg.id} className="text-sm text-muted-foreground">Cancelled · Event no longer available</p>;
            const live = registrationPhase(reg, now) === "live";
            const date = new Date(event.start_time);
            const status = event.status === "cancelled" ? "cancelled" : reg.status;
            return (
              <article key={reg.id} className="overflow-hidden rounded-2xl border border-border/60 bg-card">
                <Link to={playEventPath(event)} className="pulse-press flex items-center gap-3 p-3 text-left hover:bg-muted/40 sm:p-4">
                  <ScheduleMark date={date} year />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold">
                      {live && <span className="schedule-live">Live now</span>}
                      <span className={cn(status === "cancelled" ? "text-muted-foreground" : "text-amber-900 dark:text-amber-300")}>
                        {registrationLabel(status)}
                      </span>
                    </div>
                    <h2 className="text-base font-semibold leading-snug [overflow-wrap:anywhere]">{event.title}</h2>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {format(date, "EEE")} · {eventTimeRange(event)}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
                {canCancel(reg) && (
                  <div className="flex justify-end border-t border-border/60 px-2">
                    <Button variant="ghost" disabled={!!error || saving} className="min-h-11 text-sm text-muted-foreground"
                      aria-label={`Cancel registration for ${event.title}`} onClick={() => { cancelRegistration.reset(); setCancelling({ id: reg.id, status: reg.status }); }}>
                      {reg.status === "waitlisted" ? "Leave waitlist" : "Cancel registration"}
                    </Button>
                  </div>
                )}
              </article>
            );
          })}
        </PlayerSegmentedControl>
      )}
      <AlertDialog open={!!selected && canCancel(selected)} onOpenChange={open => { if (!open && !lock.current) setCancelling(undefined); }}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{selected?.status === "waitlisted" ? "Leave the waitlist?" : "Cancel your registration?"}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              You’ll give up your place for <strong>{selected?.event?.title}</strong>
              {selected?.event && " on " + format(new Date(selected.event.start_time), "MMM d 'at' h:mm a")}. You may lose your spot if you rejoin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {(cancelRegistration.isError || error) && <p role="alert" className="text-sm text-destructive">Couldn’t confirm this change. Refresh your registrations and try again.</p>}
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={saving}>Keep my place</AlertDialogCancel>
            <AlertDialogAction disabled={saving || !!error} className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={e => { e.preventDefault(); cancel(); }}>
              {saving ? "Saving…" : selected?.status === "waitlisted" ? "Leave waitlist" : "Yes, cancel"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
