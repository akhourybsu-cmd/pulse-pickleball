import { useInfiniteQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { CalendarDays, CheckCheck, History, RefreshCw, Trophy, Users } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { describeActivity, type EventActivity } from "@/lib/roundRobin/activity";
import type { ViewPlayer } from "@/lib/roundRobin/playerEventSnapshot";
import { withReadDeadline } from "@/lib/roundRobin/readDeadline";
import { ResponsiveSettingsModal } from "./ResponsiveSettingsModal";
import { RoundRobinButton as Button } from "./RoundRobinButton";

interface ActivityProps {
  eventId: string;
  viewerId: string | null;
  players: ReadonlyMap<string, ViewPlayer>;
}
const PAGE_SIZE = 30;

async function readActivity(eventId: string, offset: number) {
  return withReadDeadline(async signal => {
    const { data, error } = await supabase.from("round_robin_audit")
      .select("id, change_type, editor_id, changes, created_at, reason")
      .eq("event_id", eventId)
      .order("created_at", { ascending: false }).order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE).abortSignal(signal);
    if (error) throw error;

    const rows = data.slice(0, PAGE_SIZE);
    const ids = [...new Set(rows.map(row => row.editor_id).filter(Boolean))];
    // The public profile view may not support embedded joins. Missing names
    // should never hide a saved game or a roster change.
    const { data: profiles } = ids.length
      ? await supabase.from("profiles_public").select("id, display_name, full_name").in("id", ids).abortSignal(signal)
      : { data: [] };
    const names = new Map<string, string>(profiles?.map(p => [p.id, p.display_name || p.full_name] as const));
    return {
      entries: rows.map(row => ({ ...row, editor_name: names.get(row.editor_id) || "Organizer" })),
      next: data.length > PAGE_SIZE ? offset + PAGE_SIZE : undefined,
    };
  });
}

function ActivityRow({ entry, players, viewerId }: Pick<ActivityProps, "players" | "viewerId"> & { entry: EventActivity }) {
  const { title, details } = describeActivity(entry, players);
  const type = entry.change_type;
  const Icon = type === "event_complete" ? Trophy : /^(score|match)/.test(type) ? CheckCheck
    : /^(player|participant|roster)/.test(type) ? Users : CalendarDays;
  return (
    <li className="flex gap-3 py-4 first:pt-1 last:pb-1">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
        <Icon aria-hidden size={18} />
      </span>
      <div className="min-w-0 flex-1 space-y-1 text-sm [overflow-wrap:anywhere]">
        <div className="font-semibold tabular-nums">{title}</div>
        {details.map((line, i) => <p key={i} className="leading-snug">{line}</p>)}
        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span>{entry.editor_id === viewerId ? "You" : entry.editor_name}</span>
          <time dateTime={entry.created_at}>{format(new Date(entry.created_at), "MMM d, h:mm a")}</time>
        </div>
      </div>
    </li>
  );
}

function ActivityList({ eventId, viewerId, players }: ActivityProps) {
  const history = useInfiniteQuery({
    queryKey: ["round-robin-activity", eventId, viewerId],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => readActivity(eventId, pageParam),
    getNextPageParam: page => page.next,
    gcTime: 0, staleTime: 0, retry: false,
  });
  // An insert while paging can shift an existing entry onto the next page.
  const entries = new Map(history.data?.pages.flatMap(page => page.entries.map(row => [row.id, row] as const)));
  if (history.isLoading) return <p role="status" className="py-6 text-center text-sm">Loading activity…</p>;
  const failed = history.isError || history.isPaused;
  return (
    <>
      {failed && <div role="alert" className="flex flex-wrap items-center justify-between gap-2 pb-3 text-sm">
        <span>{history.isPaused ? "Waiting for a connection." : "Couldn’t load activity."}</span>
        <Button variant="outline" busy={history.isFetching} onClick={() =>
          void (history.isFetchNextPageError ? history.fetchNextPage() : history.refetch())}>Retry</Button>
      </div>}
      {!failed && entries.size === 0 && <div className="py-8 text-center text-sm text-muted-foreground">
        <History aria-hidden className="mx-auto mb-2" />No changes recorded yet
      </div>}
      <ol className="divide-y divide-border/70">
        {[...entries.values()].map(entry => <ActivityRow key={entry.id} entry={entry} players={players} viewerId={viewerId} />)}
      </ol>
      {history.hasNextPage && !failed && <Button className="mt-3 w-full" variant="outline"
        busy={history.isFetchingNextPage} disabled={history.isFetching}
        onClick={() => void history.fetchNextPage()}>Show earlier changes</Button>}
      {!failed && <Button variant="ghost" className="mt-2 w-full" disabled={history.isFetching}
        busy={history.isRefetching} onClick={() => void history.refetch()}>
        <RefreshCw aria-hidden size={16} />Refresh activity
      </Button>}
    </>
  );
}

export function AuditHistoryDialog({ open, onOpenChange, ...props }: ActivityProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ResponsiveSettingsModal open={open} onOpenChange={onOpenChange} title="Activity log"
      description="Scores, roster changes and event updates, newest first.">
      {open && <ActivityList {...props} />}
    </ResponsiveSettingsModal>
  );
}
