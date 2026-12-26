import { useQuery } from "@tanstack/react-query";
import { fetchUserRoundRobinEvents, type RoundRobinUserEventEntry } from "@/lib/roundRobin/userEvents";

export function groupRoundRobins(rows: RoundRobinUserEventEntry[]) {
  const active: RoundRobinUserEventEntry[] = [];
  const past: RoundRobinUserEventEntry[] = [];
  let hostingCount = 0;
  let liveCount = 0;
  const seen = new Set<string>();
  for (const row of rows) {
    const { event, role } = row;
    if (seen.has(event.id)) continue;
    seen.add(event.id);
    if (role === "host") hostingCount++;
    if (event.voided || event.status === "voided" || event.status === "completed") {
      past.push(row);
    } else if (event.status === "draft" || event.status === "live") {
      active.push(row);
      if (event.status === "live") liveCount++;
    }
  }
  const start = ({ event }: RoundRobinUserEventEntry) => event.date + (event.start_time ?? "");
  active.sort((a, b) =>
    a.event.status === b.event.status ? start(a).localeCompare(start(b)) : a.event.status === "live" ? -1 : 1,
  );
  past.sort((a, b) => start(b).localeCompare(start(a)));
  return { active, past, liveCount, hostingCount };
}

export const playerRoundRobinsKey = (userId: string | undefined) => ["player-round-robins", userId] as const;

/** Home, Play and history reuse one in-memory list. Refresh on return, including after a score or roster change. */
export function usePlayerRoundRobins(userId: string | undefined) {
  return useQuery({
    queryKey: playerRoundRobinsKey(userId),
    enabled: !!userId,
    queryFn: () => fetchUserRoundRobinEvents(userId!),
    select: groupRoundRobins,
    staleTime: 0,
    gcTime: 2 * 60 * 1000,
  });
}
