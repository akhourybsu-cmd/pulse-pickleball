import type { ReactNode } from "react";
import { ChevronRight, Calendar, MapPin, Users, LayoutGrid, Target, TrendingUp, FileText, Zap, Lock, Globe, CheckCircle2, Share2, UserPlus, type LucideIcon } from "lucide-react";
import { useAdminGroups } from "@/hooks/useAdminGroups";
import { WizardFormData, wizardSchedule, wizardEventDetails, hasNamedRoster } from "../hooks/useWizardSteps";
import { StepHeader } from "../StepHeader";
import { cn, formatTime12Hour } from "@/lib/utils";
import { PRESSABLE_CARD } from "@/lib/motion";
import { ScheduleImpactPreview } from "@/components/round-robin/ScheduleImpactPreview";

interface ReviewStepProps {
  formData: WizardFormData;
  onEdit: (stepIndex: number) => void;
}

interface ReviewItem {
  icon: LucideIcon;
  label: string;
  value: ReactNode;
  /** Index into the wizard steps array to jump back to on edit. */
  stepIndex: number;
}

interface ReviewGroup {
  /** Stable id — used as React key. */
  id: string;
  title: string;
  items: ReviewItem[];
}

function CommunitySharing({ formData }: { formData: WizardFormData }) {
  const { adminGroups } = useAdminGroups();
  const community = adminGroups.find(group => group.id === formData.groupId)?.name ?? "Selected community";
  return <>{community} · {formData.groupVisibility === "shared_group" ? "Feed and calendar" : "Members only"}</>;
}

const dateTime = (date: string) => new Date(date).toLocaleString(undefined, {
  weekday: "short", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
});

export function ReviewStep({ formData, onEdit }: ReviewStepProps) {
  const { playerCount, creationPlan, projectedRounds } = wizardSchedule(formData);
  const { location } = wizardEventDetails(formData);

  const formatLabels = {
    open: "Open",
    mixed: "Mixed",
    male: "Men's",
    female: "Women's",
  } as const;

  const ratingTypeLabels = {
    league: "League",
    ladder: "Ladder",
    playoffs: "Playoffs",
    casual: "Casual",
  } as const;

  // Step indices match useWizardSteps.ts:
  //   0=mode, 1=format, 2=details, 3=players, 4=schedule, 5=datetime,
  //   6=ratings, 7=sharing, 8=review.
  const basics: ReviewItem[] = [
    {
      icon: FileText,
      label: "Event name",
      value: formData.eventName.trim() || "Not set",
      stepIndex: 2,
    },
    {
      icon: Zap,
      label: "Mode",
      value: formData.eventMode === "immediate" ? "Play today" : "Plan ahead",
      stepIndex: 0,
    },
    {
      icon: Calendar,
      label: "Date & time",
      value:
        formData.eventMode === "immediate"
          ? `Today · ${formData.startTime ? formatTime12Hour(formData.startTime) : "no time set"}`
          : formData.eventDate
            ? dateTime(formData.eventDate)
            : "Not set",
      stepIndex: 5,
    },
    {
      icon: MapPin,
      label: "Location",
      value: location || "Not specified",
      stepIndex: 2,
    },
  ];

  const schedule: ReviewItem[] = [
    {
      icon: Users,
      label: "Format",
      value: formatLabels[formData.format],
      stepIndex: 1,
    },
    {
      icon: Users,
      label: formData.eventMode === "open_registration" ? "Player cap" : "Players",
      value: `${playerCount}`,
      stepIndex: 3,
    },
    {
      icon: LayoutGrid,
      label: "Courts",
      value: `${formData.courtCount}`,
      stepIndex: 4,
    },
    {
      icon: Target,
      label: "Games each",
      value: `${formData.gamesPerPlayer} · ${projectedRounds} round${projectedRounds === 1 ? "" : "s"}`,
      stepIndex: 4,
    },
  ];

  const settings: ReviewItem[] = [
    {
      icon: TrendingUp,
      label: "Ratings",
      value: formData.ratingEligible && !formData.allowGuests
        ? `Counts · ${ratingTypeLabels[formData.ratingType]}`
        : "Not counted",
      stepIndex: 6,
    },
  ];

  settings.push({ icon: UserPlus, label: "Guests", value: formData.allowGuests ? "Welcome · unrated play" : "Off", stepIndex: 6 });
  settings.push({
    icon: Share2,
    label: "Sharing",
    value: formData.groupVisibility === "personal" ? "No community post" : <CommunitySharing formData={formData} />,
    stepIndex: 7,
  });
  if (formData.eventMode === "open_registration" && formData.registrationDeadline) {
    basics.push({ icon: Calendar, label: "Sign-up closes", value: dateTime(formData.registrationDeadline), stepIndex: 5 });
  }

  // "Who can join" is only meaningful for open_registration events.
  if (formData.eventMode === "open_registration") {
    settings.push({
      icon: formData.isInviteOnly ? Lock : Globe,
      label: "Registration",
      value: formData.isInviteOnly ? "Invite code required" : "No code required",
      stepIndex: 2,
    });
  }

  const groups: ReviewGroup[] = [
    { id: "basics", title: "Basics", items: basics },
    { id: "schedule", title: "Schedule", items: schedule },
    { id: "settings", title: "Ratings & access", items: settings },
  ];

  if (formData.notes) {
    groups.push({
      id: "notes",
      title: "Notes",
      items: [
        {
          icon: FileText,
          label: "What to know",
          value: formData.notes,
          stepIndex: 2,
        },
      ],
    });
  }

  return (
    <div className="flex flex-col h-full">
      <StepHeader
        icon={CheckCircle2}
        title="Review your round robin"
        description="Select any detail to change it before creating your event."
      />

      <div className="rr-review-grid flex-1">
        {groups.map((group) => (
          <div
            key={group.id}
            className={cn(
              "rounded-xl border border-border/60 bg-card overflow-hidden",
              "transition-colors hover:border-primary/30",
            )}
          >
            <h3 className="border-b border-border/40 bg-muted/40 px-3 py-2.5 text-xs font-semibold">
              {group.title}
            </h3>
            <div className="divide-y divide-border/30">
              {group.items.map((item, i) => {
                const Icon = item.icon;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onEdit(item.stepIndex)}
                    className={cn(
                      "grid min-h-11 w-full grid-cols-[1rem_minmax(0,5.5rem)_minmax(0,1fr)_1rem] items-center gap-2 px-3 py-2.5 text-left",
                      "transition-colors hover:bg-muted/40 active:bg-muted/60",
                      "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40",
                      PRESSABLE_CARD,
                    )}
                  >
                    <Icon className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                    <span className="text-xs text-muted-foreground">
                      {item.label}
                    </span>
                    <span className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">
                      {item.value}
                    </span>
                    <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <ScheduleImpactPreview
          playerCount={playerCount}
          courtCount={formData.courtCount}
          gamesPerPlayer={formData.gamesPerPlayer}
          equalGames={formData.equalGames}
          title="Your rotation"
          compact
          plan={creationPlan}
          mixedRosterEstimate={formData.format === "mixed" && !hasNamedRoster(formData)}
          showImpactSummary={false}
        />
      </div>
    </div>
  );
}
