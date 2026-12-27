import { PlayerEmptyState } from "@/components/layout/PlayerEmptyState";
import { useViewState } from "@/hooks/useNavigationTrail";
import { lazy, Suspense, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Compass, History, ListChecks, Repeat, Trophy } from "lucide-react";
import { toast } from "sonner";
import { JoinCreateActions, PlayerPageHeader, PlayerStatTile } from "@/components/layout/PlayerPageHeader";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuthState } from "@/hooks/useAuthState";
import { usePlayerRoundRobins } from "@/hooks/usePlayerRoundRobins";
import { EventListError, PlayerEventList } from "@/components/round-robin/PlayerEventList";
import { JoinByInviteCodeDialog } from "@/components/round-robin/JoinByInviteCodeDialog";
import { RoundRobinGuide } from "@/components/round-robin/RoundRobinGuide";
import { supabase } from "@/integrations/supabase/client";
import type { RoundRobinUserEvent, RoundRobinUserEventEntry, RoundRobinUserRole } from "@/lib/roundRobin/userEvents";

const Browse = lazy(() => import("@/components/round-robin/AvailableRoundRobinEvents")
  .then(module => ({ default: module.AvailableRoundRobinEvents })));

export default function MyRoundRobinsPage() {
  const { user, loading } = useAuthState();
  return (
    <div className="player-page player-page--narrow">
      {loading || !user ? <Loading /> : <RoundRobins key={user.id} userId={user.id} />}
    </div>
  );
}

function Loading() {
  return (
    <div className="space-y-2" role="status" aria-label="Loading round robins">
      {[1, 2, 3].map(i => <Skeleton key={i} className="h-20 w-full rounded-xl" />)}
    </div>
  );
}

function RoundRobins({ userId }: { userId: string }) {
  const navigate = useNavigate();
  const [joining, setJoining] = useState(false);
  const client = useQueryClient();
  const { data, isLoading, isError, refetch } = usePlayerRoundRobins(userId);
  const { active = [], past = [], liveCount = 0, hostingCount = 0 } = data ?? {};
  const [params, setParams] = useSearchParams();
  const [savedTab, rememberTab] = useViewState<"active" | "past" | "browse">("my-round-robins", "active");
  const requested = params.get("tab");
  const tab = requested === "history" || requested === "past" ? "past"
    : requested === "browse" || requested === "active" ? requested : savedTab;
  const setTab = (value: typeof tab) => {
    rememberTab(value);
    if (params.has("tab")) {
      const next = new URLSearchParams(params);
      next.set("tab", value);
      setParams(next, { replace: true });
    }
  };
  const leaveInFlight = useRef(false);
  const [selected, setSelected] = useState<RoundRobinUserEvent | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [leaveError, setLeaveError] = useState(false);

  async function leaveEvent() {
    if (!selected || leaving || leaveInFlight.current || selected.status !== "draft" || selected.voided) return;
    leaveInFlight.current = true;
    setLeaving(true);
    setLeaveError(false);
    try {
      const { data: changed, error } = await supabase.from("round_robin_players")
        .update({ active: false })
        .eq("event_id", selected.id)
        .eq("player_id", userId)
        .eq("active", true)
        .select("id");
      if (error || !changed.length) {
        setLeaveError(true);
        return;
      }
      toast.success(`You left ${selected.name}`);
      setSelected(null);
      void client.invalidateQueries({ queryKey: ["round-robin-entry", selected.id] });
      void client.invalidateQueries({ queryKey: ["event-registrations", selected.id] });
      void client.invalidateQueries({ queryKey: ["available-round-robin-events", userId] });
    } catch {
      setLeaveError(true);
    } finally {
      leaveInFlight.current = false;
      setLeaving(false);
      void refetch();
    }
  }

  return (
    <>
      <PlayerPageHeader
        title="My Round Robins"
        icon={Repeat}
        action={
          <JoinCreateActions
            onJoin={() => setJoining(true)}
            onCreate={() => navigate("/round-robin/create")}
            createLabel="Host a round robin"
          />
        }
      >
        <div className="mt-3 grid grid-cols-3 gap-2">
          <PlayerStatTile icon={ListChecks} label="Active" value={String(active.length)} />
          <PlayerStatTile icon={Repeat} label="Live now" value={String(liveCount)} />
          <PlayerStatTile icon={Trophy} label="Hosting" value={String(hostingCount)} />
        </div>
      </PlayerPageHeader>
      <JoinByInviteCodeDialog open={joining} onOpenChange={setJoining} />
      <PlayerSegmentedControl<typeof tab>
        value={tab}
        onValueChange={setTab}
        ariaLabel="Round robin views"
        options={[
          { value: "active", label: "Active", icon: ListChecks, count: active.length },
          { value: "past", label: "Past", icon: History, count: past.length },
          { value: "browse", label: "Browse", icon: Compass },
        ]}
      >
        {tab === "browse" ? (
          <Suspense fallback={<Loading />}><Browse userId={userId} /></Suspense>
        ) : (
          <>
            {isError && <EventListError retry={refetch} />}
            {isLoading ? <Loading /> : data && (
              <Registrations key={tab} entries={tab === "active" ? active : past} past={tab === "past"} onLeave={setSelected} onBrowse={() => setTab("browse")} />
            )}
          </>
        )}
      </PlayerSegmentedControl>
      <RoundRobinGuide userId={userId} />
      <AlertDialog open={!!selected} onOpenChange={open => {
        if (!open && !leaving) {
          setSelected(null);
          setLeaveError(false);
        }
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this round robin?</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              You’ll give up your place in {selected?.name}. You may need to register again to rejoin.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {leaveError && (
            <p role="alert" className="text-sm text-destructive">
              Couldn’t confirm your withdrawal. Check your registration with the host or try again.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={leaving}>Keep my place</AlertDialogCancel>
            <AlertDialogAction
              disabled={leaving}
              onClick={event => { event.preventDefault(); void leaveEvent(); }}
            >
              {leaving ? "Leaving…" : "Leave event"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function Registrations({ entries, past, onLeave, onBrowse }: {
  entries: RoundRobinUserEventEntry[];
  past: boolean;
  onLeave: (event: RoundRobinUserEvent) => void;
  onBrowse: () => void;
}) {
  const [role, setRole] = useViewState<RoundRobinUserRole | "all">(`round-robins-role:${past}`, "all");
  const mixed = entries.some(row => row.role === "host") && entries.some(row => row.role === "player");
  if (!entries.length) {
    return (
      <PlayerEmptyState
        icon={past ? History : Repeat}
        title={past ? "No past round robins yet" : "No active round robins"}
        description={past ? "Completed and cancelled rounds will appear here." : "Find a game, enter an organizer’s invite code or host a round robin with your crew."}
        action={!past && <Button className="play-action" onClick={onBrowse}><Compass aria-hidden />Browse open events</Button>}
      />
    );
  }
  return (
    <>
      {mixed && (
        <div role="group" aria-label="Filter by role" className="play-controls mb-2 flex flex-wrap gap-1">
          {(["all", "host", "player"] as const).map(value => (
            <Button key={value} variant="ghost" aria-pressed={role === value} onClick={() => setRole(value)}
              className="rounded-full px-4 aria-pressed:bg-foreground aria-pressed:text-background">
              {{ all: "All", host: "Hosting", player: "Playing" }[value]}
            </Button>
          ))}
        </div>
      )}
      <PlayerEventList
        entries={!mixed || role === "all" ? entries : entries.filter(entry => entry.role === role)}
        showDetails
        onLeave={onLeave}
      />
    </>
  );
}
