import { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SectionHeaderProps {
  /** Section title. */
  label: string;
  /** Optional count badge or pill rendered after the label. */
  count?: number;
  /** Optional right-side action (e.g., "View all →" link). */
  action?: ReactNode;
  className?: string;
}

export function SectionHeader({
  label,
  count,
  action,
  className,
}: SectionHeaderProps) {
  return (
    <div className={cn("flex items-center justify-between gap-2 mb-2", className)}>
      <div className="flex items-baseline gap-2 min-w-0">
        <h2 className="font-display text-base font-bold tracking-tight text-foreground sm:text-lg">
          {label}
        </h2>
        {count != null && count > 0 && (
          <span className="text-[11px] font-medium text-muted-foreground/80 leading-none">
            ({count})
          </span>
        )}
      </div>
      {action && <div className="flex-shrink-0 text-xs">{action}</div>}
    </div>
  );
}
