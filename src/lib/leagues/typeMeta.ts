import {
  Trophy, Shuffle, Zap, Sparkles, Layers,
  type LucideIcon,
} from "lucide-react";
import type { LeagueType } from "./types";

/**
 * Single source of truth for how each league type looks and reads.
 * Every league-facing surface (Dashboard card, hub, create flow, hero,
 * standings caption) references this so the visual language and copy
 * stay in lockstep.
 *
 * Adding a new type? Update `LeagueType` in types.ts, then add an
 * entry here — the UI will surface it automatically.
 */
export interface LeagueTypeMeta {
  key: LeagueType;
  label: string;
  /** One-liner shown on cards and in the hero pill. */
  tagline: string;
  /** Format description for league details. */
  description: string;
  /** Concrete example that helps a first-time reader picture it. */
  example: string;
  icon: LucideIcon;
  /** Tailwind side-rail bg for the entity accent (e.g. "bg-blue-500"). */
  stripe: string;
  /** Tinted chip class (bg + text) for icon chips. */
  chip: string;
  /** Pill class combining bg + text + ring for the hero. */
  pill: string;
}

export const LEAGUE_TYPE_META: Record<LeagueType, LeagueTypeMeta> = {
  singles: {
    key: "singles",
    label: "Singles",
    tagline: "1v1 head-to-head",
    description: "Set one player on each side. Each result counts toward individual standings.",
    example: "e.g. Tuesday Night Singles",
    icon: Zap,
    stripe: "bg-blue-500",
    chip: "bg-blue-500/10 text-blue-500",
    pill: "bg-blue-500/15 text-blue-300 ring-1 ring-blue-500/30",
  },
  doubles: {
    key: "doubles",
    label: "Doubles",
    tagline: "2v2 with rotating partners or fixed pairs",
    description: "Set your schedule and matchups. Rank fixed teams or track individual records as partners rotate.",
    example: "e.g. Spring Doubles League — Wednesday nights",
    icon: Shuffle,
    stripe: "bg-emerald-500",
    chip: "bg-emerald-500/10 text-emerald-500",
    pill: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
  },
  team: {
    key: "team",
    label: "Team",
    tagline: "Full rosters, weekly matchups",
    description: "Build team rosters, choose captains and schedule head-to-head games for team standings.",
    example: "e.g. Corporate Team Nights, 4-5 players per side",
    icon: Trophy,
    stripe: "bg-primary",
    chip: "bg-primary/10 text-primary",
    pill: "bg-[#A6DB5A]/15 text-[#A6DB5A] ring-1 ring-[#A6DB5A]/30",
  },
  flex: {
    key: "flex",
    label: "Flex",
    tagline: "Play on your own schedule",
    description: "Publish individual matchups and let players agree on court times. Each player has a season record.",
    example: "e.g. Monthly Flex — play 3 matches by month end",
    icon: Sparkles,
    stripe: "bg-amber-500",
    chip: "bg-amber-500/10 text-amber-500",
    pill: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
  },
  ladder: {
    key: "ladder",
    label: "Ladder",
    tagline: "Rotating partners, weekly court movement",
    description: "Rotate partners in groups of four. Each batch has three games. Results decide weekly court movement.",
    example: "e.g. Wednesday Doubles Ladder — rotate partners and climb the courts",
    icon: Layers,
    stripe: "bg-violet-500",
    chip: "bg-violet-500/10 text-violet-500",
    pill: "bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30",
  },
};

/** Ordered list for iteration in UI. */
export const LEAGUE_TYPES: LeagueType[] = [
  "doubles", "singles", "team", "flex", "ladder",
];

/** Both self-serve and venue organizers create the same supported league types. */
export const LEAGUE_FORMATS = ([
  ["ladder", "Individual doubles ladder", "Rotate partners in fours. Results move players up or down each week."],
  ["doubles", "Custom doubles", "Set your matchups with fixed teams or rotating partners."],
  ["singles", "Singles", "Schedule one-on-one games and rank players."],
  ["team", "Team league", "Assign rosters and captains. Rank teams by results."],
  ["flex", "Flex league", "Set opponents and leave match times open."],
] as const).map(([value, label, description]) => ({
  value, label, description, icon: LEAGUE_TYPE_META[value].icon,
}));
