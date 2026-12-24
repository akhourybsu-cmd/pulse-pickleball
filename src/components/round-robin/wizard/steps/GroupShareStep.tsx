import { Users, Lock, Megaphone, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAdminGroups } from "@/hooks/useAdminGroups";
import { StepHeader } from "../StepHeader";
import { SelectionTick } from "../SelectionTick";
import { PRESSABLE_CARD } from "@/lib/motion";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type GroupVisibility = "personal" | "private_group" | "shared_group";

interface GroupShareStepProps {
  visibility: GroupVisibility;
  groupId: string | null;
  onChange: (visibility: GroupVisibility, groupId: string | null) => void;
}

export function GroupShareStep({ visibility, groupId, onChange }: GroupShareStepProps) {
  const { adminGroups, loading } = useAdminGroups();
  const hasGroups = adminGroups.length > 0;

  const options: {
    id: GroupVisibility;
    icon: typeof Users;
    title: string;
    desc: string;
    requiresGroup: boolean;
  }[] = [
    {
      id: "personal",
      icon: Users,
      title: "No community post",
      desc: "Keep this event off community feeds and calendars.",
      requiresGroup: false,
    },
    {
      id: "private_group",
      icon: Lock,
      title: "Community members only",
      desc: "Only members of the selected community can see and join.",
      requiresGroup: true,
    },
    {
      id: "shared_group",
      icon: Megaphone,
      title: "Share with a community",
      desc: "Post to its feed and add the event to its calendar.",
      requiresGroup: true,
    },
  ];

  return (
    <div className="flex flex-col h-full">
      <StepHeader
        icon={Share2}
        title="Community sharing"
        description="Choose where your round robin appears."
      />

      <div className="flex-1 flex flex-col gap-3">
        {options.map((opt) => {
          const Icon = opt.icon;
          const selected = visibility === opt.id;
          if (opt.requiresGroup && !hasGroups && !selected) return null;
          const disabled = opt.requiresGroup && !hasGroups;

          return (
            <div key={opt.id}>
              <button
                type="button"
                disabled={disabled}
                aria-pressed={selected}
                onClick={() => {
                  if (opt.id === "personal") {
                    onChange("personal", null);
                  } else {
                    // Default to first admin group if none picked yet
                    const nextGroupId = groupId || adminGroups[0]?.id || null;
                    onChange(opt.id, nextGroupId);
                  }
                }}
                className={cn(
                  "setup-option relative w-full flex items-start gap-3 p-4 pr-9 rounded-2xl border-2 text-left transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2",
                  !disabled && PRESSABLE_CARD,
                  selected
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-primary/50",
                  disabled && "opacity-50 cursor-not-allowed"
                )}
              >
                <SelectionTick active={selected} />
                <div
                  className={cn(
                    "rr-choice-icon p-2.5 rounded-lg shrink-0",
                    selected ? "bg-primary text-primary-foreground" : "bg-muted"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{opt.title}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{opt.desc}</p>
                </div>
              </button>

              {/* Group picker shown directly under selected option */}
              {selected && opt.requiresGroup && hasGroups && (
                <div className="pulse-panel-in mt-3 rounded-xl border border-primary/20 bg-primary/5 p-3">
                  <Select
                    value={groupId || ""}
                    onValueChange={(v) => onChange(opt.id, v)}
                  >
                    <SelectTrigger aria-label="Choose a community" className="h-12">
                      <SelectValue placeholder="Choose a community" />
                    </SelectTrigger>
                    <SelectContent>
                      {adminGroups.map((g) => (
                        <SelectItem key={g.id} value={g.id}>
                          {g.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
          );
        })}

        {!hasGroups && (
          <p role="status" className="px-1 text-sm leading-relaxed text-muted-foreground">
            {loading ? "Checking your communities…" : "You can share events with a community you own or moderate."}
          </p>
        )}
      </div>
    </div>
  );
}
