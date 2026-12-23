import { useLayoutEffect, useRef, type ReactNode } from "react";

export function MatchWizardCard({ children, direction, focusOnMount }: {
  children: ReactNode;
  direction: number;
  focusOnMount: boolean;
}) {
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!focusOnMount) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    content.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [focusOnMount]);

  return (
    <div ref={content} data-direction={focusOnMount ? direction : undefined} className="pulse-step mt-5">
      {children}
    </div>
  );
}
