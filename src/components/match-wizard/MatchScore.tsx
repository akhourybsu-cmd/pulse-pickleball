import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export function MatchScore({ value, className }: { value: number | null; className?: string }) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      key={value ?? "blank"}
      initial={reduced ? false : { opacity: 0, y: 5, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 440, damping: 28 }}
      className={cn("inline-block font-bold tabular-nums tracking-tight", className)}
    >
      {value ?? "–"}
    </motion.span>
  );
}
