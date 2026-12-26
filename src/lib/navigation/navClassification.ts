import { PRIMARY_TABS, primaryTabIndex, primaryTabPath, slideDirection } from "./primaryTabs";

export type ShellRouteKind =
  | "primary"
  | "detail"
  | "league"
  | "community-inner"
  | "immersive"
  | "other";

/** The five tab-level views. /friends and /messages are Social tab views, so
 *  moving between them and /social is within-tab (no push, no lateral slide). */
const PRIMARY_VIEW_PATHS = new Set<string>([
  "/player/dashboard",
  "/player/matches",
  "/player/social",
  "/player/friends",
  "/player/messages",
  "/player/community",
  "/player/profile",
]);

function seg(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function shellRouteKind(pathname: string): ShellRouteKind {
  if (seg(pathname, "/player/leagues")) return "league";
  if (seg(pathname, "/player/community/group")) return "community-inner";
  // DM thread (has an id) and the match-entry flow replace the shell chrome.
  if (pathname.startsWith("/player/messages/")) return "immersive";
  if (pathname === "/player/matches/new") return "immersive";
  if (PRIMARY_VIEW_PATHS.has(pathname)) return "primary";
  if (pathname.startsWith("/player/")) return "detail";
  return "other";
}

// A league's roster and its management tools are separate levels. Other
// screens opt in explicitly, so a longer URL alone cannot imply a push.
export function shellDepth(pathname: string): number {
  if (shellRouteKind(pathname) === "detail") return 1;
  if (/^\/player\/leagues\/[^/]+\/manage$/.test(pathname)) return 2;
  if (/^\/player\/leagues\/[^/]+$/.test(pathname)) return 1;
  return 0;
}

export type TransitionKind =
  | "primary-tab"
  | "detail-forward"
  | "detail-back"
  | "open-setup"
  | "return"
  | "fade"
  | "none";

export type NavigationType = "PUSH" | "POP" | "REPLACE";

export interface NavInput {
  /** Previous pathname, or null on first render / direct deep-link. */
  prevPath: string | null;
  nextPath: string;
  navigationType: NavigationType;
}

export interface NavResult {
  kind: TransitionKind;
  /** +1 enters from the right, -1 enters from the left, 0 no movement. */
  direction: -1 | 0 | 1;
}

const NONE: NavResult = { kind: "none", direction: 0 };

const FADE: NavResult = { kind: "fade", direction: 0 };
const RETURN: NavResult = { kind: "return", direction: 0 };

function isSetup(path: string) {
  return path === "/player/matches/new" || path === "/round-robin/create";
}

function isPlayerPage(path: string) {
  return path.startsWith("/player/") || seg(path, "/round-robin");
}

export function classifyTransition({ prevPath, nextPath, navigationType }: NavInput): NavResult {
  if (!prevPath || prevPath === nextPath || !isPlayerPage(prevPath) || !isPlayerPage(nextPath)) return NONE;
  // Saving a match intentionally replaces the form with the result.
  if (navigationType === "REPLACE") {
    return prevPath === "/player/matches/new" && nextPath === "/player/matches" ? RETURN : NONE;
  }
  if (isSetup(nextPath)) return { kind: "open-setup", direction: 0 };

  const from = shellRouteKind(prevPath);
  const to = shellRouteKind(nextPath);
  // Never transform the containing block of a fixed chat or event surface.
  if (to === "immersive" || to === "community-inner" || to === "other") return FADE;
  if (from === "immersive" || from === "community-inner" || from === "other") return RETURN;

  const nextDepth = shellDepth(nextPath);
  const depth = nextDepth - shellDepth(prevPath);
  if (depth > 0) return { kind: "detail-forward", direction: 1 };
  if (depth < 0) return { kind: "detail-back", direction: -1 };
  if (nextDepth > 0) return FADE;

  const direction = slideDirection(primaryTabIndex(prevPath), primaryTabIndex(nextPath));
  return direction ? { kind: "primary-tab", direction } : NONE;
}

/** Social aliases keep their page instance. Details reset on an ID change. */
export function transitionKey(pathname: string): string {
  if (shellRouteKind(pathname) === "primary") return primaryTabPath(pathname) ?? pathname;
  return pathname;
}

/** Restrained, known-page labels for the screen-reader route announcer.
 *  Only these + the primary tabs are announced — we never announce unknown
 *  routes, loading states, or query-only changes. */
const DETAIL_LABELS: Record<string, string> = {
  "/player/matches/new": "Record Match",
  "/player/pulse": "Pulse",
  "/player/round-robins": "My round robins",
  "/player/guests": "My guests",
  "/player/events": "Events",
  "/player/my-events": "My events",
  "/player/play": "Play",
  "/player/profile/edit": "Edit profile",
  "/player/self-assessment": "Skill assessment",
};

export function routeAnnouncement(pathname: string): string | null {
  const kind = shellRouteKind(pathname);
  if (kind === "primary") {
    const i = primaryTabIndex(pathname);
    return i >= 0 ? PRIMARY_TABS[i].label : null;
  }
  if (kind === "league") return pathname === "/player/leagues" ? "Leagues" : null;
  if (pathname.startsWith("/player/play/event/")) return "Event";
  return DETAIL_LABELS[pathname] ?? null;
}
