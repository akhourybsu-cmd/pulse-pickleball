import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { matchHistoryPath } from "@/lib/navigation/matchLink";

interface Result {
  id: string;
  mine: number;
  theirs: number;
  date: string;
}

/** Newest first. The subject stays in the URL when viewing another player. */
export function RecentResults({ results, subjectId }: { results: Result[]; subjectId?: string }) {
  if (!results.length) return null;
  return (
    <div className="play-controls min-w-0">
      <p className="mb-2 flex items-center justify-between text-xs font-semibold">
        Recent scores <span className="text-[11px] font-normal opacity-80">Latest first</span>
      </p>
      <div className="flex gap-1.5 sm:gap-2">
        {results.map(({ id, mine, theirs, date }) => {
          const result = mine === theirs ? "Tie" : mine > theirs ? "Win" : "Loss";
          const path = matchHistoryPath(id);
          return (
            <Link
              key={id}
              to={subjectId ? `${path}&player=${encodeURIComponent(subjectId)}` : path}
              aria-label={`View match on ${date}, ${result} ${mine} to ${theirs}`}
              className={cn(
                "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl border px-0.5 py-1 font-display text-xs font-bold tabular-nums hover:brightness-110 focus-visible:outline-offset-2 sm:min-h-14 sm:text-base",
                results.length < 5 && "max-w-40",
                result === "Win" ? "border-amber-300/60 bg-amber-300 text-slate-950" : "border-white/15 bg-white/10 text-white hover:bg-white/20",
              )}
            >
              <span className="text-[10px] font-semibold uppercase leading-none opacity-80">{result}</span>
              <span>{mine}–{theirs}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
