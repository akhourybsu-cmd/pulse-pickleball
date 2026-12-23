import { Calendar, MapPin, Pencil, Trophy } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn, formatDateEST } from "@/lib/utils";
import { MatchScore } from "../MatchScore";
import { useMatchTeams } from "../hooks/useMatchTeams";
import type { MatchFieldUpdater, MatchWizardFormData } from "../hooks/useMatchWizardSteps";

export function ReviewStep({ formData, updateFormData, onEdit }: {
  formData: MatchWizardFormData;
  updateFormData: MatchFieldUpdater;
  onEdit: (id: "players" | "score" | "date-location") => void;
}) {
  const teams = useMatchTeams(formData);
  const hasGuests = teams.some((team) => team.some((player) => player.isGuest));
  const updatesRatings = formData.updateRatings && !hasGuests;

  return (
    <section aria-labelledby="match-review-heading" className="space-y-3">
      <h2 id="match-review-heading" tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
        Review Match
      </h2>
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-secondary text-secondary-foreground shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 px-4 py-3 text-sm sm:px-5">
          <span className="font-semibold">{formData.matchFormat === "singles" ? "Singles" : "Doubles"}</span>
          <span className="inline-flex items-center gap-1.5 text-secondary-foreground/85">
            <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
            {formatDateEST(formData.matchDate, "EEEE, MMMM d, yyyy")}
          </span>
        </div>
        <div className="grid grid-cols-2 divide-x divide-white/15">
          {([1, 2] as const).map((team) => {
            const won = formData.winner === team;
            return (
              <div key={team} className={cn("min-w-0 p-4 sm:px-5", won && "bg-primary/10")}>
                <div className="flex min-h-5 items-center gap-1.5 text-xs font-semibold">
                  {won && <Trophy aria-hidden="true" className="h-4 w-4 shrink-0 text-primary" />}
                  {won ? "Winner" : `Team ${team}`}
                </div>
                <MatchScore
                  value={won ? formData.winnerScore : formData.loserScore}
                  className={cn("my-1.5 text-4xl sm:text-5xl", won && "text-primary")}
                />
                <ul className="mt-0.5 space-y-1 text-sm">
                  {teams[team - 1].map((player, index) => (
                    <li key={index} className="flex flex-wrap items-baseline gap-x-1.5 break-words">
                      <span className="min-w-0 break-words font-medium">{player.name}</span>
                      {player.isGuest && <span className="text-xs text-secondary-foreground/75">Guest</span>}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <div className="flex items-center gap-2 border-t border-white/15 px-4 py-2.5 text-sm text-secondary-foreground/85 sm:px-5">
          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0" />
          {formData.customLocation?.name || "No location added"}
        </div>
      </div>
      <div className="flex gap-2" role="group" aria-label="Edit match details">
        {([
          ["players", "Players"],
          ["score", "Score"],
          ["date-location", "When & where"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => onEdit(id)} aria-label={`Edit ${label.toLowerCase()}`}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border bg-card px-1.5 text-xs font-semibold hover:border-primary focus-visible:outline-offset-2">
            <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden /> {label}
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <Label htmlFor="update-ratings" className="font-semibold">Update Ratings</Label>
            <p id="match-rating-help" className="mt-1 text-sm text-muted-foreground">
              {hasGuests ? "Matches with guests are saved without changing PULSE ratings." :
                updatesRatings ? "PULSE ratings update after players verify the score." :
                  "This score will be saved without changing PULSE ratings."}
            </p>
          </div>
          <Switch
            id="update-ratings"
            aria-describedby="match-rating-help"
            checked={updatesRatings}
            disabled={hasGuests}
            onCheckedChange={(checked) => updateFormData("updateRatings", checked)}
          />
        </div>
      </div>
    </section>
  );
}
