import { Check } from "lucide-react";
import { scoreValidation, type ScoreDraft } from "@/lib/roundRobin/scoreSubmission";
import { RoundRobinButton as Button } from "./RoundRobinButton";

interface ScoreActionProps {
  draft?: ScoreDraft;
  disabled: boolean;
  saving: boolean;
  onSave: () => void;
}

/** The schedule and full-screen scorer share drafts, validation and retry state. */
export function ScoreAction({ draft, disabled, saving, onSave }: ScoreActionProps) {
  const { valid, message } = scoreValidation(draft?.team1_score, draft?.team2_score);
  const feedback = message ?? draft?.error;
  return (
    <div className="space-y-2">
      {feedback && <div role="status" className="rr-score-feedback">{feedback}</div>}
      <Button type="button" onClick={onSave} disabled={disabled || !valid} busy={saving}
        size="sm" className="w-full bg-primary text-primary-foreground hover:bg-primary/90">
        {saving ? "Saving…" : <><Check aria-hidden className="size-4" />Save score</>}
      </Button>
    </div>
  );
}
