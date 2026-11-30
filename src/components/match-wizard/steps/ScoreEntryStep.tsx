import { motion, useReducedMotion } from "framer-motion";
import { Trophy } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { MatchScore } from "../MatchScore";
import { useMatchTeams } from "../hooks/useMatchTeams";
import { SCORE_PRESETS, isFinalScoreValid, type MatchFieldUpdater, type MatchWizardFormData, type ScorePreset } from "../hooks/useMatchWizardSteps";

const numberFieldClass = "h-16 w-full min-w-0 border-white/25 bg-white/10 px-1 text-center text-3xl font-bold tabular-nums text-secondary-foreground placeholder:text-secondary-foreground/50 focus-visible:ring-primary/80 sm:h-[4.5rem] sm:text-4xl";

export function ScoreEntryStep({ formData, updateFormData }: {
  formData: MatchWizardFormData;
  updateFormData: MatchFieldUpdater;
}) {
  const { winner, winnerScore, loserScore, scorePreset } = formData;
  const names = useMatchTeams(formData);
  const reduced = useReducedMotion();
  const isCustom = scorePreset === "custom";
  const invalidScore = isCustom && winnerScore !== null && loserScore !== null &&
    !isFinalScoreValid(winnerScore, loserScore);
  const losingScores = scorePreset !== null && scorePreset !== "custom"
    ? Array.from({ length: scorePreset - 1 }, (_, points) => points)
    : [];

  function selectPreset(preset: ScorePreset) {
    updateFormData("scorePreset", preset);
    if (preset === "custom") return;
    updateFormData("winnerScore", preset);
    if (loserScore !== null && !isFinalScoreValid(preset, loserScore)) {
      updateFormData("loserScore", null);
    }
  }

  return (
    <section aria-labelledby="match-score-heading" className="space-y-4">
      <h2 id="match-score-heading" tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
        Who won?
      </h2>
      <div role="group" aria-label="Winning team" className="grid grid-cols-2 gap-3">
        {([1, 2] as const).map((team) => {
          const active = winner === team;
          return (
            <button
              key={team}
              type="button"
              onClick={() => updateFormData("winner", team)}
              aria-pressed={active}
              className={cn(
                "min-h-24 min-w-0 rounded-2xl border bg-card p-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                "motion-safe:transition-colors sm:p-4",
                active ? "border-primary bg-primary/10" : "border-border hover:bg-muted",
              )}
            >
              <span className="mb-1 flex min-h-5 items-center justify-between gap-2 text-xs font-semibold text-muted-foreground">
                Team {team}
                {active && (
                  <motion.span
                    aria-hidden="true"
                    initial={reduced ? false : { scale: 0.55, rotate: -16 }}
                    animate={{ scale: 1, rotate: 0 }}
                    transition={{ type: "spring", stiffness: 460, damping: 23 }}
                    className="rounded-full bg-primary p-1 text-slate-950"
                  >
                    <Trophy className="h-3.5 w-3.5" />
                  </motion.span>
                )}
              </span>
              <span className="block break-words text-sm font-semibold sm:text-base">
                {names[team - 1].map((player) => player.name).join(" & ")}
              </span>
            </button>
          );
        })}
      </div>

      {winner && (
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 7 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.17 }}
          className="space-y-3 rounded-3xl border border-white/10 bg-secondary p-4 text-secondary-foreground shadow-sm sm:p-5"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-semibold">Final score</h3>
            <p className="text-xs text-secondary-foreground/80">Win by 2</p>
          </div>
          <div role="group" aria-label="Winning score presets" className="grid grid-cols-[1fr_1fr_1fr_1.35fr] gap-1.5 sm:gap-2">
            {[...SCORE_PRESETS, "custom" as const].map((preset) => (
              <button
                key={preset}
                type="button"
                aria-pressed={scorePreset === preset}
                onClick={() => selectPreset(preset)}
                className={cn(
                  "min-h-10 min-w-0 rounded-lg border px-1 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-safe:transition-colors",
                  scorePreset === preset ? "border-primary bg-primary text-slate-950" :
                    "border-white/25 bg-white/5 hover:bg-white/15",
                )}
              >
                {preset === "custom" ? "Custom" : preset}
              </button>
            ))}
          </div>
          {scorePreset !== null && (
            <div className="mx-auto grid max-w-sm grid-cols-[1fr_auto_1fr] items-end gap-2 text-center sm:gap-4">
              <div className="min-w-0 space-y-1.5">
                {isCustom ? (
                  <>
                    <Label className="text-secondary-foreground/85" htmlFor="match-winning-score">Winner</Label>
                    <Input
                      id="match-winning-score"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={99}
                      aria-invalid={invalidScore || undefined}
                      aria-describedby={invalidScore ? "match-score-error" : undefined}
                      placeholder="–"
                      value={winnerScore ?? ""}
                      onChange={(event) => updateFormData("winnerScore", Number.isFinite(event.currentTarget.valueAsNumber) ? event.currentTarget.valueAsNumber : null)}
                      className={numberFieldClass}
                    />
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-secondary-foreground/85">Winner</p>
                    <div className="flex h-16 items-center justify-center rounded-md border border-primary/40 bg-primary/10 sm:h-[4.5rem]">
                      <MatchScore value={winnerScore} className="text-4xl text-primary sm:text-5xl" />
                    </div>
                  </>
                )}
              </div>
              <span aria-hidden="true" className="grid h-16 place-items-center text-lg text-secondary-foreground/60 sm:h-[4.5rem]">–</span>
              <div className="min-w-0 space-y-1.5">
                {isCustom ? (
                  <>
                    <Label className="text-secondary-foreground/85" htmlFor="match-losing-score">Loser</Label>
                    <Input
                      id="match-losing-score"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={99}
                      aria-invalid={invalidScore || undefined}
                      aria-describedby={invalidScore ? "match-score-error" : undefined}
                      placeholder="–"
                      value={loserScore ?? ""}
                      onChange={(event) => updateFormData("loserScore", Number.isFinite(event.currentTarget.valueAsNumber) ? event.currentTarget.valueAsNumber : null)}
                      className={numberFieldClass}
                    />
                  </>
                ) : (
                  <>
                    <p className="text-sm font-medium text-secondary-foreground/85">Loser</p>
                    <div className="flex h-16 items-center justify-center rounded-md border border-white/25 bg-white/10 sm:h-[4.5rem]">
                      <MatchScore
                        value={loserScore}
                        className={cn("text-4xl sm:text-5xl", loserScore === null && "text-secondary-foreground/60")}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          )}
          {losingScores.length > 0 && (
            <motion.div
              key={scorePreset}
              role="group"
              aria-labelledby="match-losing-score-label"
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.15 }}
              className="space-y-2 border-t border-white/15 pt-3"
            >
              <p id="match-losing-score-label" className="text-sm font-semibold">Losing score</p>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {losingScores.map((points) => (
                  <button
                    key={points}
                    type="button"
                    aria-pressed={loserScore === points}
                    onClick={() => updateFormData("loserScore", points)}
                    className={cn(
                      "min-h-11 rounded-lg border px-1 text-base font-semibold tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-safe:transition motion-safe:active:scale-95",
                      loserScore === points ? "border-primary bg-primary text-slate-950" : "border-white/20 bg-white/5 hover:bg-white/15",
                    )}
                  >
                    {points}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
          {invalidScore && (
            <p id="match-score-error" role="alert" className="text-sm font-medium text-red-200">
              Use whole numbers from 0 to 99. The winner must lead by at least two points.
            </p>
          )}
        </motion.div>
      )}
    </section>
  );
}
