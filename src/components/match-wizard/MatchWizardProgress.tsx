import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import type { WizardStep } from "./hooks/useMatchWizardSteps";

export function MatchWizardProgress({ steps, currentStepIndex, editing, onSelect, disabled }: {
  steps: WizardStep[];
  currentStepIndex: number;
  editing: boolean;
  onSelect: (index: number) => void;
  disabled: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <ol aria-label="Match progress" className="match-progress">
      {steps.map((step, index) => {
        const active = index === currentStepIndex;
        const complete = index < currentStepIndex && !editing;
        const content = (
          <>
            <span className="match-progress-label">
              {complete && <Check aria-hidden className="size-3 shrink-0" strokeWidth={3} />}
              {step.id === "date-location" ? "Details" : step.label}
            </span>
            <span className="match-progress-track" aria-hidden>
              {active && (
                <motion.span
                  layoutId={reduced ? undefined : "match-entry-progress"}
                  transition={{ type: "spring", stiffness: 420, damping: 35 }}
                />
              )}
            </span>
          </>
        );
        return (
          <li key={step.id} aria-current={active ? "step" : undefined}>
            {complete ? (
              <button type="button" disabled={disabled} onClick={() => onSelect(index)}
                aria-label={`Go to ${step.label}`}>{content}</button>
            ) : (
              <span>{content}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
