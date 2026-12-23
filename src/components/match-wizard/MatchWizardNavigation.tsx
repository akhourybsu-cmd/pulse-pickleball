import { Button } from "@/components/ui/button";
import { ArrowRight, Check, Loader2 } from "lucide-react";

export function MatchWizardNavigation({ onContinue, isValid, isLoading, isLastStep, continueLabel }: {
  onContinue: () => void;
  isValid: boolean;
  isLoading: boolean;
  isLastStep: boolean;
  continueLabel: string;
}) {
  const Icon = isLoading ? Loader2 : isLastStep ? Check : ArrowRight;
  return (
    <footer className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] backdrop-blur">
      <div className="mx-auto max-w-xl sm:px-2">
        <Button
          type="button"
          onClick={onContinue}
          disabled={!isValid || isLoading}
          className="play-action h-12 w-full gap-2 rounded-xl text-base"
        >
          {isLoading ? "Saving match…" : isLastStep ? "Submit Match" : continueLabel}
          <Icon aria-hidden="true" className={isLoading ? "motion-safe:animate-spin" : ""} />
        </Button>
      </div>
    </footer>
  );
}
