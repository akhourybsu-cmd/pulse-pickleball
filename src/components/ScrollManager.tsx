import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";
import { useNavigationTrail } from "@/hooks/useNavigationTrail";
import { isPrimaryTabPath } from "@/lib/navigation/primaryTabs";
import { shouldStopRestore } from "@/lib/navigation/scrollRestore";

/**
 * Scroll behavior for the app shell. Replaces the old "always scroll to top"
 * component so the primary tabs feel persistent:
 *
 *  • Back / forward (POP)            → restore where the user was.
 *  • Returning to a seen primary tab → restore its previous scroll position.
 *  • Any other forward navigation    → start at the top (a genuinely new page).
 *
 * Positions are held in an in-memory Map keyed by path+search for the life of
 * the session only — deliberately NOT localStorage, so nothing about where a
 * user was reading is persisted to disk.
 *
 * Restoration retries across frames because a route's content (lazy chunk +
 * query data) can grow the page after mount; without the retry we'd clamp to
 * a not-yet-tall page. The retry loop is strictly bounded and self-cleaning:
 *   - hard cap of MAX_ATTEMPTS frames AND a MAX_ELAPSED_MS wall-clock cutoff,
 *   - stops once within TOLERANCE_PX of the target,
 *   - aborts immediately on any intentional user scroll/keyboard input,
 *   - cancels its pending frame when the route changes again or on unmount.
 */

function remember(positions: Map<string, number>, key: string, y: number) {
  positions.delete(key);
  positions.set(key, y);
  if (positions.size > 300) positions.delete(positions.keys().next().value!);
}

function keyFor(pathname: string, search: string): string {
  return `${pathname}${search}`;
}

export function ScrollManager() {
  const location = useLocation();
  // The same URL can be opened several times at different reading positions.
  const { positions } = useNavigationTrail();
  const entry = location.key;
  useLayoutEffect(() => {
    if (!window.history || !('scrollRestoration' in window.history)) return;
    const original = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    return () => { window.history.scrollRestoration = original; };
  }, []);
  const navType = useNavigationType(); // "PUSH" | "POP" | "REPLACE"
  const key = keyFor(location.pathname, location.search);

  // Pending restore rAF handle + its abort listeners, so a new navigation (or
  // unmount) can cancel an in-flight restore instead of fighting the new page.
  const restoreRef = useRef<{ raf: number; cleanup: () => void } | null>(null);

  const cancelRestore = () => {
    if (restoreRef.current) {
      cancelAnimationFrame(restoreRef.current.raf);
      restoreRef.current.cleanup();
      restoreRef.current = null;
    }
  };

  const previous = useRef<{ key: string; hash: string }>();
  // Decide where to land whenever the route changes.
  useLayoutEffect(() => {
    cancelRestore(); // never let a previous route's restore bleed into this one

    const last = previous.current;
    previous.current = { key, hash: location.hash };
    if (last?.key === key && last.hash !== location.hash) return cancelRestore;

    // Expanding an existing list changes its URL without moving the reader.
    if (navType === 'REPLACE' && location.state?.preserveScroll === true) return cancelRestore;

    const requested = location.state?.restoreScrollY;
    const explicitRestore = location.state?.restoreScrollFor === key + location.hash &&
      typeof requested === 'number' && Number.isFinite(requested) && requested >= 0;
    // A fallback return leaves its initial position in history.state. On a
    // later Back/Forward, prefer where the reader most recently scrolled.
    const saved = navType === 'POP'
      ? positions.get(entry) ?? positions.get(key) ?? (explicitRestore ? requested : undefined)
      : explicitRestore ? requested : positions.get(key);
    const shouldRestore =
      explicitRestore || navType === "POP" || (saved != null && isPrimaryTabPath(location.pathname));

    if (!shouldRestore || saved == null || saved <= 0 || (navType !== 'POP' && location.state?.startAtTop)) {
      window.scrollTo(0, 0);
      return cancelRestore;
    }

    // Bounded, abortable restore loop.
    const start = performance.now();
    let attempts = 0;
    let aborted = false;
    const abort = () => {
      aborted = true;
    };
    // Any genuine user input cancels restoration so we never fight the user.
    const opts: AddEventListenerOptions = { passive: true };
    window.addEventListener("wheel", abort, opts);
    window.addEventListener("touchmove", abort, opts);
    window.addEventListener("keydown", abort, opts);
    const cleanup = () => {
      window.removeEventListener("wheel", abort, opts);
      window.removeEventListener("touchmove", abort, opts);
      window.removeEventListener("keydown", abort, opts);
    };

    const step = () => {
      if (aborted) {
        cleanup();
        restoreRef.current = null;
        return;
      }
      window.scrollTo(0, saved);
      attempts += 1;
      if (
        shouldStopRestore({
          attempts,
          elapsedMs: performance.now() - start,
          currentY: window.scrollY,
          targetY: saved,
        })
      ) {
        cleanup();
        restoreRef.current = null;
        return;
      }
      restoreRef.current = { raf: requestAnimationFrame(step), cleanup };
    };
    // Land before the browser paints the incoming page. Retry only if a
    // delayed chunk or data is keeping the document shorter than the target.
    step();

    return cancelRestore;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, entry, navType, positions]);

  // Continuously record the live scroll position under the current key so it
  // is available if the user comes back. rAF-throttled; also flushed on the
  // cleanup that runs just before the next route takes over.
  const rafRef = useRef(0);
  useLayoutEffect(() => {
    const onScroll = () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        remember(positions, key, window.scrollY);
        remember(positions, entry, window.scrollY);
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(rafRef.current);
      remember(positions, key, window.scrollY);
      remember(positions, entry, window.scrollY);
    };
  }, [entry, key, positions]);

  return null;
}
