import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

/** Glassy container for grouped rows (people, conversations). */
export function GlassPanel({
  children,
  className,
  divided = true,
  style,
}: {
  children: React.ReactNode;
  className?: string;
  divided?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-border/60 bg-card/80 shadow-[0_8px_30px_-22px_hsl(var(--foreground)/0.35)]",
        divided && "divide-y divide-border/50",
        className,
      )}
      style={style}
    >
      {children}
    </div>
  );
}

/** Standalone glass row — used where rows sit in a grid instead of a panel. */
export const glassRow =
  "flex min-h-[68px] items-center gap-3 rounded-2xl border border-border/60 bg-card/80 p-3 " +
  "shadow-[0_2px_14px_-10px_hsl(var(--foreground)/0.35)] transition-[transform,background-color,border-color] hover:border-primary/20 hover:bg-card active:scale-[0.99] motion-reduce:transform-none";

export const socialPrimaryAction =
  "font-semibold text-[#1b1d21] shadow-none transition-[background-color,transform] hover:shadow-none " +
  "active:scale-[0.97] motion-reduce:transform-none";

export const socialSheetClassName =
  "flex min-h-0 flex-col gap-0 overflow-hidden rounded-t-[1.75rem] border border-border bg-card p-0 " +
  "pulse-social-sheet " +
  "sm:inset-y-4 sm:left-auto sm:right-4 sm:h-[calc(100dvh-2rem)] sm:w-[480px] sm:max-w-[calc(100vw-2rem)] sm:rounded-[1.75rem] " +
  "[&>button]:right-3 [&>button]:top-3 [&>button]:grid [&>button]:h-11 [&>button]:w-11 [&>button]:place-items-center " +
  "[&>button]:rounded-full [&>button[data-state=open]]:bg-background/80";

export { PlayerEmptyState as SocialEmptyState } from "@/components/layout/PlayerEmptyState";
