import { useId, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The icon is printed on the paddle so each destination can carry its own mark. */
export function PaddleArtwork({ icon: Icon }: { icon?: LucideIcon }) {
  const id = useId();
  return (
    <svg className="paddle-art" viewBox="0 0 192 108" aria-hidden="true" focusable="false" fill="none">
      <defs>
        <linearGradient id={id + "blade"} x2="1" y2="1">
          <stop stopColor="#2e697c" /><stop offset=".5" stopColor="#1d425e" /><stop offset="1" stopColor="#102535" />
        </linearGradient>
        <radialGradient id={id + "ball"} cx=".32" cy=".25" r=".77">
          <stop stopColor="#fff595" /><stop offset=".6" stopColor="#ffdb52" /><stop offset="1" stopColor="#eba624" />
        </radialGradient>
      </defs>
      <g stroke="currentColor" strokeLinecap="round">
        <path d="M8 86h176M26 72h140M22 86l38-46h72l38 46M54 72l26-32m58 32-26-32M44 59h104" opacity=".17" />
        <path d="M20 62Q52 3 120 21q27 8 31 40" strokeDasharray="3 6" opacity=".5" strokeWidth="1.6" />
      </g>
      <ellipse cx="91" cy="91" rx="66" ry="5" fill="#122336" fillOpacity=".13" />
      <g transform="translate(87 43) rotate(38)">
        <rect x="-6.5" y="27" width="13" height="39" rx="3.5" fill="#152c3d" stroke="#487183" />
        <path d="M-6 43l12-5m-12 12 12-5m-12 12 12-5m-12 12 12-5" stroke="#507181" strokeWidth="2" />
        <path d="M-6 64H6" stroke="#ffcb53" strokeWidth="4" strokeLinecap="round" />
        <path d="M-11-34h22q16 0 16 16V9c0 13-13 19-20 27H-7c-7-8-20-14-20-27v-27q0-16 16-16Z"
          fill={`url(#${id}blade)`} stroke="#102333" strokeWidth="3.5" />
        <path d="M-24 9v-27q0-13 13-13h22q13 0 13 13V9" stroke="#8ed2cd" strokeWidth="1.4" />
        <path d="M-22 16l38-15m-33 20 40-16" stroke="#67d0c2" opacity=".32" strokeWidth="2" />
        <path d="M-6 35H6" stroke="#ffce5d" strokeWidth="5" strokeLinecap="round" />
        <g transform="rotate(-38)" color="#ffe39b">
          {Icon ? <Icon x="-11" y="-14" size={22} strokeWidth={2} /> :
            <path d="M-16 0h8l4-7 6 14 4-7h10" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" />}
        </g>
      </g>
      <g transform="translate(132 72)">
        <g className="paddle-art-ball">
          <circle r="19" fill={`url(#${id}ball)`} stroke="#c88313" strokeWidth="1" />
          <path d="M-13-9q4-6 11-7" stroke="#fffbc8" strokeWidth="2" strokeLinecap="round" />
          <g fill="#a7660e">
            <circle cx="-6" cy="-5" r="3.1" /><circle cx="6" cy="-8" r="3" /><circle cx="2" cy="4" r="3.2" />
            <ellipse cx="-10" cy="7" rx="2.4" ry="3.1" transform="rotate(-25 -10 7)" />
            <ellipse cx="13" cy="2" rx="2" ry="3" /><ellipse cx="6" cy="13" rx="2.7" ry="1.7" />
            <ellipse cx="-15" cy="-2" rx="1.3" ry="2.6" />
          </g>
        </g>
      </g>
      <path d="M145 43l4-10m4 15 9-7" stroke="#e2a52c" strokeLinecap="round" strokeWidth="3.5" />
    </svg>
  );
}

interface Props {
  title: string;
  description: ReactNode;
  icon?: LucideIcon;
  action?: ReactNode;
  compact?: boolean;
}

export function PlayerEmptyState({ title, description, icon, action, compact }: Props) {
  return (
    <div className={cn("player-empty play-controls", compact && "player-empty--compact")}>
      <PaddleArtwork icon={icon} />
      <h3 className="font-display text-lg font-bold leading-tight tracking-tight text-foreground">{title}</h3>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-muted-foreground">{description}</p>
      {action && <div className="mt-4 flex max-w-full flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}
