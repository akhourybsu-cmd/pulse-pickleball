import { useEffect, useRef, type ReactNode } from "react";
import { motion, useReducedMotion, type Variants } from "framer-motion";

const slide: Variants = {
  enter: (direction: number) => ({ x: 14 * direction, opacity: 0 }),
  visible: { x: 0, opacity: 1, transition: { duration: 0.18, ease: "easeOut" } },
  exit: (direction: number) => ({ x: -10 * direction, opacity: 0, transition: { duration: 0.1 } }),
};

export function MatchWizardCard({ children, direction, focusOnMount }: {
  children: ReactNode;
  direction: number;
  focusOnMount: boolean;
}) {
  const content = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (!focusOnMount) return;
    window.scrollTo({ top: 0, behavior: "instant" });
    content.current?.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true });
  }, [focusOnMount]);

  return (
    <motion.div
      ref={content}
      custom={direction}
      variants={reduced ? undefined : slide}
      initial={reduced ? false : "enter"}
      animate={reduced ? undefined : "visible"}
      exit={reduced ? undefined : "exit"}
      className="mt-5"
    >
      {children}
    </motion.div>
  );
}
