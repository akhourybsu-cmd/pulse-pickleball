import type { ReactNode } from "react";
import { KeyRound, Plus, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface PlayerPageHeaderProps {
  title: string;
  icon?: LucideIcon;
  avatar?: ReactNode;
  subtitle?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
}

/** A single court and ball, clipped to the title band even on tall scoreboards. */
function CourtArtwork() {
  return (
    <svg className="player-court" aria-hidden="true" focusable="false" viewBox="0 0 340 108" fill="none">
      <g transform="translate(213 50) rotate(-24)">
        <rect x="-154" y="-70" width="308" height="140" fill="#367dc2" fillOpacity=".23" />
        <path d="M-49-70H49V70H-49Z" fill="#66d6cb" fillOpacity=".17" />
        <path d="M-154-70H154V70H-154Z M-49-70V70 M49-70V70 M-154 0H-49 M49 0H154"
          stroke="white" strokeOpacity=".32" strokeWidth="2" />
        <path d="M0-80V80" stroke="#102134" strokeWidth="8" />
        <path d="M-3-80V80" stroke="white" strokeOpacity=".55" strokeWidth="2" />
      </g>
      <g className="player-court-shot">
        <path d="M114 98Q190 -28 248 64Q268 30 295 44" stroke="#ffe5a1" strokeWidth="2"
          strokeLinecap="round" strokeDasharray="4 7" opacity=".76" />
        <g transform="translate(301 46)">
          <g className="player-court-ball">
            <circle r="15" fill="#df931e" />
            <circle cx="-.6" cy="-1.4" r="14" fill="#ffdb55" />
            <path d="M-12-5Q-7-15 4-13" stroke="#fff6c1" strokeWidth="2" strokeLinecap="round" />
            <g fill="#9c6113">
              <circle cx="-3" cy="-3" r="2.6" />
              <circle cx="6" cy="1" r="2.4" />
              <circle cx="-4" cy="7" r="2.4" />
              <ellipse cx="-11" cy="0" rx="1.3" ry="2.5" />
              <ellipse cx="3" cy="-10" rx="2.5" ry="1.5" transform="rotate(24 3 -10)" />
              <ellipse cx="6" cy="10" rx="2.5" ry="1.3" transform="rotate(-28 6 10)" />
              <ellipse cx="12" cy="-4" rx="1" ry="2.3" transform="rotate(-24 12 -4)" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  );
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
    <div className="min-w-0 rounded-xl border border-white/15 bg-black/25 px-2 py-2 text-white sm:px-3">
      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white/80 sm:text-[10px] sm:tracking-[0.14em]">
        <Icon aria-hidden="true" className="h-3 w-3 shrink-0 text-amber-300 max-[359px]:hidden" />
        <span className="min-w-0 break-words">{label}</span>
      </div>
      <div className={cn("mt-0.5 break-words text-base font-bold tabular-nums tracking-tight", accent && "text-amber-300")}>
        <span className="play-pop inline-block" key={value}>{value}</span>
      </div>
    </div>
  );
}
