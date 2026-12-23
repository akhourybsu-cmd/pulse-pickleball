import { DoublesCourt } from "@/components/DoublesCourt";

/** Show a capacity ceiling, since balanced rotations can use fewer courts. */
export function CourtLineup({ courts, players, matchesPerRound }: {
  courts: number;
  players: number;
  matchesPerRound?: number;
}) {
  const filled = Math.min(courts, matchesPerRound ?? Math.floor(players / 4));
  return (
    <div className="rr-lineup">
      <div className="flex w-full items-center justify-center gap-2" aria-hidden="true">
        {Array.from({ length: Math.min(4, courts) }, (_, index) => (
          <DoublesCourt
            key={index}
            className={`play-pop min-w-0 max-w-32 flex-1 ${index >= filled ? "opacity-50" : ""}`}
            slots={index < filled ? undefined : []}
          />
        ))}
        {courts > 4 && <span className="text-xs font-bold text-white">+{courts - 4}</span>}
      </div>
      <p className="mt-3 text-center text-xs font-medium tabular-nums text-white" aria-live="polite">
        {filled ? <>Up to <strong className="text-amber-300">{filled * 4}</strong> on court at once</> : "Four players per court"}
      </p>
    </div>
  );
}
