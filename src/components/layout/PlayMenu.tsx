import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Check, ChevronDown, ChevronRight, Compass, Repeat2, UserRoundPlus, Plus } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CourtArtwork } from "./CourtArtwork";
import { Paddle } from "./Paddle";

const actions = [
  { to: "/player/matches/new", label: "Record a match", icon: Paddle },
  { to: "/player/play", label: "Find play", hint: "Browse events or join with a code", icon: Compass },
  { to: "/player/friends?connect=1", label: "Find players", icon: UserRoundPlus },
  { to: "/round-robin/create", label: "Host a round robin", icon: Plus },
];
const schedule = [
  { to: "/player/round-robins", label: "My round robins", icon: Repeat2 },
  { to: "/player/my-events", label: "My events", icon: CalendarDays },
];

/** Quick access without adding a seventh tab or replacing the user's saved tab destinations. */
export function PlayMenu() {
  const { pathname, search } = useLocation();
  const path = pathname.replace(/\/+$/, "");
  const findingPlayers = (path === "/player/friends" || path === "/player/social") &&
    new URLSearchParams(search).get("connect") === "1";
  const viewingEvent = path === "/round-robin" || (path.startsWith("/round-robin/") && path !== "/round-robin/create")
    || /^\/player\/community\/group\/[^/]+\/competitions\/round-robins\//.test(path);
  const current = findingPlayers ? "/player/friends?connect=1"
    : viewingEvent ? "/player/round-robins"
    : path.startsWith("/player/play/") ? "/player/play" : path;
  const inPlay = [...actions, ...schedule].some(item => item.to === current);
  const rows = (items: typeof actions) => items.map(({ to, label, hint, icon: Icon }) => (
    <DropdownMenuItem asChild key={to} textValue={label}>
      <Link to={to} aria-current={current === to ? "page" : undefined} className="play-menu-link" data-record={to === "/player/matches/new" || undefined}>
        <span className="play-menu-icon"><Icon aria-hidden /></span>
        <span className="min-w-0 flex-1">{label}
          {hint && <span className="mt-0.5 block text-xs font-normal leading-snug text-muted-foreground">{hint}</span>}
        </span>
        {current === to ? <Check aria-hidden className="h-4 w-4" strokeWidth={3} />
          : <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />}
      </Link>
    </DropdownMenuItem>
  ));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="play-menu-trigger" aria-label="Play menu" data-current={inPlay || undefined}>
        <Paddle aria-hidden />
        Play
        <ChevronDown aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="play-menu" aria-label="Play pickleball" sideOffset={8}>
        <DropdownMenuLabel className="play-menu-heading">
          <CourtArtwork />
          Play pickleball
        </DropdownMenuLabel>
        <DropdownMenuGroup aria-label="Play">{rows(actions)}</DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuLabel className="menu-caption">My schedule</DropdownMenuLabel>
        <DropdownMenuGroup aria-label="My schedule">{rows(schedule)}</DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
