import { cn } from "@/lib/utils";

/** Record and win rate always refer to the same set of decided games. */
export function PlayerRecord({ matches, wins, losses, className }: {
  matches: number;
  wins: number;
  losses: number;
  className?: string;
}) {
  const decisions = wins + losses;
  const winRate = decisions > 0 ? Math.round(100 * wins / decisions) : null;
  const stats = [
    { label: "Matches", value: matches },
    { label: "Wins – losses", value: `${wins}–${losses}` },
    { label: "Win rate", value: winRate === null ? "—" : `${winRate}%` },
  ];
  return (
    <div className={cn("min-w-0 text-white", className)}>
      <dl className="grid grid-cols-[1fr_1.35fr_1fr] divide-x divide-white/15 text-center">
        {stats.map(({ label, value }) => (
          <div className="flex min-w-0 flex-col-reverse items-center gap-1 px-1" key={label}>
            <dt className="text-[11px] font-medium leading-tight text-white/80 sm:text-xs">{label}</dt>
            <dd className={cn("break-words font-display text-xl font-bold leading-tight tracking-tight tabular-nums sm:text-2xl", label === "Win rate" && "text-amber-300")}>
              <span className="play-pop inline-block" key={value}>{value}</span>
            </dd>
          </div>
        ))}
      </dl>
      {winRate !== null && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/20" aria-hidden>
          <div className="player-record-fill h-full origin-left rounded-full bg-amber-300 motion-safe:transition-transform motion-safe:duration-500" style={{ transform: `scaleX(${winRate / 100})` }} />
        </div>
      )}
    </div>
  );
}
