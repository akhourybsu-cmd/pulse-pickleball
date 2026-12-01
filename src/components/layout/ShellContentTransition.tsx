import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { useLocation, useNavigationType, useOutlet } from "react-router-dom";
import { isVenueLeagueManagementPath } from "@/lib/leagues/playerNavigation";
import {
  classifyTransition,
  shellRouteKind,
  transitionKey,
  type NavigationType,
} from "@/lib/navigation/navClassification";

/**
 * The single transition owner for the player shell's content region.
 *
 * DESIGN (v2 — enter-only):
 * The previous version used AnimatePresence with mode="popLayout" and a frozen
 * outlet per layer. That kept the OUTGOING page mounted for the duration of the
 * exit animation, which caused the two symptoms users reported:
 *   • the tab appeared not to switch immediately (old content still visible)
 *   • overlapping / spilling content and stacked fixed buttons mid-transition
 *
 * Now there is exactly ONE layer at any time: the new route renders instantly
 * and animates itself in (short directional slide + fade). Nothing exits, so
 * nothing can overlap, and the perceived switch is immediate.
 *
 * Immersive routes (DM thread, match entry) get opacity-only motion so their
 * fixed action bars are never re-anchored by a transform.
 */

// Small offset only — enough to read as directional, never enough to look like
// a page is sliding across content.
const OFFSET = 24;

export function ShellContentTransition({ immersive }: { immersive: boolean }) {
  const location = useLocation();
  const navType = useNavigationType();
  const outlet = useOutlet();
  const prevPathRef = useRef<string | null>(null);
  const nextPath = location.pathname;

  const { direction } = classifyTransition({
    prevPath: prevPathRef.current,
    nextPath,
    navigationType: navType as NavigationType,
  });

  useEffect(() => {
    prevPathRef.current = nextPath;
  }, [nextPath]);

  const toKind = shellRouteKind(nextPath);
  // clip contains the route transition without creating a scroll container
  // around sticky league controls.
  const leagueWorkspace = toKind === "league" || isVenueLeagueManagementPath(nextPath);
  const delegated =
    toKind === "league" ||
    toKind === "community-inner" ||
    toKind === "immersive" ||
    toKind === "other";

  // A zero-distance transform is still a transformed containing block. That
  // re-anchors fixed chat panes to this wrapper instead of VisualViewport, so
  // immersive/delegated screens get a genuinely transform-free fade class.
  const fadeOnly = immersive || delegated || direction === 0;
  const enterX = direction > 0 ? OFFSET : -OFFSET;

  return (
    <div className={leagueWorkspace ? "relative overflow-x-clip" : "relative overflow-x-hidden"}>
      <div
        key={transitionKey(nextPath)}
        className={fadeOnly ? "pulse-route-enter-fade" : "pulse-route-enter"}
        style={fadeOnly ? undefined : { "--pulse-route-enter-x": `${enterX}px` } as CSSProperties}
      >
        {outlet}
      </div>
    </div>
  );
}
