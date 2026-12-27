import { Calendar, MapPin, Pencil, Trophy, UsersRound } from "lucide-react";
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
      <div className="match-board match-summary overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 px-4 py-3 text-sm sm:px-5">
          <span className="font-semibold">{formData.matchFormat === "singles" ? "Singles" : "Doubles"}</span>
          <span className="inline-flex items-center gap-1.5 text-secondary-foreground/85">
            <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
            {formatDateEST(formData.matchDate, "EEE, MMM d, yyyy")}
          </span>
        </div>
        <div className="grid grid-cols-2 divide-x divide-white/15">
          {([1, 2] as const).map((team) => {
            const won = formData.winner === team;
            return (
              <div key={team} data-winner={won} className="min-w-0 p-4 sm:px-5">
                <div className="flex min-h-5 items-center gap-1.5 text-xs font-semibold">
                  <span aria-hidden className={cn("size-2 rounded-full", team === 1 ? "bg-amber-300" : "bg-teal-200")} />
                  Team {team}
                  {won && <><Trophy aria-hidden className="ml-auto size-4 shrink-0 text-amber-300" /><span className="sr-only">Winner</span></>}
                </div>
                <MatchScore
                  value={won ? formData.winnerScore : formData.loserScore}
                  className={cn("my-1.5 text-4xl sm:text-5xl", won && "text-amber-300")}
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
          <span className="min-w-0 [overflow-wrap:anywhere]">{formData.customLocation?.name || "No location added"}</span>
        </div>
      </div>
      <div className="match-review-actions" role="group" aria-label="Edit match details">
        {([
          ["players", "Players"],
          ["score", "Score"],
          ["date-location", "When & where"],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => onEdit(id)} aria-label={`Edit ${label.toLowerCase()}`}>
            <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden /> {id === "date-location" ? "Details" : label}
          </button>
        ))}
      </div>
      {hasGuests ? (
        <p className="flex items-start gap-2 px-1 py-1 text-sm leading-relaxed text-muted-foreground">
          <UsersRound className="mt-0.5 size-4 shrink-0" aria-hidden />
          Guest match · Ratings unchanged
        </p>
      ) : (
        <Label htmlFor="update-ratings" className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl bg-card p-4">
          <span>
            <span className="font-semibold">Update ratings</span>
            <span id="match-rating-help" className="mt-1 block text-sm font-normal text-muted-foreground">
              {updatesRatings ? "PULSE ratings update after players verify the score." :
                "This score will be saved without changing PULSE ratings."}
            </span>
          </span>
          <Switch
            id="update-ratings"
            aria-describedby="match-rating-help"
            aria-label="Update ratings"
            checked={updatesRatings}
            onCheckedChange={checked => updateFormData("updateRatings", checked)}
          />
        </Label>
      )}
    </section>
  );
}
