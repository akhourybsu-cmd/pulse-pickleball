import { useMemo } from "react";
import { Check } from "lucide-react";
import { roundScheduleSummary } from "@/lib/roundRobin/scheduleDisplay";
import type { StandingsSeatRow } from "@/lib/roundRobin/standings";

interface RoundIndexProps {
  rounds: number[];
  rows: (StandingsSeatRow & { round_no: number })[];
  viewed: number;
  live?: number;
  onSelect: (round: number) => void;
}

export function RoundIndex({ rounds, rows, viewed, live, onSelect }: RoundIndexProps) {
  const progress = useMemo(() => {
    const groups = new Map<number, StandingsSeatRow[]>();
    for (const row of rows) {
      const group = groups.get(row.round_no);
      if (group) group.push(row);
      else groups.set(row.round_no, [row]);
    }
    return rounds.map(round => ({ round, ...roundScheduleSummary(groups.get(round) ?? []) }));
  }, [rows, rounds]);

  return (
    <nav className="rr-round-index" aria-label="Event rounds">
      <h2>Rounds <span>Courts resolved</span></h2>
      {progress.map(({ round, scored, resolved, games }) => {
        const done = scored + resolved;
        return (
          <button type="button" key={round} aria-current={round === viewed ? "true" : undefined}
            onClick={() => onSelect(round)}>
            Round {round}
            {round === live && <span className="rr-live-dot">Live</span>}
            <span className="rr-index-progress">
              {games > 0 && done === games && <Check size={15} aria-hidden />}
              {done}/{games}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
