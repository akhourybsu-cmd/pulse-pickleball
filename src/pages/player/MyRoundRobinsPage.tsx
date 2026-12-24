import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { ChevronRight, Plus, Repeat, Trophy, ListChecks, History as HistoryIcon } from "lucide-react";
import { PlayerPageHeader, PlayerStatTile } from "@/components/layout/PlayerPageHeader";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { useAuthState } from "@/hooks/useAuthState";
import { fetchUserRoundRobinEvents } from "@/lib/roundRobin/userEvents";

type Status = "draft" | "live" | "completed" | "voided";
type Role = "host" | "player";

interface RREntry {
  id: string;
  name: string;
  date: string;
  status: Status;
  voided: boolean;
  currentRound: number | null;
  numRounds: number;
  role: Role;
}

/**
 * /player/round-robins — the full history surface for the user.
 *
 * Lists every Round Robin the player is involved in (either as host or
 * confirmed participant), grouped into Active and Past. Replaces the
 * public RoundRobinHub link that the dashboard's "Browse all" used to
 * point at — keeps the player inside their own player path instead of
 * dumping them into a catch-all surface.
 *
 * Active   = status IN ('draft','live')
 * Past     = status IN ('completed','voided')
 *
 * Both groups sorted: live > draft, then date asc for Active;
 * date desc for Past (most recent completion first).
 */
export default function MyRoundRobinsPage() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuthState();
  const userId = user?.id;
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<RREntry[]>([]);
  const [tab, setTab] = useState<"active" | "past">("active");

  useEffect(() => {
    if (authLoading) return;

    let cancelled = false;

    const run = async () => {
      try {
        if (!userId) {
          if (!cancelled) setLoading(false);
          return;
        }
        setLoading(true);

        const userEvents = await fetchUserRoundRobinEvents(userId);

        if (cancelled) return;

        const all: RREntry[] = userEvents.map(({ event, role }) => ({
          id: event.id,
          name: event.name,
          date: event.date,
          status: event.status as Status,
          voided: !!event.voided,
          currentRound: event.current_round,
          numRounds: event.num_rounds,
          role,
        }));

        setEntries(all);
      } catch (err) {
        console.error("Failed to fetch round-robin history", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
  }, [authLoading, userId]);

  const active = entries
    .filter((e) => e.status === "draft" || e.status === "live")
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === "live" ? -1 : 1;
      return a.date.localeCompare(b.date);
    });

  const past = entries
    .filter((e) => e.status === "completed" || e.status === "voided")
    .sort((a, b) => b.date.localeCompare(a.date));

  const visible = tab === "active" ? active : past;

  const liveCount = active.filter((e) => e.status === "live").length;
  const hostingCount = entries.filter((e) => e.role === "host").length;

  return (
    <div className="player-page player-page--narrow">
      <PlayerPageHeader
        title="My Round Robins"
        icon={Repeat}
        action={
          <Button asChild size="sm" className="play-action">
            <Link to="/round-robin/create" aria-label="Host a Round Robin">
              <Plus aria-hidden="true" /> Host
            </Link>
          </Button>
        }
      >
        <div className="mt-3 grid grid-cols-3 gap-2">
          <PlayerStatTile icon={ListChecks} label="Active" value={String(active.length)} />
          <PlayerStatTile icon={Repeat} label="Live now" value={String(liveCount)} />
          <PlayerStatTile icon={Trophy} label="Hosting" value={String(hostingCount)} />
        </div>
      </PlayerPageHeader>
      <PlayerSegmentedControl<typeof tab>
        value={tab}
        onValueChange={setTab}
        ariaLabel="Round robin views"
        options={[
          { value: "active", label: "Active", icon: ListChecks, count: active.length },
          { value: "past", label: "Past", icon: HistoryIcon, count: past.length },
        ]}
      >
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState tab={tab} />
        ) : (
          <div className="space-y-2">
            {visible.map((entry) => (
              <RREventRow
                key={entry.id}
                entry={entry}
                onClick={() => navigate(`/round-robin/${entry.id}`)}
              />
            ))}
          </div>
        )}
      </PlayerSegmentedControl>
    </div>
  );
}

