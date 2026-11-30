import { todayInEasternTime } from "@/lib/utils";

export interface PlayerSlot {
  playerId: string | null;
  isGuest: boolean;
  guestPlayerId?: string;
  guestName?: string;
  // Undefined leaves the saved note alone. An empty string clears it.
  guestNotes?: string;
}

export const SCORE_PRESETS = [11, 15, 21] as const;
export type ScorePreset = typeof SCORE_PRESETS[number] | "custom";

export interface MatchWizardFormData {
  matchDate: string; // YYYY-MM-DD
  customLocation: {
    id?: string;
    placeId?: string;
    name: string;
    city: string;
    state: string;
    country?: string;
  } | null;
  
  matchFormat: 'singles' | 'doubles';
  team1: PlayerSlot[];
  team2: PlayerSlot[];
  winner: 1 | 2 | null;
  scorePreset: ScorePreset | null;
  winnerScore: number | null;
  loserScore: number | null;
  updateRatings: boolean;
}

export type MatchFieldUpdater = <K extends keyof MatchWizardFormData>(
  field: K,
  value: MatchWizardFormData[K],
) => void;

export interface WizardStep {
  id: string;
  label: string;
}

// Natural flow: "What kind?" → "Who?" → "Score?" → "Where/When?" → "Review".
// Asking the player to set a venue before they've even picked singles vs doubles
// is the wrong mental order; this matches how a casual player narrates a match
// they just finished.
export const MATCH_STEPS: WizardStep[] = [
  { id: 'match-type', label: 'Match Type' },
  { id: 'players', label: 'Players' },
  { id: 'score', label: 'Score' },
  { id: 'date-location', label: 'When & Where' },
  { id: 'review', label: 'Review' },
];

export function guestNameKey(name: string) {
  return name.trim().toLowerCase();
}

export const recentMatchGuestsQueryKey = (userId: string | null) => ["match-recent-guests", userId] as const;

export function hasCompleteTeams({ matchFormat, team1, team2 }: MatchWizardFormData) {
  const size = matchFormat === "singles" ? 1 : 2;
  if (team1.length !== size || team2.length !== size) return false;
  const keys = [...team1, ...team2].map((slot) => {
    if (slot.playerId && !slot.isGuest) return "player:" + slot.playerId;
    const name = slot.isGuest ? guestNameKey(slot.guestName ?? "") : "";
    return name ? "guest:" + name : null;
  });
  return keys.every(Boolean) && new Set(keys).size === keys.length;
}

export function isFinalScoreValid(winner: number | null, loser: number | null) {
  return winner !== null && loser !== null && Number.isInteger(winner) &&
    Number.isInteger(loser) && loser >= 0 && winner <= 99 && winner - loser >= 2;
}

export function isMatchStepValid(stepId: string, form: MatchWizardFormData): boolean {
  switch (stepId) {
    case "match-type":
      return !!form.matchFormat;
    case "players":
      return hasCompleteTeams(form);
    case "score":
      return form.winner !== null && isFinalScoreValid(form.winnerScore, form.loserScore);
    case "date-location":
      return /^\d{4}-\d{2}-\d{2}$/.test(form.matchDate) && form.matchDate <= todayInEasternTime();
    case "review":
      return ["players", "score", "date-location"].every((step) => isMatchStepValid(step, form));
    default:
      return false;
  }
}

export function getInitialFormData(): MatchWizardFormData {
  // Anchor "today" in America/New_York so a player past UTC midnight isn't
  // silently bumped to tomorrow by `toISOString()`.
  const today = todayInEasternTime();
  // Singles is temporarily disabled — always default to doubles regardless of
  // any previously persisted preference.
  return {
    matchDate: today,
    customLocation: null,
    matchFormat: 'doubles',
    team1: [
      { playerId: null, isGuest: false },
      { playerId: null, isGuest: false },
    ],
    team2: [
      { playerId: null, isGuest: false },
      { playerId: null, isGuest: false },
    ],
    winner: null,
    scorePreset: null,
    winnerScore: null,
    loserScore: null,
    updateRatings: true,
  };
}
