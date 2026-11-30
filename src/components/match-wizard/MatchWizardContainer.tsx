import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, MotionConfig } from "framer-motion";
import { ArrowLeft, CircleCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/Logo";
import { getErrorMessage } from "@/lib/getErrorMessage";
import { matchHistoryPath } from "@/lib/navigation/matchLink";
import { matchHistoryQueryKey } from "@/hooks/useMatchHistory";
import { MatchWizardProgress } from "./MatchWizardProgress";
import { MatchWizardCard } from "./MatchWizardCard";
import { MatchWizardNavigation } from "./MatchWizardNavigation";
import { DateLocationStep } from "./steps/DateLocationStep";
import { MatchTypeStep } from "./steps/MatchTypeStep";
import { PlayerSelectionStep } from "./steps/PlayerSelectionStep";
import { ReviewStep } from "./steps/ReviewStep";
import { ScoreEntryStep } from "./steps/ScoreEntryStep";
import { MATCH_STEPS, getInitialFormData, isMatchStepValid, recentMatchGuestsQueryKey, type MatchFieldUpdater } from "./hooks/useMatchWizardSteps";
import { recordCasualMatch } from "./recordCasualMatch";
import "./match-entry.css";

export function MatchWizardContainer() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState(getInitialFormData);
  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hasMoved, setHasMoved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitting = useRef(false);
  const step = MATCH_STEPS[stepIndex];
  const isLastStep = stepIndex === MATCH_STEPS.length - 1;
  const isValid = isMatchStepValid(step.id, formData);

  const updateFormData: MatchFieldUpdater = (field, value) => {
    setFormData((previous) => ({ ...previous, [field]: value }));
  };

  function moveTo(index: number) {
    if (submitting.current || index < 0 || index >= MATCH_STEPS.length) return;
    setDirection(index > stepIndex ? 1 : -1);
    setHasMoved(true);
    setStepIndex(index);
  }

  async function continueToNextStep() {
    if (!isValid || submitting.current) return;
    if (!isLastStep) {
      moveTo(stepIndex + 1);
      return;
    }

    submitting.current = true;
    setIsSubmitting(true);
    try {
      const match = await recordCasualMatch(formData);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: matchHistoryQueryKey(match.userId, match.userId),
          exact: true,
          refetchType: "none",
        }),
        queryClient.invalidateQueries({
          queryKey: recentMatchGuestsQueryKey(match.userId),
          exact: true,
          refetchType: "none",
        }),
      ]);
      toast.success("Match saved", {
        icon: <CircleCheck aria-hidden="true" className="match-entry-saved-icon h-5 w-5 text-emerald-600 dark:text-emerald-400" />,
        description: match.isParticipant ? undefined : "It will appear in the selected players’ match histories.",
      });
      navigate(match.isParticipant ? matchHistoryPath(match.id) : "/player/matches", { replace: true });
    } catch (error) {
      toast.error(getErrorMessage(error, "Couldn’t save the match. Please try again."), {
        description: "Your entries are still here.",
      });
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  }

  const props = { formData, updateFormData };
  const content = (() => {
    switch (step.id) {
      case "match-type":
        return <MatchTypeStep onSelectDoubles={() => moveTo(1)} />;
      case "players":
        return <PlayerSelectionStep {...props} />;
      case "score":
        return <ScoreEntryStep {...props} />;
      case "date-location":
        return <DateLocationStep {...props} />;
      default:
        return <ReviewStep {...props} />;
    }
  })();

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-svh bg-background">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-secondary pt-[env(safe-area-inset-top)] text-secondary-foreground">
          <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
            <Button
              variant="ghost"
              size="icon"
              disabled={isSubmitting}
              onClick={() => navigate("/player/dashboard")}
              className="h-10 w-10 text-secondary-foreground hover:bg-white/10 hover:text-secondary-foreground"
              aria-label="Cancel and return home"
            >
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </Button>
            {isSubmitting ? <Logo className="h-11 w-auto" /> : (
              <Link to="/player/dashboard" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Logo className="h-11 w-auto" />
              </Link>
            )}
            <div className="w-10" aria-hidden="true" />
          </div>
        </header>

        <div className={"mx-auto max-w-xl px-4 py-4 sm:px-6 sm:py-6 " + (step.id !== "match-type" ? "pb-32 sm:pb-32" : "")}>
          <div className="relative isolate overflow-hidden rounded-3xl border border-white/10 bg-secondary px-4 py-4 text-secondary-foreground shadow-sm sm:px-5">
            <div className="match-entry-court" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight">Record Match</h1>
            <MatchWizardProgress
              steps={MATCH_STEPS}
              currentStepIndex={stepIndex}
              onBack={stepIndex > 0 ? () => moveTo(stepIndex - 1) : undefined}
              disabled={isSubmitting}
            />
          </div>

          <AnimatePresence mode="wait" initial={false} custom={direction}>
            <MatchWizardCard key={step.id} direction={direction} focusOnMount={hasMoved}>
              {content}
            </MatchWizardCard>
          </AnimatePresence>
        </div>

        {step.id !== "match-type" && (
          <MatchWizardNavigation
            onContinue={continueToNextStep}
            isValid={isValid}
            isLoading={isSubmitting}
            isLastStep={isLastStep}
          />
        )}
      </div>
    </MotionConfig>
  );
}
