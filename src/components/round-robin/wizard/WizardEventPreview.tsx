import { CalendarDays, Eye, MapPin, Trophy } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatTime12Hour } from "@/lib/utils";
import { CourtLineup } from "./CourtLineup";
import { hasNamedRoster, wizardEventDetails, wizardPlayerCount, type WizardFormData } from "./hooks/useWizardSteps";

type PreviewProps = { formData: WizardFormData };

export function WizardEventPreview(props: PreviewProps) {
  return <aside className="rr-preview" aria-label="Live event summary"><EventTicket {...props} /></aside>;
}

export function EventPreviewButton(props: PreviewProps) {
  return (
    <Sheet>
      <SheetTrigger aria-label="Preview" className="pulse-press flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-2.5 text-xs font-semibold text-white hover:bg-white/20 xl:hidden">
        <Eye className="h-4 w-4" /><span className="max-[359px]:hidden">Preview</span>
      </SheetTrigger>
      <SheetContent side="bottom" className="mx-auto max-h-[90dvh] max-w-md overflow-y-auto rounded-t-3xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <SheetTitle className="mb-4">Event preview</SheetTitle>
        <SheetDescription className="sr-only">Your round robin so far</SheetDescription>
        <EventTicket {...props} />
      </SheetContent>
    </Sheet>
  );
}

function EventTicket({ formData }: PreviewProps) {
  const count = wizardPlayerCount(formData);
  const { location } = wizardEventDetails(formData);
  const mixedLimit = hasNamedRoster(formData) && formData.format === "mixed"
    ? Math.floor(Math.min(...["male", "female"].map(gender =>
        formData.selectedPlayers.filter(player => player.gender?.trim().toLowerCase() === gender).length
      )) / 2)
    : undefined;
  const date = formData.eventMode === "immediate" ? "Today" : formData.eventDate
    ? new Date(formData.eventDate).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Date to come";
  const format = { open: "Open doubles", mixed: "Mixed doubles", male: "Men’s doubles", female: "Women’s doubles" }[formData.format];
  return (
    <div className="rr-event-ticket">
      <CourtLineup players={count} courts={formData.courtCount} matchesPerRound={mixedLimit} />
      <div className="p-5 xl:p-6">
        <p className="rr-eyebrow text-muted-foreground">Round robin</p>
        <h2 className="mt-3 [overflow-wrap:anywhere] text-xl font-semibold leading-tight">{formData.eventName.trim() || "Your event name"}</h2>
        <p className="mt-2 text-xs text-muted-foreground">{format} · {formData.eventMode === "immediate" ? "Play today" : "Future event"}</p>
        <div className="my-5 space-y-3 text-xs text-muted-foreground">
          <p className="flex items-start gap-2"><MapPin className="h-4 w-4 shrink-0 text-primary" /><span className="min-w-0 break-words">{location || "Choose a location"}</span></p>
          <p className="flex items-center gap-2"><CalendarDays className="h-4 w-4 shrink-0 text-primary" />{date}{formData.startTime ? ` · ${formatTime12Hour(formData.startTime)}` : " · Set a time"}</p>
        </div>
        <div className="rr-ticket-metrics">
          {[{ value: count, label: formData.eventMode === "open_registration" ? "Player cap" : "Players" }, { value: formData.courtCount, label: "Courts" }, { value: formData.gamesPerPlayer, label: "Game target" }].map(({ value, label }) => <div key={label}><strong key={value} className="play-pop tabular-nums">{value}</strong><span>{label}</span></div>)}
        </div>
        <p className="mt-5 flex items-center gap-2 text-xs"><Trophy className="h-4 w-4 text-primary" />{formData.ratingEligible && !formData.allowGuests ? "PULSE rated event" : "Unrated event"}</p>
      </div>
    </div>
  );
}
