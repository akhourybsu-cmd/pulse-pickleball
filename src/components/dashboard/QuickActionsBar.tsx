import { Link } from "react-router-dom";
import { ArrowUpRight, Compass, Plus, Repeat2, UserRoundPlus } from "lucide-react";
import { cn } from "@/lib/utils";

const shortcuts = [
  { label: "Round robin", accessibleLabel: "Host a Round Robin", icon: Repeat2, path: "/round-robin/create", tourTag: "host-round-robin", color: "bg-emerald-500/15 text-emerald-800 dark:text-emerald-300" },
  { label: "Find players", icon: UserRoundPlus, path: "/player/friends?connect=1", tourTag: "find-players", color: "bg-sky-500/15 text-sky-800 dark:text-sky-300" },
  { label: "Find play", icon: Compass, path: "/player/play", tourTag: "find-play", color: "bg-primary/15 text-amber-800 dark:text-amber-300" },
];

export const QuickActionsBar = () => (
  <nav aria-label="Quick actions" className="play-controls grid grid-cols-3 gap-2.5 sm:grid-cols-[1.5fr_1fr_1fr_1fr] sm:gap-3" data-tour="quick-actions">
    <Link
      to="/player/matches/new"
      data-tour="record-match"
      className="play-action dashboard-shortcut col-span-3 mb-1 flex min-h-16 items-center gap-3 rounded-2xl px-4 py-3 text-left focus-visible:outline-offset-4 sm:col-span-1 sm:mb-0.5 sm:gap-2 sm:px-3 xl:gap-3 xl:px-5"
    >
      <span className="shortcut-icon grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/10 ring-1 ring-black/10 motion-safe:transition-transform">
        <Plus className="h-6 w-6" strokeWidth={2.5} aria-hidden />
      </span>
      <span className="flex-1 font-display text-base font-bold leading-tight tracking-tight">Record Match</span>
      <ArrowUpRight className="h-5 w-5 shrink-0 sm:hidden xl:block" aria-hidden />
    </Link>
    {shortcuts.map(({ label, accessibleLabel, icon: Icon, path, tourTag, color }) => (
      <Link
        key={path}
        to={path}
        data-tour={tourTag}
        aria-label={accessibleLabel}
        className="dashboard-shortcut flex min-h-[84px] min-w-0 flex-col items-center justify-center gap-2 rounded-2xl border border-border/75 bg-card px-1 py-3 text-center text-xs font-semibold leading-tight shadow-sm hover:border-primary/55 focus-visible:outline-offset-2 sm:min-h-[96px] sm:text-sm"
      >
        <span className={cn("shortcut-icon grid h-9 w-9 place-items-center rounded-xl motion-safe:transition-transform", color)}>
          <Icon className="h-5 w-5" aria-hidden />
        </span>
        {label}
      </Link>
    ))}
  </nav>
);
