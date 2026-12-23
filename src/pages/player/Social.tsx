import { useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MessageCircle, Users } from "lucide-react";
import Friends from "./Friends";
import { SocialInbox } from "@/components/social/SocialInbox";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { useFriends } from "@/hooks/useFriends";

/**
 * Unified Social hub. One destination for Chats (direct + group) and Friends,
 * so a player can move between conversations and their network in one place.
 *
 * The two views render the existing surfaces in `embedded` mode (standalone
 * hero headers suppressed) — one source of truth per surface, no duplicated
 * logic. Active view is derived from the path (/player/friends → Friends;
 * everything else → Chats), so old links keep working and the Friends
 * sub-tab deep-link is untouched.
 */
export default function Social() {
  const location = useLocation();
  const navigate = useNavigate();
  const { pendingRequests } = useFriends();
  const view: "chats" | "friends" =
    location.pathname.startsWith("/player/friends") ? "friends" : "chats";
  const destinations = useRef({ chats: '/player/social', friends: '/player/friends' });
  destinations.current[view] = location.pathname + location.search;

  return (
    <div className="mx-auto flex w-full max-w-[1240px] min-w-0 flex-col gap-4 px-4 pb-8 pt-5 sm:gap-5 sm:px-6 lg:px-8 lg:pt-7">
      <header className="play-controls flex flex-col gap-3 rounded-[1.5rem] border border-border/70 bg-card bg-[linear-gradient(115deg,hsl(var(--primary)/0.13),transparent_58%)] px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6 sm:py-5">
        <h1 className="border-l-[3px] border-primary pl-3 font-display text-[30px] font-bold leading-none tracking-[-0.055em] sm:pl-4 sm:text-[36px]">Social</h1>
        <PlayerSegmentedControl
          value={view}
          onValueChange={(next) => navigate(destinations.current[next])}
          options={[
            { value: "chats", label: "Chats", icon: MessageCircle },
            { value: "friends", label: "Friends", icon: Users, count: pendingRequests.length, accentCount: true },
          ]}
          ariaLabel="Social views"
          layoutId="social-seg-active"
          className="bg-background/50 sm:w-72"
        />
      </header>

      {view === "chats" ? <SocialInbox /> : <Friends embedded />}
    </div>
  );
}
