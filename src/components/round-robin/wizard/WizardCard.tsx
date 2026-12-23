import { type ReactNode, useLayoutEffect, useRef } from "react";

export function WizardCard({ children, direction }: { children: ReactNode; direction?: number }) {
  const cardRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = cardRef.current?.closest(".rr-step-viewport");
    viewport?.scrollTo({ top: 0, behavior: "instant" });
    cardRef.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, []);
  return (
    <div data-direction={direction} className="pulse-step rr-step-motion w-full">
      <div ref={cardRef} className="rr-step-card">
        {children}
      </div>
    </div>
  );
}
