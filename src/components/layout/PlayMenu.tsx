import { Link, useLocation } from "react-router-dom";
import { CalendarDays, ChevronDown, ChevronRight, Compass, Repeat2, UserRoundPlus, Plus, createLucideIcon } from "lucide-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CourtArtwork } from "./CourtArtwork";

// An angled paddle with a short grip, edge guard and ball at the contact point.
export const Paddle = createLucideIcon("Paddle", [
  ["path", { d: "M7.2 13.6C5.7 11.8 5.8 9.4 7.5 7.7l4.2-4.2c1.8-1.8 4.3-1.8 6.1 0l2.7 2.7c1.8 1.8 1.8 4.3 0 6.1l-4.2 4.2c-1.7 1.7-4.1 1.8-5.9.3Z", key: "face" }],
  ["path", { d: "m7.6 14-5.2 5.2a1 1 0 0 0 0 1.4l1 1a1 1 0 0 0 1.4 0l5.2-5.2M9 6.4l8.6 8.6", key: "grip" }],
  ["circle", { cx: "19.5", cy: "20", r: "2", key: "ball" }],
]);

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
  const { pathname } = useLocation();
  const current = pathname.startsWith("/player/play/") ? "/player/play" : pathname;
  const inPlay = [...actions, ...schedule].some(item => item.to === current);
  const rows = (items: typeof actions) => items.map(({ to, label, hint, icon: Icon }) => (
    <DropdownMenuItem asChild key={to} textValue={label}>
      <Link to={to} aria-current={current === to ? "page" : undefined} className="play-menu-link" data-record={to === "/player/matches/new" || undefined}>
        <span className="play-menu-icon"><Icon aria-hidden /></span>
        <span className="min-w-0 flex-1">{label}
          {hint && <span className="mt-0.5 block text-xs font-normal leading-snug text-muted-foreground">{hint}</span>}
        </span>
        <ChevronRight aria-hidden className="h-4 w-4 text-muted-foreground" />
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
