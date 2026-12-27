import { Loader2, ArrowRight, ArrowLeft, Check } from "lucide-react";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";

interface WizardNavigationProps {
  onContinue: () => void;
  onBack: () => void;
  onSkip?: () => void;
  onReturnToReview?: () => void;
  isValid: boolean;
  isOptional: boolean;
  isLastStep: boolean;
  isLoading?: boolean;
  canGoBack: boolean;
  nextLabel?: string;
  incompleteLabel?: string;
  hint?: string;
  createError?: boolean;
}

export function WizardNavigation({ onContinue, onBack, onSkip, onReturnToReview, isValid, isOptional, isLastStep, isLoading, canGoBack, nextLabel, incompleteLabel, hint, createError }: WizardNavigationProps) {
  return <footer className="rr-navigation">
    <div className="rr-navigation-inner">
      <div className="rr-footer-caption">
        <span className="rr-eyebrow">{isLastStep ? "Final check" : "Up next"}</span>
        <p>{incompleteLabel ? `Finish ${incompleteLabel}` : isLastStep ? "Confirm your event details" : onReturnToReview ? "Review" : nextLabel}</p>
      </div>
      <div className="rr-footer-controls">
        {createError && (
          <p className="rr-validation-hint setup-error" role="alert">We couldn’t confirm the save. Check your round robins before trying again.</p>
        )}
        {hint && !isValid && <p id="rr-step-hint" role="status" className="rr-validation-hint">{hint}</p>}
        <div className="flex w-full items-center gap-2 sm:gap-3">
          {canGoBack && <Button variant="outline" onClick={onBack} disabled={isLoading} aria-label="Back" className="rr-back-button h-12 rounded-xl px-3 sm:px-5"><ArrowLeft /><span>Back</span></Button>}
          {isOptional && onSkip && <Button variant="ghost" onClick={onSkip} disabled={isLoading} className="rr-skip h-12 px-2 text-xs">Skip to review</Button>}
          <Button onClick={onReturnToReview ?? onContinue} disabled={!isValid || isLoading}
            aria-describedby={!isValid && hint ? "rr-step-hint" : undefined}
            className="rr-continue play-action group h-12 flex-1 gap-2 rounded-xl px-4 font-bold sm:min-w-52 sm:flex-none sm:px-6">
            {isLoading ? <><Loader2 className="h-4 w-4 motion-safe:animate-spin" />Creating event…</>
              : incompleteLabel ? <>Complete {incompleteLabel}<ArrowRight /></>
              : isLastStep ? <><Check />Create Round Robin</>
              : <>{onReturnToReview ? "Return to review" : "Continue"}<ArrowRight className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" /></>}
          </Button>
        </div>
      </div>
    </div>
  </footer>;
}
