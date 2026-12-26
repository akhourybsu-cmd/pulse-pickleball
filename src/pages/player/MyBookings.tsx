import { PlayerEmptyState } from "@/components/layout/PlayerEmptyState";
import { useViewState } from "@/hooks/useNavigationTrail";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { RentalParty } from "@/components/venue/RentalParty";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CalendarX2,
  Clock,
  LayoutGrid,
  Loader2,
  MapPin,
  Ticket,
  Trash2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useMyBookings } from "@/hooks/useMyBookings";
import {
  formatDayLabel,
  groupByDay,
  type BookingEntry,
} from "@/lib/venues/bookings";
import { formatSlotTime } from "@/lib/venues/availability";

/**
 * Everything the player has booked.
 *
 * Court holds and event sign-ups appear on one list, because a player does not
 * think of them as different things — both are "I am playing at this time", and
 * separating them is how people end up double-booked.
 *
 * Grouped by day rather than shown as a flat list: the useful question is
 * "what have I got on Saturday", not "what is my 14th booking".
 */
export default function MyBookings() {
  const navigate = useNavigate();
  const back = useReturnNavigation("/player/profile", "Profile");
  const [tab, setTab] = useViewState<"upcoming" | "history">("my-bookings", "upcoming");
  const { upcoming, past, loading, error, refresh, refreshing } = useMyBookings();
  const entries = tab === "upcoming" ? upcoming : past;

  return (
    <div className="player-page player-page--narrow">
      <PlayerPageHeader title="My Bookings" avatar={
        <Button variant="ghost" size="icon" onClick={back.goBack} aria-label={`Back to ${back.label}`}>
          <ArrowLeft aria-hidden />
        </Button>
      } />
      <PlayerSegmentedControl<typeof tab>
        ariaLabel="Bookings" value={tab} onValueChange={setTab}
        options={[
          { value: "upcoming", label: "Upcoming", icon: Ticket, count: upcoming.length },
          { value: "history", label: "History", icon: Clock },
        ]}
      >
        {error && (
          <div role="alert" className="mb-3 flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
            <p className="min-w-0 flex-1 basis-44">
              {entries.length ? "Couldn't refresh your bookings. These details may be out of date." : "We couldn’t check your bookings."}
            </p>
            <Button variant="outline" className="min-h-11 rounded-full" onClick={refresh} disabled={refreshing}>
              {refreshing ? "Checking…" : "Try again"}
            </Button>
          </div>
        )}
        {loading ? <BookingSkeleton /> : entries.length > 0 ? (
          <BookingList entries={entries} onChanged={refresh} cancellable={tab === "upcoming" && !error} />
        ) : !error && (tab === "upcoming" ? (
          <PlayerEmptyState
            icon={Ticket} title="Nothing booked"
            description="Book a court or join a session at one of your venues."
            action={<Button className="play-action" onClick={() => navigate("/player/community?view=explore")}>Find a venue</Button>}
          />
        ) : (
          <PlayerEmptyState icon={CalendarX2} title="No past bookings" description="Your previous court bookings and sessions will appear here." />
        ))}
      </PlayerSegmentedControl>
    </div>
  );
}

function BookingSkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} className="h-[76px] w-full rounded-xl" />
      ))}
    </div>
  );
}

