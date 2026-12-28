import { copyText } from "@/lib/share";
import { format, parseISO } from "date-fns";

/**
 * Format a Postgres `time` value (e.g. "09:00:00" or "13:30:00") into a
 * human-readable "9:00 AM" / "1:30 PM". Falls back to the raw string if
 * the input doesn't match the HH:mm[:ss] shape.
 */
function formatStartTime(raw: string): string {
  const m = raw.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return raw;
  const h24 = parseInt(m[1], 10);
  const min = m[2];
  const period = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return min === "00" ? `${h12} ${period}` : `${h12}:${min} ${period}`;
}
import { Calendar, Users, Trophy, Lock, Copy, Check, Share2, MapPin, Pencil, Grid3X3, Info, Repeat2, ChevronDown } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { shareRoundRobin } from "@/lib/roundRobin/sharing";
import { useCourtName } from "@/hooks/useCourtName";
import { DetailArtwork, PlayerStatTile } from "@/components/layout/PlayerPageHeader";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import "./event.css";

interface RoundRobinHostHeroProps {
  name: string;
  date: string;           // YYYY-MM-DD
  startTime: string | null;
  status: "draft" | "live" | "completed" | "voided";
  voided?: boolean;
  ratingEligible: boolean;
  /** When true, surface a "Guests enabled" chip explaining why this event
   *  isn't PULSE Rating eligible. */
  allowGuests?: boolean;

  format?: string;        // 'open' | 'mixed' | 'male' | 'female'
  numRounds: number;
  numCourts: number;
  playerCount: number;
  hasSchedule: boolean;
  inviteCode?: string | null;
  registrationMode?: string | null;
  eventId: string;
  location?: string | null;
  /** When true, show the inline "edit location" pencil. */
  canEditLocation?: boolean;
  /** Called after a successful location update so the parent can refetch. */
  onLocationUpdated?: () => void;
  onUpdateLocation?: (location: string | null) => Promise<void>;
  className?: string;
  compact?: boolean;
}

