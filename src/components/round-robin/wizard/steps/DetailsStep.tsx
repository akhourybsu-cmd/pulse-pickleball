import { FileText, Globe, Lock, Check, X, Asterisk } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Card } from "@/components/ui/card";
import { CityAutocomplete, VerifiedCity } from "@/components/match-wizard/CityAutocomplete";
import { generateDefaultEventName } from "../hooks/useWizardSteps";
import { cn } from "@/lib/utils";
import { PRESSABLE_CARD } from "@/lib/motion";
import { StepHeader } from "../StepHeader";

interface DetailsStepProps {
  eventName: string;
  onEventNameChange: (v: string) => void;
  /** Free-text location name (e.g., "Memorial Park Court 2"). */
  locationLabel: string;
  onLocationLabelChange: (v: string) => void;
  /** Verified town/city from Google autocomplete (e.g., "Brooklyn, NY"). */
  cityLabel: string;
  cityPlaceId: string;
  onCityChange: (label: string, placeId: string) => void;
  onResolvingChange: (pending: boolean) => void;
  notes: string;
  onNotesChange: (v: string) => void;
  eventMode: "immediate" | "open_registration";
  isInviteOnly: boolean;
  onIsInviteOnlyChange: (v: boolean) => void;
}

/**
 * Consolidated "Event Details" step. The legacy court dropdown was removed
 * because round robins now live anywhere, not just registered community
 * courts. Hosts type a free-form Location Name and pick a verified
 * Town/City from Google autocomplete — both render on the match card.
 */
export function DetailsStep({
  eventName,
  onEventNameChange,
  locationLabel,
  onLocationLabelChange,
  cityLabel,
  cityPlaceId,
  onCityChange,
  onResolvingChange,
  notes,
  onNotesChange,
  eventMode,
  isInviteOnly,
  onIsInviteOnlyChange,
}: DetailsStepProps) {
  const defaultName = generateDefaultEventName();

  const handleVerifiedCity = (city: VerifiedCity) => {
    const label = [city.city || city.name, city.state].filter(Boolean).join(", ");
    onCityChange(label, city.placeId);
  };

  const clearCity = () => onCityChange("", "");

  return (
    <div className="flex flex-col h-full">
      <StepHeader
        icon={FileText}
        title="Event details"
        description="Players will see these details on their invite."
      />

      <div className="rr-field-grid flex-1">
        {/* Event name */}
        <div className="space-y-2">
          <label htmlFor="rr-event-name" className="text-sm font-medium flex items-center gap-1">
            Event name <Asterisk className="h-3 w-3 text-destructive" />
          </label>
          <Input
            id="rr-event-name"
            autoComplete="off"
            required
            value={eventName}
            onChange={(e) => onEventNameChange(e.target.value)}
            placeholder={defaultName}
            className="text-base h-12"
            maxLength={100}
          />
        </div>

        {/* Location Name (free text) */}
        <div className="space-y-2">
          <label htmlFor="rr-location" className="text-sm font-medium flex items-center gap-1">
            Location name <Asterisk className="h-3 w-3 text-destructive" />
          </label>
          <Input
            id="rr-location"
            required
            value={locationLabel}
            onChange={(e) => onLocationLabelChange(e.target.value)}
            placeholder="Memorial Park, Court 2"
            className="flex-1 h-12"
            maxLength={80}
          />
        </div>

        {/* Who can join? — open-registration only */}
        {eventMode === "open_registration" && (
          <div className="rr-field-wide space-y-2" role="group" aria-label="Who can join?">
            <p className="text-sm font-medium">Who can join?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onIsInviteOnlyChange(false)}
                aria-pressed={!isInviteOnly}
                className={cn(
                  "setup-option flex items-start gap-3 p-3 rounded-2xl border-2 text-left transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2",
                  PRESSABLE_CARD,
                  !isInviteOnly
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-border/80 hover:bg-muted/30",
                )}
              >
                <div
                  className={cn(
                    "rr-choice-icon h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0",
                    !isInviteOnly ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  <Globe className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm">Open to everyone</div>
                  <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    Players can register without an invite code.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onIsInviteOnlyChange(true)}
                aria-pressed={isInviteOnly}
                className={cn(
                  "setup-option flex items-start gap-3 p-3 rounded-2xl border-2 text-left transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-2",
                  PRESSABLE_CARD,
                  isInviteOnly
                    ? "border-primary bg-primary/5"
                    : "border-border hover:border-border/80 hover:bg-muted/30",
                )}
              >
                <div
                  className={cn(
                    "rr-choice-icon h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0",
                    isInviteOnly ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground",
                  )}
                >
                  <Lock className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm">Invite only</div>
                  <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    Hidden from discovery. Players join with an invite code.
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {/* Verified Town / City */}
        <div className="space-y-2">
          <p className="text-sm font-medium">Town or city <span className="text-xs font-normal text-muted-foreground">Optional</span></p>
          {cityLabel ? (
            <Card className="pulse-panel-in p-3 ring-2 ring-primary bg-primary/5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Check className="h-4 w-4 text-primary flex-shrink-0" />
                  <div className="min-w-0">
                    <div className="font-medium truncate">{cityLabel}</div>
                    <div className="text-xs text-muted-foreground">Verified location</div>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={clearCity}
                  className="h-11 w-11 flex-shrink-0"
                  aria-label="Clear city"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            </Card>
          ) : (
            <CityAutocomplete onSelect={handleVerifiedCity} onResolvingChange={onResolvingChange} />
          )}
        </div>

        {/* Notes */}
        <div className="space-y-2">
          <label htmlFor="rr-notes" className="text-sm font-medium">Notes for players <span className="text-xs text-muted-foreground font-normal">Optional</span></label>
          <Textarea
            id="rr-notes"
            value={notes}
            onChange={(e) => onNotesChange(e.target.value)}
            placeholder="Parking, what to bring or who can play"
            className="flex-1 min-h-[80px] resize-y"
            maxLength={500}
          />
          <p className="text-xs text-muted-foreground text-right">
            {notes.length}/500
          </p>
        </div>
      </div>
    </div>
  );
}
