import { Users, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { StepHeader } from "../StepHeader";
import { SelectionTick } from "../SelectionTick";
import { PRESSABLE_CARD } from "@/lib/motion";

interface FormatStepProps {
  value: "open" | "mixed" | "male" | "female";
  onChange: (value: "open" | "mixed" | "male" | "female") => void;
}

const formats = [
  {
    id: "open" as const,
    label: "Open",
    description: "No gender requirement",
    icon: Users,
  },
  {
    id: "mixed" as const,
    label: "Mixed",
    description: "1 male + 1 female per team",
    icon: Users,
  },
  {
    id: "male" as const,
    label: "Men's",
    description: "Male players only",
    icon: UserRound,
  },
  {
    id: "female" as const,
    label: "Women's",
    description: "Female players only",
    icon: UserRound,
  },
];

export function FormatStep({ value, onChange }: FormatStepProps) {
  return (
    <div className="flex flex-col h-full">
      <StepHeader
        icon={Users}
        title="Who's playing?"
        description="Pick the player mix for this event."
      />

      <div className="flex-1 grid grid-cols-2 gap-3 sm:gap-4">
        {formats.map((format) => {
          const Icon = format.icon;
          return (
            <button
              key={format.id}
              type="button"
              onClick={() => onChange(format.id)}
              aria-pressed={value === format.id}
              className={cn(
                "setup-option relative flex flex-col items-center justify-center gap-4 py-7 px-3 rounded-2xl border-2 text-center transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2",
                PRESSABLE_CARD,
                value === format.id
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50"
              )}
            >
              <SelectionTick active={value === format.id} />
              <div
                className={cn(
                  "rr-choice-icon p-3 rounded-xl motion-safe:transition-colors",
                  value === format.id ? "bg-primary text-primary-foreground" : "bg-muted"
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-base">{format.label}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{format.description}</p>
              </div>
            </button>
          );
        })}
      </div>

      {value !== "open" && (
        <p className="text-xs text-amber-600 dark:text-amber-400 mt-4">
          ⚠ Registered players need gender on their profile; you'll set it when adding guests.
        </p>
      )}
    </div>
  );
}
