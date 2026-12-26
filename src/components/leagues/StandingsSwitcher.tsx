import { Users, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { StandingsMode } from "@/lib/leagues/standings";

export function StandingsSwitcher({ mode, mixed, onChange }: {
  mode: StandingsMode; mixed: boolean; onChange: (mode: StandingsMode) => void;
}) {
  if (!mixed) return null;
  return (
    <div className="space-y-2">
      <div role="group" aria-label="Standings by" className="grid max-w-md grid-cols-2 rounded-2xl bg-muted p-1">
        {(["teams", "players"] as const).map(key => {
          const Icon = key === "teams" ? Users : UserRound;
          return <button key={key} type="button" aria-pressed={mode === key} onClick={() => onChange(key)}
            className={cn("pulse-press inline-flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors",
              mode === key ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
            <Icon aria-hidden className="size-4" />{key === "teams" ? "Teams" : "Players"}
          </button>;
        })}
      </div>
      <p className="text-sm text-muted-foreground">{mode === "teams"
        ? "Games between named teams count here."
        : "Games with individual player assignments count here. Team results stay on the Teams table."}</p>
    </div>
  );
}