/** Keep the player's assignment in view. Hosts also need roster and invitation controls. */
export function RoundRobinHostHero({
  name,
  date,
  startTime,
  status,
  voided,
  ratingEligible,
  allowGuests,

  format: eventFormat,
  numRounds,
  numCourts,
  playerCount,
  hasSchedule,
  inviteCode,
  registrationMode,
  eventId,
  location,
  canEditLocation,
  onLocationUpdated,
  onUpdateLocation,
  className,
  compact = false,
}: RoundRobinHostHeroProps) {
  const detailsId = useId();
  const [showDetails, setShowDetails] = useState<boolean | null>(null);
  const expanded = showDetails ?? (status === "draft" && !voided);
  const [copied, setCopied] = useState(false);
  const locationSavingRef = useRef(false);
  const [editingLocation, setEditingLocation] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [locationError, setLocationError] = useState("");
  // Resolve UUIDs (legacy: location used to hold a court_id) to a readable
  // name. Free-text values pass through unchanged.
  const resolvedLocation = useCourtName(location || null);

  const saveLocation = async (form: HTMLFormElement) => {
    if (locationSavingRef.current || !onUpdateLocation) return;
    const next = String(new FormData(form).get("location") ?? "").trim();
    locationSavingRef.current = true;
    setSavingLocation(true);
    setLocationError("");
    try {
      await onUpdateLocation(next || null);
      setEditingLocation(false);
      onLocationUpdated?.();
    } catch (error) {
      setLocationError((error as { message?: string })?.message || "Could not update location");
    } finally {
      locationSavingRef.current = false;
      setSavingLocation(false);
    }
  };

  const showInviteCode = !!inviteCode && (registrationMode === "invite_only" || registrationMode === "immediate");

  const handleCopyCode = async () => {
    if (!inviteCode) return;
    try {
      await copyText(inviteCode);
      setCopied(true);
      toast.success("Invite code copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy");
    }
  };

  const handleShareCode = async () => {
    if (!inviteCode) return;
    try {
      if (await shareRoundRobin(eventId, name, inviteCode) === "copied") toast.success("Event link copied");
    } catch { toast.error("Could not share the link. Please try again."); }
  };

  const formatLabel = ({ open: "Open", mixed: "Mixed", male: "Men's", female: "Women's" }[eventFormat || ""] || "Doubles");
  const when = format(parseISO(date + "T00:00:00"), "MMM d") + (startTime ? ` · ${formatStartTime(startTime)}` : "");
  const state = voided ? "voided" : status;
  const rated = ratingEligible && state !== "voided";

  if (compact) return (
    <section className={cn("rr-event-width rr-title-row shrink-0", className)} aria-label="Event information">
      <div className="player-detail-hero rr-player-event-header">
        <DetailArtwork />
        <div className="min-w-0">
          <p className="detail-kicker">Round robin <span className="ml-1 border-l border-white/40 pl-2 text-white">{state}</span></p>
          <h1 className="detail-title font-display">{name}</h1>
        </div>
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="ghost" className="rr-info-trigger" aria-label="Event info">
              <Info aria-hidden="true" /><span>Event info</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" collisionPadding={12} aria-label="Event info"
            className="max-h-[var(--radix-popover-content-available-height)] max-w-[calc(100vw-24px)] space-y-2 overflow-y-auto text-sm [overflow-wrap:anywhere]">
            <p className="font-bold">{name}</p>
            <p className="flex items-center gap-2 font-semibold"><Calendar className="h-4 w-4" aria-hidden />{when}</p>
            {resolvedLocation && <p className="flex items-center gap-2"><MapPin className="h-4 w-4 shrink-0" aria-hidden />{resolvedLocation}</p>}
            <p>{playerCount} {playerCount === 1 ? "player" : "players"} · {numCourts} {numCourts === 1 ? "court" : "courts"} · {formatLabel}</p>
            <p className="border-t pt-2 text-xs text-muted-foreground">{rated ? "PULSE rating eligible" : "Not rating eligible"}</p>
          </PopoverContent>
        </Popover>
      </div>
    </section>
  );

  return (
    <section className={cn("rr-event-width rr-title-row", className)} aria-label="Event information">
      <div className="player-detail-hero rr-event-identity">
        <DetailArtwork />
        <div className="rr-event-summary min-w-0">
          <div className="rr-event-status">
            <span data-status={state}>
              {state === "completed" && <Trophy className="h-3 w-3" aria-hidden />}
              {state}
            </span>
            <p className="detail-kicker">Round robin · {formatLabel}</p>
          </div>
          <h1 className="detail-title font-display">{name}</h1>
        </div>
        <Button variant="ghost" className="rr-info-trigger rr-host-details"
          aria-expanded={expanded} aria-controls={detailsId} onClick={() => setShowDetails(!expanded)}>
          {expanded ? "Less" : showInviteCode && state !== "completed" && state !== "voided" ? "Info & code" : "Event info"}
          <ChevronDown aria-hidden />
        </Button>
        <div id={detailsId} className="rr-host-info" hidden={!expanded}>
          <div className="rr-event-meta">
            <span><Calendar aria-hidden />{when}</span>
            {(resolvedLocation || canEditLocation) && (
              <span>
                <MapPin aria-hidden />
                {resolvedLocation || "Add a location"}
                {canEditLocation && onUpdateLocation && (
                  <Dialog open={editingLocation} onOpenChange={(open) => {
                    if (locationSavingRef.current) return;
                    setLocationError("");
                    setEditingLocation(open);
                  }}>
                    <DialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-xl hover:bg-white/10 hover:text-white" aria-label="Edit location">
                        <Pencil />
                      </Button>
                    </DialogTrigger>
                    <DialogContent className="max-w-sm">
                      <DialogTitle>Edit location</DialogTitle>
                      <DialogDescription>Enter a city or venue, or clear the field to remove the location.</DialogDescription>
                      <form className="space-y-4" onSubmit={e => { e.preventDefault(); void saveLocation(e.currentTarget); }}>
                        <Input name="location" aria-label="Event location" defaultValue={resolvedLocation ?? ""} className="h-11" disabled={savingLocation} />
                        {locationError && <p role="alert" className="text-sm text-destructive">{locationError}</p>}
                        <div className="play-controls flex justify-end gap-2">
                          <Button type="button" variant="ghost" className="h-11" disabled={savingLocation} onClick={() => setEditingLocation(false)}>Cancel</Button>
                          <Button type="submit" className="play-action h-11 rounded-xl" disabled={savingLocation}>{savingLocation ? "Saving…" : "Save location"}</Button>
                        </div>
                      </form>
                    </DialogContent>
                  </Dialog>
                )}
              </span>
            )}
            <span>{rated ? "Rating eligible" : allowGuests ? "Guests enabled · Not rated" : "Not rated"}</span>
          </div>
        <div className="rr-event-metrics">
          <PlayerStatTile icon={Users} label="Players" value={String(playerCount)} accent />
          <PlayerStatTile icon={Grid3X3} label="Courts" value={numCourts > 0 ? String(numCourts) : "—"} />
          <PlayerStatTile icon={Repeat2} label="Rounds" value={hasSchedule ? String(numRounds) : "—"} />
          {!hasSchedule && <p className="col-span-full text-xs text-white/80">Schedule not generated</p>}
        </div>
        {showInviteCode && (
          <div className="rr-event-invite play-controls">
            <Button variant="ghost" onClick={handleCopyCode} className="rr-code-trigger" aria-label={`Invite code ${inviteCode} — tap to copy`}>
              <Lock aria-hidden />
              <span className="min-w-0 text-left">
                <span className="detail-kicker block">Invite code</span>
                <span className="block whitespace-normal font-mono text-base font-bold tracking-[.18em] [overflow-wrap:anywhere]">{inviteCode}</span>
              </span>
            </Button>
            <Button size="icon" variant="ghost" className="rr-info-trigger" onClick={handleCopyCode} aria-label="Copy code">
              {copied ? <Check className="play-pop text-amber-300" /> : <Copy />}
            </Button>
            <Button size="icon" className="play-action h-11 w-11 shrink-0 rounded-xl" onClick={handleShareCode} aria-label="Share code"><Share2 /></Button>
          </div>
        )}
        </div>
      </div>
    </section>
  );
}
