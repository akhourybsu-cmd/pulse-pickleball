import type { ReactNode } from "react";
import { KeyRound, Plus, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CourtArtwork } from "./CourtArtwork";
import { cn } from "@/lib/utils";

interface PlayerPageHeaderProps {
  title: string;
  icon?: LucideIcon;
  avatar?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}


/** Only clip the artwork, so controls and focus rings can extend past a detail header. */
export function DetailArtwork({ children }: { children?: ReactNode }) {
  return <div className="player-detail-art" aria-hidden="true">{children ?? <CourtArtwork />}</div>;
}

export function PlayerPageHeader({ title, icon: Icon, avatar, subtitle, action, children }: PlayerPageHeaderProps) {
  return (
    <header className="player-hero play-controls">
      <div className="player-hero-row" data-action={action ? "" : undefined}>
        <CourtArtwork />
        <div className="player-hero-title">
          {avatar ?? (Icon && <span className="player-hero-icon"><Icon aria-hidden="true" /></span>)}
          <div className="min-w-0">
            <h1 className="break-words font-display">{title}</h1>
            {subtitle}
          </div>
        </div>
        {action}
      </div>
      {children}
    </header>
  );
}

export function JoinCreateActions({ onJoin, onCreate, createLabel }: {
  onJoin: () => void;
  onCreate: () => void;
  createLabel: string;
}) {
  return (
    <div className="player-hero-actions">
      <Button type="button" className="play-action" onClick={onJoin}>
        <KeyRound aria-hidden="true" /> Join with code
      </Button>
      <Button type="button" variant="outline" onClick={onCreate}>
        <Plus aria-hidden="true" /> {createLabel}
      </Button>
    </div>
  );
}

export function PlayerStatTile({ icon: Icon, label, value, accent }: {
  icon: LucideIcon;
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div className="player-stat min-w-0 px-2 text-white sm:px-4">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white/80 sm:text-[10px] sm:tracking-[0.14em]">
        <Icon aria-hidden="true" className="h-3 w-3 shrink-0 text-amber-300 max-[359px]:hidden" />
        <span className="min-w-0 break-words">{label}</span>
      </div>
      <div className={cn("mt-0.5 break-words text-xl font-bold tabular-nums tracking-tight", accent && "text-amber-300")}>
        <span className="play-pop inline-block" key={value}>{value}</span>
      </div>
    </div>
  );
}
