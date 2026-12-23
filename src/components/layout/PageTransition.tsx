import { createContext, useContext, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigationType } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { classifyTransition, transitionKey, type NavResult } from "@/lib/navigation/navClassification";

const MotionContext = createContext<NavResult>({ kind: "none", direction: 0 });

/**
 * Remember one entrance per pathname above the lazy routes. A suspended page,
 * inbox refresh or search-param update must not restart the animation.
 */
export function RouteMotionProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();
  const [entry, setEntry] = useState(() => ({
    pathname,
    motion: classifyTransition({ prevPath: null, nextPath: pathname, navigationType }),
  }));
  if (entry.pathname !== pathname) {
    setEntry({
      pathname,
      motion: classifyTransition({ prevPath: entry.pathname, nextPath: pathname, navigationType }),
    });
  }
  return <MotionContext.Provider value={entry.motion}>{children}</MotionContext.Provider>;
}

/** Match the setup frame while its code loads on a slow connection. */
export function SetupLoading({ match = false }: { match?: boolean }) {
  return (
    <div role="status" className="flex min-h-dvh flex-col bg-background">
      <span className="sr-only">{match ? "Opening Record Match" : "Opening Round Robin"}</span>
      <div className="border-b border-primary/20 bg-secondary px-4 pt-[env(safe-area-inset-top)] text-secondary-foreground">
        <div className={match ? "flex h-14 items-center justify-center" : "flex h-[52px] items-center md:h-[60px]"}>
          <Link to="/player/dashboard" aria-label="PULSE home">
            <Logo className={match ? "h-11 w-auto" : "h-12 w-auto"} />
          </Link>
        </div>
      </div>
      <div aria-hidden className={match ? "mx-auto w-full max-w-xl flex-1 px-4 py-4 sm:px-6 sm:py-6" : "mx-auto w-full max-w-7xl flex-1 p-4"}>
        <div className="space-y-5 motion-safe:animate-pulse">
          <div className={match ? "h-32 rounded-3xl bg-secondary" : "h-16 w-2/3 rounded-xl bg-muted"} />
          <div className="h-64 rounded-3xl border bg-card" />
        </div>
      </div>
      <div aria-hidden className="border-t bg-card/80 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
        <div className="mx-auto h-12 max-w-xl rounded-xl bg-primary/20" />
      </div>
    </div>
  );
}

/** Keep a single live page. Clipping horizontal travel must not trap sticky controls. */
export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { kind, direction } = useContext(MotionContext);
  return (
    <div className="relative overflow-x-clip">
      <div key={transitionKey(pathname)} data-page-motion={kind} data-direction={direction}>
        {children}
      </div>
    </div>
  );
}
