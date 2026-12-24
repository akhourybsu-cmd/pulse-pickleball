import { useRef } from "react";
import { useNavigationTrail } from "@/hooks/useNavigationTrail";
import { useLocation, useNavigate } from "react-router-dom";
import { MessageCircle, Users } from "lucide-react";
import Friends from "./Friends";
import { SocialInbox } from "@/components/social/SocialInbox";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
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
  const { lists } = useNavigationTrail();
  const destinations = useRef({
    chats: lists.get('/player/messages') ?? '/player/social',
    friends: lists.get('/player/friends') ?? '/player/friends',
  });
  destinations.current[view] = location.pathname + location.search;

  return (
    <div className="player-page">
      <PlayerPageHeader icon={MessageCircle} title="Social" />
      <PlayerSegmentedControl
        value={view}
        onValueChange={(next) => navigate(destinations.current[next])}
        options={[
          { value: "chats", label: "Chats", icon: MessageCircle },
          { value: "friends", label: "Friends", icon: Users, count: pendingRequests.length, accentCount: true },
        ]}
        ariaLabel="Social views"
        className="sm:max-w-sm"
      >
        {view === "chats" ? <SocialInbox /> : <Friends embedded />}
      </PlayerSegmentedControl>
    </div>
  );
}