function BookingList({
  entries,
  onChanged,
  cancellable = false,
}: {
  entries: BookingEntry[];
  onChanged: () => void;
  cancellable?: boolean;
}) {
  const groups = groupByDay(entries);

  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <section key={group.day.toISOString()} className="space-y-2">
          <h2 className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
            {formatDayLabel(group.day)}
          </h2>
          <div className="space-y-2">
            {group.entries.map((entry) => (
              <BookingCard
                key={entry.id}
                entry={entry}
                onChanged={onChanged}
                cancellable={cancellable}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function BookingCard({
  entry,
  onChanged,
  cancellable,
}: {
  entry: BookingEntry;
  onChanged: () => void;
  cancellable: boolean;
}) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [working, setWorking] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);

  const held = entry.kind === "reservation";
  const waitlisted = entry.rsvpStatus === "waitlist";

  const cancel = async () => {
    setWorking(true);

    // Cancelling means different things for the two kinds. Deleting a court you
    // hold frees it; for a session someone else is running you only withdraw
    // your own place, and deleting their event would be wildly wrong.
    const { data: auth } = await supabase.auth.getUser();
    const userId = auth.user?.id;

    const { error } = held
      ? await supabase.from("group_events").delete().eq("id", entry.id)
      : await supabase
          .from("group_event_rsvps")
          .delete()
          .eq("event_id", entry.id)
          .eq("user_id", userId ?? "");

    setWorking(false);

    if (error) {
      toast({
        title: "Could not cancel",
        description: error.message,
        variant: "destructive",
      });
      return;
    }

    toast({
      title: held ? "Booking cancelled" : "Left session",
      description: held
        ? "The court is free again."
        : "Your place has been given up.",
    });
    onChanged();
  };

  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-muted-foreground">
          <Clock className="h-3.5 w-3.5" />
          {formatSlotTime(entry.start)}
          {entry.end ? ` – ${formatSlotTime(entry.end)}` : ""}
        </span>

        <Badge
          variant="outline"
          className={cn(
            "shrink-0 text-[10px] font-bold uppercase tracking-[0.1em]",
            waitlisted &&
              "border-amber-500/40 text-amber-600 dark:text-amber-400",
          )}
        >
          {held
            ? entry.canCancel === false
              ? "Private booking"
              : "Court held"
            : waitlisted
              ? "Waitlist"
              : "Going"}
        </Badge>
      </div>

      <button
        type="button"
        onClick={() => navigate(`/player/community/group/${entry.groupId}`)}
        className="mt-1 block min-h-11 w-full text-left text-base font-bold leading-tight [overflow-wrap:anywhere] hover:underline"
      >
        {entry.title}
      </button>

      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {entry.venueName && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <MapPin className="h-3 w-3 shrink-0" />
            <span className="truncate">{entry.venueName}</span>
          </span>
        )}
        {entry.courtName && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <LayoutGrid className="h-3 w-3 shrink-0" />
            <span className="truncate">{entry.courtName}</span>
          </span>
        )}
      </div>

      {entry.canCancel === false && (
        <p className="mt-2 text-xs text-muted-foreground">
          Contact the renter or venue for booking changes.
        </p>
      )}
      {held && entry.format === "reservation" && (
        <details
          className="mt-3"
          onToggle={(e) => setPartyOpen(e.currentTarget.open)}
        >
          <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">
            Players & venue waiver
          </summary>
          {partyOpen && (
            <RentalParty booking={entry.privateBookingId || entry.id} />
          )}
        </details>
      )}
      {cancellable && entry.canCancel !== false && entry.paymentOrderId && (
        <div className="mt-3 flex justify-end">
          <Button
            variant="outline"
            size="sm"
            className="h-auto min-h-11 whitespace-normal"
            onClick={() =>
              navigate(`/player/payments?order=${entry.paymentOrderId}`)
            }
          >
            Payment & cancellation options
          </Button>
        </div>
      )}
      {cancellable && entry.canCancel !== false && !entry.paymentOrderId && (
        <div className="mt-2.5 flex justify-end">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11 text-muted-foreground hover:text-destructive"
                disabled={working}
              >
                {working ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                )}
                {held ? "Cancel booking" : "Leave session"}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {held ? "Cancel this booking?" : "Leave this session?"}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {held
                    ? "The court goes back on the grid for anyone to take."
                    : "Your place is given up, and someone on the waitlist may take it."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction
                  onClick={cancel}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {held ? "Cancel booking" : "Leave"}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </div>
  );
}
