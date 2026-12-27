import { useMemo } from "react";
import { planCreationSchedulePreview } from "@/lib/roundRobin/creationSchedulePreview";
import { formatDateLocal } from "@/lib/utils";
import { rosterGenderIssue } from "@/lib/roundRobin/participantGender";
import { calculateMetrics } from "@/lib/roundRobin/scheduleCore";

export const DEFAULT_DEADLINE = { label: "2 hours before", offset: { hours: 2 } };
export const DEADLINE_PRESETS = [
  { label: "1 hour before", offset: { hours: 1 } },
  DEFAULT_DEADLINE,
  { label: "Day before", offset: { days: 1 } },
  { label: "2 days before", offset: { days: 2 } },
];

export type DeadlinePreset = typeof DEADLINE_PRESETS[number];

export interface WizardFormData {
  eventMode: "immediate" | "open_registration";
  eventName: string;
  /** Legacy court UUID — no longer used by the wizard UI (courts dropdown
   *  removed). Kept on the type only to avoid breaking older persisted
   *  drafts; always "" for new events. */
  locationId: string;
  /** Free-text location name (e.g., "Memorial Park Court 2"). Shown on
   *  the match card. */
  locationLabel: string;
  /** Verified town/city picked from Google autocomplete (e.g., "Brooklyn,
   *  NY"). Stored alongside the location name and rendered on the match
   *  card so spelling stays consistent across players. */
  cityLabel: string;
  cityPlaceId: string;

  format: "open" | "mixed" | "male" | "female";
  selectedPlayers: { id: string; full_name: string; display_name: string | null; gender?: string | null; isGuest?: boolean; avatar_url?: string | null }[];
  playerCount: number;
  playerInputMethod: "add" | "count" | null;
  courtCount: number;
  gamesPerPlayer: number;
  equalGames?: boolean;
  eventDate: string;
  startTime: string;
  registrationDeadline: string;
  ratingEligible: boolean;
  ratingType: "ladder" | "league" | "playoffs" | "casual";
  notes: string;
  isPublished: boolean;
  maxPlayers: number;
  /** Invite-only flag — meaningful only when eventMode = "open_registration".
   *  When true, the event is hidden from the public Available feed and
   *  players must enter an invite code to join. The DB trigger generates
   *  a unique XYZ-ABCD code automatically on insert. */
  isInviteOnly: boolean;
  /** Group sharing — links the RR to a community group. */
  groupVisibility: "personal" | "private_group" | "shared_group";
  groupId: string | null;
  /** Allow unregistered guest players. When true, the event is forced
   *  out of PULSE Ratings (enforced both client-side and via DB trigger). */
  allowGuests: boolean;
}

export interface WizardStep {
  id: string;
  label: string;
  isOptional: boolean;
}

/** Keep alternate rosters in the draft, but only use the active input method. */
export function hasNamedRoster(data: WizardFormData) {
  return data.eventMode === "immediate" && data.playerInputMethod === "add";
}

export function wizardPlayerCount(data: WizardFormData) {
  if (data.eventMode === "open_registration") return data.maxPlayers;
  return hasNamedRoster(data) ? data.selectedPlayers.length : data.playerCount;
}

export function wizardSchedule(data: WizardFormData) {
  const playerCount = wizardPlayerCount(data);
  const creationPlan = hasNamedRoster(data) ? planCreationSchedulePreview({
    participants: data.selectedPlayers,
    numCourts: data.courtCount,
    gamesPerPlayer: data.gamesPerPlayer,
    equalGames: data.equalGames,
    format: data.format,
  }) : null;
  const projectedRounds = creationPlan?.capacity.recommendedTotalRounds ??
    calculateScheduleMetrics(playerCount, data.courtCount, data.gamesPerPlayer, data.equalGames).rounds;
  return { playerCount, creationPlan, projectedRounds };
}

/** Match the local calendar and time fields that the create request will save.
 * Comparing invalid dates alone accepts impossible times and restored drafts. */
export function registrationTimingIssue(
  { eventDate, startTime, registrationDeadline }: Pick<WizardFormData, "eventDate" | "startTime" | "registrationDeadline">,
  now = Date.now(),
) {
  const toLocalMinute = (raw: string) => {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) return NaN;
    const date = new Date(raw);
    if (!Number.isFinite(date.getTime())) return NaN;
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    return local === raw ? date.getTime() : NaN;
  };
  const start = toLocalMinute(eventDate);
  const cutoff = toLocalMinute(registrationDeadline);
  if (!Number.isFinite(start) || eventDate.slice(11) !== startTime) return "Choose a valid event date and start time.";
  if (start <= now) return "Choose a start time in the future for open registration.";
  if (!Number.isFinite(cutoff)) return "Choose a valid registration deadline.";
  if (cutoff >= start) return "The deadline must be before the event starts.";
  if (cutoff <= now) return "That deadline has passed. Choose a later cutoff or use immediate play.";
  return null;
}

export function wizardEventDetails(data: WizardFormData, today = new Date()) {
  // Both the date picker and the database time column use local wall time.
  return {
    date: data.eventMode === "immediate" ? formatDateLocal(today) : data.eventDate.slice(0, 10),
    start_time: data.startTime,
    location: [data.locationLabel.trim(), data.cityLabel.trim()].filter(Boolean).join(" · "),
  };
}

