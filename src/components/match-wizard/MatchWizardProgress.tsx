import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";
import type { WizardStep } from "./hooks/useMatchWizardSteps";

export function MatchWizardProgress({ steps, currentStepIndex, onBack, disabled }: {
  steps: WizardStep[];
  currentStepIndex: number;
  onBack?: () => void;
  disabled: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <div className="mt-1">
      <div className="flex min-h-9 items-center justify-between gap-3">
        <p className="text-xs text-white/80 sm:text-sm">
          <span className="font-semibold text-secondary-foreground">{steps[currentStepIndex].label}</span>
          <span aria-hidden="true"> · </span>
          <span>Step {currentStepIndex + 1} of {steps.length}</span>
        </p>
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            disabled={disabled}
            aria-label={`Back to ${steps[currentStepIndex - 1].label}`}
            className="inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-lg px-2 text-sm font-medium hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50"
          >
            <ChevronLeft aria-hidden="true" className="h-4 w-4" />
            Back
          </button>
        )}
      </div>
      <ol aria-label="Match progress" className="mt-1 grid auto-cols-fr grid-flow-col gap-1.5">
        {steps.map((step, index) => (
          <li
            key={step.id}
            aria-current={index === currentStepIndex ? "step" : undefined}
            aria-label={step.label}
            className={cn("relative h-1.5 rounded-full bg-white/15", index < currentStepIndex && "bg-primary/65")}
          >
            {index === currentStepIndex && (
              <motion.span
                aria-hidden="true"
                layoutId={reduced ? undefined : "match-entry-progress"}
                transition={{ type: "spring", stiffness: 420, damping: 35 }}
                className="absolute inset-0 rounded-full bg-primary shadow-[0_0_10px_hsl(var(--primary)/0.6)]"
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
