import { Link } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ArrowUpRight, MapPin, Activity, ChevronRight } from "lucide-react";
import { PlayerRecord } from "@/components/matches/PlayerRecord";
import { placementStatus } from "@/lib/rating/placementStatus";
import "./dashboard.css";

interface PlayerIdentityCardProps {
  userId: string | undefined;
  fullName: string | null;
  displayName: string | null;
  avatarUrl?: string | null;
  location?: string | null;
  currentRating: number | undefined;
  totalMatches: number | undefined;
  wins: number | undefined;
  losses: number | undefined;
}

export const PlayerIdentityCard = ({
  fullName,
  displayName,
  avatarUrl,
  location,
  currentRating,
  totalMatches = 0,
  wins = 0,
  losses = 0,
}: PlayerIdentityCardProps) => {
  const name = displayName || fullName || "Player";
  const initials = name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const hasRating = currentRating !== undefined && currentRating > 0;
  const placement = placementStatus(totalMatches);

  return (
    <section aria-label="Player overview" className="dashboard-player play-controls">
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-3 sm:gap-4">
          <Link to="/player/profile" aria-label="Open your profile" className="shrink-0 rounded-full focus-visible:outline-offset-4">
            <Avatar className="h-14 w-14 shadow-lg ring-2 ring-amber-300/80 sm:h-[76px] sm:w-[76px]">
              <AvatarImage src={avatarUrl || undefined} alt={name} />
              <AvatarFallback className="bg-slate-900 font-display text-lg font-bold text-amber-300 sm:text-2xl">
                {initials}
              </AvatarFallback>
            </Avatar>
          </Link>
          <div className="min-w-0">
            <h1>
              <Link to="/player/profile" className="flex max-w-full items-center gap-1 rounded-md font-display text-[22px] font-bold leading-tight tracking-tight text-white hover:text-amber-200 sm:text-3xl">
                <span className="line-clamp-2 [overflow-wrap:anywhere]">{name}</span>
                <ChevronRight className="h-4 w-4 shrink-0 text-white/70" aria-hidden />
              </Link>
            </h1>
            <Link to={location ? "/player/profile" : "/player/profile/edit?focus=location"} className="mt-1 flex w-fit max-w-full items-center gap-1 rounded-md py-1 text-xs text-white/80 hover:text-white sm:text-sm">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="truncate">{location || "Add location"}</span>
            </Link>
          </div>
        </div>

        <Link to="/player/pulse" className="mt-3 inline-flex min-h-11 flex-wrap items-center gap-x-2 rounded-xl border border-white/15 bg-black/40 px-3 py-1.5 text-amber-300 backdrop-blur-sm hover:bg-black/60">
          <Activity className="h-4 w-4" aria-hidden />
          <span className="text-[10px] font-bold uppercase tracking-widest">{placement.isPreliminary ? "Preliminary" : "PULSE rating"}</span>
          <strong className="font-display text-lg tabular-nums">{hasRating ? currentRating.toFixed(2) : "—"}</strong>
          <ArrowUpRight className="h-4 w-4" aria-hidden />
        </Link>
        {placement.isPreliminary && (
          <div className="mt-2.5 flex items-center gap-2 text-xs font-medium">
            <span>Placement · {placement.played} of {placement.total}</span>
            <div className="flex gap-1" aria-hidden>
              {Array.from({ length: placement.total }, (_, index) => (
                <span key={index} className={index < placement.played ? "h-1.5 w-3 rounded-full bg-amber-300" : "h-1.5 w-3 rounded-full bg-white/25"} />
              ))}
            </div>
          </div>
        )}
      </div>
      <Link to="/player/matches" className="group block min-w-0 rounded-2xl bg-black/35 p-3 ring-1 ring-white/15 backdrop-blur-md hover:bg-black/50 sm:p-4">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-white/90 sm:mb-3">
          Match history <ArrowUpRight aria-hidden className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
        </div>
        <PlayerRecord matches={totalMatches || 0} wins={wins || 0} losses={losses || 0} />
      </Link>
    </section>
  );
};
