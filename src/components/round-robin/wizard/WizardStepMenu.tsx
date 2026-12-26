import { CourtArtwork } from "@/components/layout/CourtArtwork";
import { useState } from "react";
import { Check, ChevronRight, ListOrdered } from "lucide-react";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { WizardStep } from "./hooks/useWizardSteps";

const descriptions: Record<string, string> = {
  mode: "Today or a future date", format: "Choose your player mix", details: "Name, location & notes",
  players: "Build your guest list", schedule: "Courts & game rotations", datetime: "Set the starting time",
  ratings: "Competition & guests", sharing: "Bring your community", review: "The finishing touches",
};

interface Props {
  steps: WizardStep[];
  current: number;
  furthest: number;
  isStepValid: (id: string) => boolean;
  onSelect: (index: number) => void;
  disabled: boolean;
  mobile?: boolean;
}

export function WizardStepMenu({ steps, current, furthest, isStepValid, onSelect, disabled, mobile = false }: Props) {
  const [open, setOpen] = useState(false);
  const menu = (
    <nav aria-label={mobile ? "All creation steps" : "Creation steps"}>
      <ol className="space-y-1">
        {steps.map((step, index) => {
          const active = current === index;
          const complete = index < furthest && isStepValid(step.id);
          return <li key={step.id}>
            <button type="button" disabled={disabled || index > furthest}
              aria-current={active ? "step" : undefined}
              aria-label={`${index + 1}. ${step.label}${complete ? ", complete" : ""}${index > furthest ? ", complete earlier steps first" : ""}`}
              onClick={() => { onSelect(index); setOpen(false); }}
              className={cn("rr-step-link pulse-press", active && "is-current")}>
              <span className={cn("rr-step-number", complete && !active && "is-complete")}>
                {complete && !active ? <Check className="h-4 w-4" /> : String(index + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block text-sm font-semibold">{step.label}</span>
                <span className="mt-0.5 block text-[11px] text-muted-foreground">{descriptions[step.id]}</span>
              </span>
              {active && <ChevronRight className="h-4 w-4 shrink-0 text-primary" />}
            </button>
          </li>;
        })}
      </ol>
    </nav>
  );
  if (!mobile) return <aside className="rr-step-sidebar">{menu}</aside>;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" disabled={disabled} aria-label="All steps"
          className="rr-all-steps h-11 min-w-11 shrink-0 gap-1.5 rounded-xl border border-white/25 bg-black/20 px-2.5 max-[359px]:px-0 text-xs text-white hover:bg-black/40 hover:text-white md:hidden">
          <ListOrdered /><span className="max-[359px]:hidden">All steps</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="menu-panel rr-steps-sheet flex max-h-[90dvh] flex-col gap-0 overflow-hidden rounded-t-3xl p-0">
        <div className="menu-band">
          <CourtArtwork />
          <SheetTitle>Round robin setup</SheetTitle>
          <SheetDescription className="sr-only">Choose a step to go back and make changes.</SheetDescription>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain p-3 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{menu}</div>
      </SheetContent>
    </Sheet>
  );
}