// ---------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------

function RREventRow({ entry, onClick }: { entry: RREntry; onClick: () => void }) {
  const statusLine = (() => {
    if (entry.status === "live" && entry.currentRound) {
      return `Round ${entry.currentRound} of ${entry.numRounds}`;
    }
    if (entry.status === "completed") {
      return `Completed · ${format(parseISO(entry.date + "T00:00:00"), "PP")}`;
    }
    if (entry.status === "voided") {
      return `Voided · ${format(parseISO(entry.date + "T00:00:00"), "PP")}`;
    }
    return format(parseISO(entry.date + "T00:00:00"), "PP");
  })();

  const tileTone =
    entry.status === "live"
      ? "bg-primary text-primary-foreground"
      : entry.status === "voided"
        ? "bg-muted text-muted-foreground"
        : "bg-primary/10 text-primary";

  const isLive = entry.status === "live";

  return (
    <button
      onClick={onClick}
      className={cn(
        "pulse-press w-full flex items-center gap-3 px-3 py-3 rounded-2xl border bg-card/80 backdrop-blur-sm shadow-[0_8px_30px_-20px_hsl(var(--foreground)/0.3)]",
        isLive ? "border-primary/40 bg-primary/[0.03]" : "border-border/60",
        "hover:bg-accent/40 hover:border-border text-left group",
        entry.status === "voided" && "opacity-75",
      )}
    >
      <div className="relative flex-shrink-0">
        {isLive && (
          <span
            aria-hidden
            className="absolute inset-0 rounded-lg bg-primary/40 motion-safe:animate-ping"
          />
        )}
        <div
          className={cn(
            "relative h-10 w-10 rounded-lg flex items-center justify-center",
            tileTone,
            isLive && "ring-2 ring-primary/30",
          )}
        >
          <Trophy className="h-5 w-5" />
        </div>
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 mb-0.5">
          <StatusBadge status={entry.status} />
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {entry.role === "host" ? "Hosting" : "Playing"}
          </span>
        </div>
        <div className="text-sm font-semibold text-foreground truncate leading-tight">{entry.name}</div>
        <div className="text-xs text-muted-foreground truncate mt-0.5">{statusLine}</div>
      </div>

      <ChevronRight className="h-4 w-4 text-muted-foreground/60 group-hover:text-muted-foreground group-hover:translate-x-0.5 transition-all flex-shrink-0" />
    </button>
  );
}

function StatusBadge({ status }: { status: Status }) {
  if (status === "live") {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-primary text-primary-foreground text-[9px] font-bold tracking-wider uppercase">
        <span className="h-1 w-1 rounded-full bg-current motion-safe:animate-pulse" />
        Live
      </span>
    );
  }
  if (status === "completed") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-foreground/90 text-background text-[9px] font-bold tracking-wider uppercase">
        Done
      </span>
    );
  }
  if (status === "voided") {
    return (
      <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-destructive/15 text-destructive text-[9px] font-bold tracking-wider uppercase">
        Voided
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9px] font-bold tracking-wider uppercase">
      Draft
    </span>
  );
}

function EmptyState({ tab }: { tab: "active" | "past" }) {
  return (
    <div className="rounded-xl border border-border/60 bg-card px-6 py-10 text-center">
      <div className="mx-auto h-14 w-14 rounded-full bg-primary/10 flex items-center justify-center mb-4">
        {tab === "active" ? (
          <Repeat className="h-6 w-6 text-primary" />
        ) : (
          <HistoryIcon className="h-6 w-6 text-primary" />
        )}
      </div>
      <p className="text-sm font-medium text-foreground mb-1">
        {tab === "active" ? "No active round robins" : "No past round robins yet"}
      </p>
      <p className="text-xs text-muted-foreground mb-5 max-w-sm mx-auto">
        {tab === "active"
          ? "Host one with your group, or join one with an invite code from your group's organizer."
          : "Completed and cancelled events will appear here once you've played in one."}
      </p>
      {tab === "active" && (
        <Button asChild size="sm" className="play-action h-11">
          <Link to="/round-robin/create">Host a Round Robin</Link>
        </Button>
      )}
    </div>
  );
}