const ALL_STEPS: WizardStep[] = [
  { id: "mode", label: "Event Mode", isOptional: false },
  { id: "format", label: "Format", isOptional: false },
  { id: "details", label: "Details", isOptional: false },
  { id: "players", label: "Players", isOptional: false },
  { id: "schedule", label: "Schedule", isOptional: false },
  { id: "datetime", label: "Date & Time", isOptional: false },
  // Ratings + Sharing are the two "extras" — both validate with sensible
  // defaults (rating-eligible casual, personal visibility), so they're
  // skippable. Skipping Ratings jumps straight to Review for a fast create.
  { id: "ratings", label: "Ratings", isOptional: true },
  { id: "sharing", label: "Sharing", isOptional: true },
  { id: "review", label: "Review", isOptional: false },
];

export function useWizardSteps(formData: WizardFormData) {
  const visibleSteps = useMemo(() => {
    // All steps are visible - dynamic logic could hide steps if needed
    return ALL_STEPS;
  }, []);

  const getStepValidation = (stepId: string): boolean => {
    switch (stepId) {
      case "mode":
        return !!formData.eventMode;
      case "format":
        return !!formData.format;
      case "details":
        // Event name and location name are now required.
        return formData.eventName.trim().length > 0 && formData.locationLabel.trim().length > 0;
      case "players":
        if (formData.eventMode === "immediate") {
          if (formData.playerInputMethod === "count") {
            return formData.playerCount >= 4;
          }
          if (formData.playerInputMethod === "add") {
            return (
              formData.selectedPlayers.length >= 4 &&
              new Set(formData.selectedPlayers.map(p => p.id)).size === formData.selectedPlayers.length &&
              (formData.allowGuests || !formData.selectedPlayers.some(p => p.isGuest)) &&
              rosterGenderIssue(
                formData.format,
                formData.selectedPlayers.map((player) => player.gender),
              ) === null
            );
          }
          return false; // Must choose an input method first
        }
        return formData.maxPlayers >= 4;
      case "schedule":
        // Both sub-fields must be valid for the combined step to advance.
        if (formData.equalGames && formData.format === "mixed" &&
            hasNamedRoster(formData)) {
          const men = formData.selectedPlayers.filter(p => p.gender?.trim().toLowerCase() === "male").length;
          const women = formData.selectedPlayers.filter(p => p.gender?.trim().toLowerCase() === "female").length;
          if (men !== women || men + women !== formData.selectedPlayers.length) return false;
        }
        return formData.courtCount >= 1 && formData.gamesPerPlayer >= 1;
      case "datetime":
        if (formData.eventMode === "immediate") {
          return !!formData.startTime;
        }
        return !registrationTimingIssue(formData);
      case "ratings":
        if (formData.ratingEligible) {
          return !!formData.ratingType;
        }
        return true;
      case "sharing":
        if (formData.groupVisibility === "personal") return true;
        return !!formData.groupId;
      case "review":
        return true;
      default:
        return false;
    }
  };

  return {
    steps: visibleSteps,
    totalSteps: visibleSteps.length,
    isStepValid: getStepValidation,
    getStepIndex: (stepId: string) => visibleSteps.findIndex((s) => s.id === stepId),
    getStepById: (stepId: string) => visibleSteps.find((s) => s.id === stepId),
  };
}

// Helper to generate default event name
export function generateDefaultEventName(): string {
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const now = new Date();
  const hour = now.getHours();
  const dayName = days[now.getDay()];
  
  let timeOfDay = "Morning";
  if (hour >= 12 && hour < 17) timeOfDay = "Afternoon";
  else if (hour >= 17) timeOfDay = "Evening";
  
  return `${dayName} ${timeOfDay} Round Robin`;
}

// Calculate schedule metrics (preserved from original)
export function calculateScheduleMetrics(
  playerCount: number,
  courtCount: number,
  gamesPerPlayer: number,
  equalGames = false
) {
  const P = playerCount;
  const C = courtCount;
  const G = calculateMetrics(playerCount, courtCount, gamesPerPlayer, equalGames).targetGames;

  if (P < 4 || C < 1 || G < 1) {
    return { rounds: 0, totalSlots: 0, capacity: 0, fairnessWarning: null };
  }

  const maxPossibleMatches = Math.floor(P / 4);
  const matchesPerRound = Math.min(C, maxPossibleMatches);
  const onCourtPerRound = 4 * matchesPerRound;
  const gamesPerRoundPerPlayer = onCourtPerRound / P;
  const rounds = Math.ceil(G / gamesPerRoundPerPlayer);
  const totalSlots = P * G;
  const capacity = onCourtPerRound;

  const totalPartnerSlots = P * G;
  const uniquePartnersAvailable = P - 1;
  const repeatPartnersNeeded = Math.max(0, totalPartnerSlots - uniquePartnersAvailable * rounds);

  let fairnessWarning: string | null = null;
  if (matchesPerRound < C) {
    fairnessWarning = `Only ${matchesPerRound} of ${C} courts will be used`;
  } else if (repeatPartnersNeeded > 0) {
    fairnessWarning = `Some players may have repeat partners`;
  } else if (P % 4 !== 0) {
    fairnessWarning = "Players will rotate sit-outs fairly";
  }

  return { rounds, totalSlots, capacity, fairnessWarning };
}
