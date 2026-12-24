import { useBackAction } from "@/hooks/useBackAction";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useSetupDraft } from "@/hooks/useSetupDraft";
import { RestoredSetup } from "@/components/layout/RestoredSetup";
import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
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
import { useAuthState } from "@/hooks/useAuthState";
import { DoublesCourt } from "@/components/DoublesCourt";
import { haptic } from "@/lib/haptics";
import { PlayerSelectionStep } from "./steps/PlayerSelectionStep";
import { ReviewStep } from "./steps/ReviewStep";
import { ScoreEntryStep } from "./steps/ScoreEntryStep";
import { MATCH_STEPS, getInitialFormData, isMatchStepValid, recentMatchGuestsQueryKey, type MatchFieldUpdater } from "./hooks/useMatchWizardSteps";
import { recordCasualMatch } from "./recordCasualMatch";
import "./match-entry.css";

export function MatchWizardContainer() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuthState();
  const back = useReturnNavigation("/player/matches", "Matches");
  const draft = useSetupDraft('match', {
    formData: getInitialFormData(user?.id), stepIndex: 0, editingReview: false,
  }, ({ stepIndex, formData }) => Number.isInteger(stepIndex) && !!MATCH_STEPS[stepIndex]
    && [formData?.team1, formData?.team2].every(team => Array.isArray(team)
      && team.length === 2 && team.every(slot => slot && typeof slot.isGuest === 'boolean')));
  const { formData, stepIndex, editingReview } = draft.data;
  const setFormData = draft.setter('formData');
  const setStepIndex = draft.setter('stepIndex');
  const setEditingReview = draft.setter('editingReview');
  const filled = [...formData.team1, ...formData.team2].map((slot) => !!slot.playerId || slot.isGuest);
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

  const previousStep = () => {
    if (submitting.current) return;
    if (editingReview) {
      setEditingReview(false);
      moveTo(MATCH_STEPS.length - 1);
    } else if (stepIndex > 0) moveTo(stepIndex - 1);
    else back.goBack();
  };
  useBackAction(stepIndex > 0 || editingReview || isSubmitting ? previousStep : undefined);

  async function continueToNextStep() {
    if (!isValid || submitting.current) return;
    if (!isLastStep) {
      moveTo(editingReview ? MATCH_STEPS.length - 1 : stepIndex + 1);
      setEditingReview(false);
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
      haptic("success");
      toast.success("Match saved", {
        icon: <CircleCheck aria-hidden="true" className="match-entry-saved-icon h-5 w-5 text-emerald-600 dark:text-emerald-400" />,
        description: match.isParticipant ? undefined : "It will appear in the selected players’ match histories.",
      });
      draft.clear();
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
      case "players":
        return <PlayerSelectionStep {...props} />;
      case "score":
        return <ScoreEntryStep {...props} />;
      case "date-location":
        return <DateLocationStep {...props} />;
      default:
        return <ReviewStep {...props} onEdit={(id) => {
          setEditingReview(true);
          moveTo(MATCH_STEPS.findIndex((item) => item.id === id));
        }} />;
    }
  })();

  return (
    <MotionConfig reducedMotion="user">
      <div className="play-controls min-h-svh bg-background">
        <header className="sticky top-0 z-40 bg-[var(--pulse-ink)] pt-[env(safe-area-inset-top)] text-secondary-foreground">
          <div className="mx-auto flex h-14 max-w-xl items-center justify-between px-4">
            <Button
              variant="ghost"
              size="icon"
              disabled={isSubmitting}
              onClick={previousStep}
              className="h-10 w-10 text-secondary-foreground hover:bg-white/10 hover:text-secondary-foreground"
              aria-label={editingReview ? "Return to review" : stepIndex > 0 ? "Previous step" : `Back to ${back.label}`}
            >
              <ArrowLeft aria-hidden="true" className="h-5 w-5" />
            </Button>
            {isSubmitting ? <Logo className="h-11 w-auto" /> : (
              <Link to="/player/dashboard" aria-label="PULSE home" state={{ startAtTop: true }} className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <Logo className="h-11 w-auto" />
              </Link>
            )}
            {stepIndex > 0 || editingReview ? (
              <Button variant="ghost" disabled={isSubmitting} onClick={back.goBack} className="h-11 px-2 text-sm">Exit</Button>
            ) : <div className="w-10" aria-hidden="true" />}
          </div>
        </header>

        <div className="pulse-setup-body mx-auto max-w-xl px-4 pb-32 sm:px-6">
          <div className="pulse-band py-4 text-white">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-[22px] font-bold tracking-tight sm:text-2xl">Record Match</h1>
                <p className="text-xs text-white/80" aria-live="polite">
                  Doubles · {filled.filter(Boolean).length} of 4 players
                </p>
              </div>
              <DoublesCourt slots={filled} className="w-[30%] max-w-28" />
            </div>
            <MatchWizardProgress
              steps={MATCH_STEPS}
              currentStepIndex={stepIndex}
              onBack={stepIndex > 0 || editingReview ? previousStep : undefined}
              disabled={isSubmitting}
            />
          </div>

          {draft.restored && !isSubmitting && <RestoredSetup onReset={draft.clear} />}
          <MatchWizardCard key={step.id} direction={direction} focusOnMount={hasMoved}>
            {content}
          </MatchWizardCard>
        </div>

        <MatchWizardNavigation
          onContinue={continueToNextStep}
          isValid={isValid}
          isLoading={isSubmitting}
          isLastStep={isLastStep}
          continueLabel={editingReview ? "Return to review" : `Continue to ${MATCH_STEPS[stepIndex + 1]?.label}`}
        />
      </div>
    </MotionConfig>
  );
}
