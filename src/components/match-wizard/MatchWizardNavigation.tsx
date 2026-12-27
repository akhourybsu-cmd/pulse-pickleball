import { Button } from "@/components/ui/button";
import { ArrowRight, Check, Loader2 } from "lucide-react";

export function MatchWizardNavigation({ onContinue, isValid, isLoading, isLastStep, continueLabel, hint }: {
  onContinue: () => void;
  isValid: boolean;
  isLoading: boolean;
  isLastStep: boolean;
  continueLabel: string;
  hint?: string;
}) {
  const Icon = isLoading ? Loader2 : isLastStep ? Check : ArrowRight;
  return (
    <footer className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] backdrop-blur">
      <div className="mx-auto max-w-xl sm:px-2">
        {hint && <p id="match-next-hint" role="status" className="mb-2 text-center text-sm text-muted-foreground">{hint}</p>}
        <Button
          type="button"
          aria-describedby={hint ? "match-next-hint" : undefined}
          onClick={onContinue}
          disabled={!isValid || isLoading}
          className="play-action h-auto min-h-12 w-full whitespace-normal rounded-xl px-2 text-base leading-tight"
        >
          {isLoading ? "Saving match…" : isLastStep ? "Submit Match" : continueLabel}
          <Icon aria-hidden="true" className={isLoading ? "motion-safe:animate-spin" : ""} />
        </Button>
      </div>
    </footer>
  );
}
