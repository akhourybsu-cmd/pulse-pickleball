import { memo } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  Users,
  Lock,
  Eye,
  BadgeCheck,
  MapPin,
  ArrowUpRight,
  ChevronRight,
  Clock3,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { GroupWithMembership } from "@/hooks/useGroups";
import { fetchGroupPosts } from "@/hooks/useGroupPosts";
import { fetchGroupEvents } from "@/hooks/useGroupEvents";
import { CommunityBrandMark } from "./CommunityBrandMark";
import { VenueCoverImage } from "@/components/venue/VenueCoverImage";
import { normalizeHex } from "@/lib/venues/branding";
import { communityLocation } from "@/lib/community/discovery";
import type { ReturnContext } from "@/lib/navigation/returnContext";
import '@/styles/community-clubhouse.css';
const typeLabels: Record<string, string> = {
  crew: "Player crew",
  league: "League",
  open_play: "Open play",
  venue_official: "Venue community",
  tournament: "Tournament",
  club: "Pickleball club",
};
interface Props {
  group: GroupWithMembership;
  showJoinButton?: boolean;
  onJoin?: (groupId: string) => Promise<void>;
  isJoining?: boolean;
  requestPending?: boolean;
  joinDisabled?: boolean;
  returnState?: { returnContext: ReturnContext };
}
export const GroupCard = memo(function GroupCard({
  group,
  showJoinButton,
  onJoin,
  isJoining,
  requestPending,
  joinDisabled,
  returnState,
}: Props) {
  const client = useQueryClient();
  const isMember = group.membership?.status === "active";
  const verified =
    group.type === "venue_official" && group.is_venue_verified === true;
  const regular = !group.venue && !group.venue_id && group.type !== "venue_official";
  const accent = normalizeHex(group.venue?.primary_color) || "#166f63";
  const place = communityLocation(group);
  const location = [place.city, place.state].filter(Boolean).join(", ");
  const unread = group.unread_count ?? 0;
  const prefetch = () => {
    if (!isMember) return;
    void client.prefetchQuery({
      queryKey: ["group-posts", group.id],
      queryFn: () => fetchGroupPosts(group.id),
      staleTime: 30000,
    });
    void client.prefetchQuery({
      queryKey: ["group-events", group.id],
      queryFn: () => fetchGroupEvents(group.id),
      staleTime: 60000,
    });
  };
  return (
    <article
      className={cn(
        "group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-sm transition-shadow hover:shadow-md",
        regular && "rounded-[1.25rem] border-emerald-900/15 shadow-[0_8px_26px_-20px_hsl(var(--foreground)/0.4)] dark:border-emerald-200/15",
        verified && "shadow-[0_8px_24px_-18px_hsl(var(--foreground)/0.3)]",
      )}
    >
      <Link
        to={"/player/community/group/" + group.id}
        state={regular ? returnState : undefined}
        className="flex min-w-0 flex-1 flex-col rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
        onMouseEnter={prefetch}
        onFocus={prefetch}
      >
        {regular && <div className="club-directory-cover !h-[65px] !bg-[linear-gradient(125deg,#15372e,#285a46_66%,#508148)] sm:!h-[86px]">
          {group.cover_url ? <img src={group.cover_url} alt="" loading="lazy" /> : <svg viewBox="0 0 480 240" fill="none" className="club-court-lines" aria-hidden><rect x="40" y="-30" width="360" height="300" rx="150" /><rect x="100" y="15" width="240" height="210" rx="105" /><path d="M0 120h480M220-30v300" /><circle cx="395" cy="60" r="22" className="club-ball" /></svg>}
        </div>}
        {verified && (
          <div
            className="relative h-20 overflow-hidden"
            style={{ background: accent }}
          >
            <VenueCoverImage
              src={group.venue?.cover_image_url || group.cover_url}
              crop={group.venue?.cover_crop}
              fit={group.venue?.cover_image_fit}
              focalPoint={group.venue?.cover_focal_point}
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/25 to-transparent" />
            <span className="absolute bottom-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-900">
              <BadgeCheck className="h-3.5 w-3.5 text-emerald-700" />
              Verified venue
            </span>
          </div>
        )}
        <div className={cn("relative flex min-w-0 items-start gap-3 p-4", regular && "px-3.5 pb-2.5 pt-3 sm:px-4")}>
          <CommunityBrandMark
            group={group}
            className={cn("h-12 w-12 text-[48px] ring-1 ring-border/40", regular && "-mt-6 shrink-0 rounded-xl bg-card shadow-sm ring-[3px] ring-card sm:h-[3.25rem] sm:w-[3.25rem]")}
          />
          <div className="min-w-0 flex-1">
            <h3 className={cn("text-base font-semibold leading-snug text-foreground [overflow-wrap:anywhere]", regular && "font-display tracking-tight")}>
              {group.venue?.name || group.name}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {typeLabels[group.type] || "Community"}
              {isMember &&
                (group.membership?.role === "owner"
                  ? " · Owner"
                  : group.membership?.role === "moderator"
                    ? " · Moderator"
                    : " · Joined")}
            </p>
          </div>
          {regular ? <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : <ArrowUpRight
            className="mt-1 h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden
          />}
        </div>
        {(group.venue?.tagline || group.description) && (
          <div className="px-4 pb-3"><p className="text-sm leading-5 text-muted-foreground line-clamp-2">
            {group.venue?.tagline || group.description}
          </p></div>
        )}
        <div className="mt-auto flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 pb-4 text-xs text-muted-foreground">
          {location && (
            <span className="inline-flex min-w-0 items-center gap-1">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{location}</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <Users className="h-3.5 w-3.5" aria-hidden />
            {group.member_count} members
          </span>
          {group.visibility === "private" && (
            <span className="inline-flex items-center gap-1">
              <Lock className="h-3 w-3" />
              Private
            </span>
          )}
          {group.visibility === "unlisted" && (
            <span className="inline-flex items-center gap-1">
              <Eye className="h-3 w-3" />
              Unlisted
            </span>
          )}
          {unread > 0 && (
            <span
              aria-label={`${unread} unread updates`}
              className={cn("ml-auto rounded-full px-2 py-1 font-semibold",
                regular ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                  : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200")}
            >
              {unread > 99 ? "99+" : unread} new
            </span>
          )}
        </div>
      </Link>
      {showJoinButton && !isMember && requestPending && (
        <p className="flex items-center gap-2 border-t border-border/60 bg-[#527751]/10 px-4 py-3 text-sm font-medium text-foreground">
          <Clock3 className="h-4 w-4" aria-hidden /> Request pending
        </p>
      )}
      {showJoinButton && !isMember && regular && !requestPending && group.join_method === "invite_only" && (
        <p className="flex items-center gap-2 border-t border-border/60 px-4 py-3 text-sm font-medium text-muted-foreground">
          <Lock className="h-4 w-4" aria-hidden /> Invitation required
        </p>
      )}
      {showJoinButton &&
        !isMember &&
        !requestPending &&
        onJoin &&
        group.join_method !== "invite_only" && (
          <div className="border-t border-border/60 px-4 py-3">
            <Button
              size="sm"
              variant="outline"
              className={cn("min-h-10 w-full rounded-xl", regular && "min-h-11 border-emerald-900/20 bg-emerald-50/60 text-emerald-950 hover:bg-emerald-100 hover:text-emerald-950 dark:border-emerald-300/20 dark:bg-emerald-500/10 dark:text-emerald-100 dark:hover:bg-emerald-500/20")}
              disabled={isJoining || joinDisabled}
              onClick={() => void onJoin(group.id)}
            >
              {isJoining
                ? "Joining…"
                : group.join_method === "request_to_join"
                  ? "Request to join"
                  : "Join community"}
            </Button>
          </div>
        )}
    </article>
  );
});
