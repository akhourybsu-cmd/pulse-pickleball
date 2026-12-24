import type { CSSProperties, ReactNode } from "react";
import * as Tabs from "@radix-ui/react-tabs";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PlayerSegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: LucideIcon;
  count?: number;
  accentCount?: boolean;
}

interface PlayerTabListProps<T extends string> {
  value: T;
  options: readonly PlayerSegmentOption<T>[];
  ariaLabel: string;
  className?: string;
}

/** Also works within existing Radix tabs, including the vertical desktop league rail. */
export function PlayerTabList<T extends string>({ value, options, ariaLabel, className }: PlayerTabListProps<T>) {
  const position = options.findIndex((option) => option.value === value);
  return (
    <Tabs.List
      aria-label={ariaLabel}
      className={cn("player-segments", className)}
      style={{ "--segments": options.length, "--selected": position } as CSSProperties}
    >
      {position >= 0 && <span className="player-segment-track" aria-hidden="true" />}
      {options.map(({ value: id, label, icon: Icon, count, accentCount }) => (
        <Tabs.Trigger key={id} value={id} className="player-segment">
          {Icon && <Icon aria-hidden="true" />}
          <span>{label}</span>
          {count != null && count > 0 && (
            <span className="player-segment-count" data-accent={accentCount || undefined}>
              {count > 99 ? "99+" : count}
            </span>
          )}
        </Tabs.Trigger>
      ))}
    </Tabs.List>
  );
}

/** Radix owns roving focus, arrow keys and tab/panel relationships. Only mount the active view. */
export function PlayerSegmentedControl<T extends string>({
  onValueChange, children, panelClassName, ...list
}: PlayerTabListProps<T> & {
  onValueChange: (value: T) => void;
  children?: ReactNode;
  panelClassName?: string;
}) {
  if (!list.options.length) return <>{children}</>;
  return (
    <Tabs.Root value={list.value} onValueChange={onValueChange} className="min-w-0">
      <PlayerTabList {...list} />
      {children && list.options.map(({ value }) => (
        <Tabs.Content key={value} value={value} className={cn("player-tab-panel pulse-panel-in", panelClassName)}>
          {children}
        </Tabs.Content>
      ))}
    </Tabs.Root>
  );
}
