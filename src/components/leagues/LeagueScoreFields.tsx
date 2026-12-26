import { useId, useState } from "react";
import { Input } from "@/components/ui/input";

type ScoreProps = {
  sideA: string;
  sideB: string;
  a: string;
  b: string;
  setA: (value: string) => void;
  setB: (value: string) => void;
  disabled?: boolean;
};

/** Only suggest scores after an explicit tap. Either field still accepts a custom result. */
export function LeagueScoreFields({ sideA, sideB, a, b, setA, setB, disabled }: ScoreProps) {
  const prefix = useId();
  const [winner, setWinner] = useState<number | null>(null);
  const sides = [
    { name: sideA, value: a, set: setA },
    { name: sideB, value: b, set: setB },
  ];
  const presets = [11, 15, 21];
  const target = winner === null ? 0 : Number(sides[winner].value);
  const other = winner === null ? null : sides[1 - winner];
  const keyStyle =
    "pulse-press min-h-11 min-w-0 rounded-xl bg-muted text-base font-semibold tabular-nums transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-primary aria-pressed:bg-primary aria-pressed:text-primary-foreground disabled:opacity-60";

  return (
    <div className="min-w-0 space-y-3">
      {sides.map(({ name, value, set }, index) => (
        <div key={index} className="min-w-0 space-y-1.5">
          <label
            htmlFor={prefix + index}
            className="block text-sm font-semibold leading-snug [overflow-wrap:anywhere]"
          >
            {name}
            <span className="sr-only"> score</span>
          </label>
          <div className="grid grid-cols-[1.4fr_repeat(3,minmax(0,1fr))] gap-1.5">
            <Input
              id={prefix + index}
              type="number"
              inputMode="numeric"
              min={0}
              step={1}
              disabled={disabled}
              value={value}
              placeholder="–"
              onFocus={() => setWinner(null)}
              onChange={(event) => {
                set(event.target.value);
                setWinner(null);
              }}
              className="h-11 min-w-0 rounded-xl bg-card px-1 text-center text-xl font-bold tabular-nums shadow-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            />
            {presets.map((score) => (
              <button
                key={score}
                type="button"
                className={keyStyle}
                disabled={disabled}
                aria-label={score + " for " + name}
                aria-pressed={value === String(score)}
                onClick={() => {
                  set(String(score));
                  setWinner(index);
                }}
              >
                {score}
              </button>
            ))}
          </div>
        </div>
      ))}
      {other && presets.includes(target) && (
        <div role="group" aria-label={"Score for " + other.name} className="pulse-panel-in space-y-1.5">
          <p className="text-xs font-semibold text-muted-foreground [overflow-wrap:anywhere]">
            {other.name} · Choose a score
          </p>
          <div className="grid grid-cols-5 gap-1">
            {Array.from({ length: target }, (_, score) => (
              <button
                type="button"
                className={keyStyle}
                key={score}
                disabled={disabled}
                aria-label={score + " for " + other.name}
                aria-pressed={other.value === String(score)}
                onClick={() => {
                  other.set(String(score));
                  setWinner(null);
                }}
              >
                {score}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
