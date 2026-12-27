import { useId, useState } from "react";
import { Check, ChevronDown, Zap } from "lucide-react";
import { scoreValidation, type ScoreDraft } from "@/lib/roundRobin/scoreSubmission";
import { RoundRobinButton as Button } from "./RoundRobinButton";

interface ScoreActionProps {
  draft?: ScoreDraft;
  disabled: boolean;
  saving: boolean;
  onChange: (team: "team1" | "team2", value: string) => void;
  onSave: () => void;
}

const targets = [11, 15, 21];

/** The schedule and full-screen scorer share drafts, validation and retry state. */
export function ScoreAction({ draft, disabled, saving, onChange, onSave }: ScoreActionProps) {
  const pad = useId();
  const [open, setOpen] = useState(false);
  const first = draft?.team1_score;
  const second = draft?.team2_score;
  const { valid, message } = scoreValidation(first, second);
  const feedback = message ?? draft?.error;
  const high = Math.max(first ?? -1, second ?? -1);
  const winner = targets.includes(high) && first !== second ? first === high ? 1 : 2 : null;
  const lower = winner === 1 ? second : first;
  const locked = disabled || saving;

  function pickWinner(team: number, score: number) {
    // Replacing the winner starts a new draft. Never reuse an opponent's
    // previous total on the wrong side of a court.
    onChange(team === 1 ? "team2" : "team1", "");
    onChange(team === 1 ? "team1" : "team2", String(score));
  }

  return (
    <div className="rr-score-action space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" size="sm" className="gap-1 px-1 text-xs" disabled={locked}
          aria-expanded={open} aria-controls={pad} onClick={() => setOpen(!open)}>
          <Zap size={14} aria-hidden />Quick score<ChevronDown size={14} className={open ? "rr-score-chevron rotate-180" : "rr-score-chevron"} aria-hidden />
        </Button>
        <Button type="button" onClick={onSave} disabled={locked || !valid} busy={saving}
          size="sm" className="bg-primary px-1 text-xs text-primary-foreground hover:bg-primary/90">
          {saving ? "Saving…" : <><Check aria-hidden className="size-4" />Save score</>}
        </Button>
      </div>
      <div id={pad} hidden={!open}>
        {open && <fieldset disabled={locked} className="rr-quick-score">
          <legend>Pick the winning score</legend>
          {[1, 2].map(team => (
            <div className="grid grid-cols-[auto_repeat(3,minmax(0,1fr))] items-center gap-1.5" key={team}>
              <span className="pr-1 text-xs font-bold">Team {team}</span>
              {targets.map(target => (
                <button type="button" key={target} aria-label={`Team ${team} wins with ${target}`}
                  aria-pressed={team === winner && high === target} onClick={() => pickWinner(team, target)}>{target}</button>
              ))}
            </div>
          ))}
          {winner && <div>
            <span className="mb-2 block text-xs font-medium">Team {3 - winner} score · win by two</span>
            <div className="rr-score-options">
              {Array.from({ length: high - 1 }, (_, value) => (
                <button type="button" key={value} aria-label={`Team ${3 - winner} scored ${value}`} aria-pressed={lower === value}
                  onClick={() => onChange(winner === 1 ? "team2" : "team1", String(value))}>{value}</button>
              ))}
            </div>
          </div>}
          <span role="status" className="block text-xs font-medium text-muted-foreground">
            {valid ? `Team ${first! > second! ? 1 : 2} wins · ${first}–${second}. Tap Save score to confirm.` : "For other results, tap the score fields above."}
          </span>
        </fieldset>}
      </div>
      {feedback && <div role="status" className="rr-score-feedback">{feedback}</div>}
    </div>
  );
}
