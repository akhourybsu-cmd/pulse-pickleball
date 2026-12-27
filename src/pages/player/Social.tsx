import { useRef, useState } from "react";
import { useNavigationTrail } from "@/hooks/useNavigationTrail";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MessageFriendPickerSheet } from "@/components/messaging/MessageFriendPickerSheet";
import { MessageCircle, MessagesSquare, Plus, Users } from "lucide-react";
import Friends from "./Friends";
import { SocialInbox } from "@/components/social/SocialInbox";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { useFriends } from "@/hooks/useFriends";

export default function Social() {
  const location = useLocation();
  const navigate = useNavigate();
  const { pendingRequests } = useFriends();
  const [composing, setComposing] = useState(false);
  const createRef = useRef<HTMLButtonElement>(null);
  const view = location.pathname.startsWith("/player/friends") ? "friends"
    : new URLSearchParams(location.search).get("filter") === "circles" ? "circles" : "chats";
  const { lists } = useNavigationTrail();
  const inbox = lists.get('/player/messages') ?? '/player/social';
  const lastCircles = new URLSearchParams(inbox.split('?')[1]).get('filter') === 'circles';
  const destinations = useRef({
    chats: lastCircles ? '/player/social' : inbox,
    circles: lastCircles ? inbox : '/player/social?filter=circles',
    friends: lists.get('/player/friends') ?? '/player/friends',
  });
  destinations.current[view] = location.pathname + location.search;

  return (
    <div className="player-page">
      <PlayerPageHeader icon={MessageCircle} title="Social" action={
        <Button ref={createRef} className="play-action min-h-11 gap-1.5 rounded-full px-3.5" onClick={() => setComposing(true)}>
          <Plus className="h-4 w-4" aria-hidden />New circle
        </Button>
      } />
      <MessageFriendPickerSheet open={composing} onOpenChange={setComposing} returnFocusRef={createRef} mode="circle" />
      <PlayerSegmentedControl
        value={view}
        onValueChange={(next) => navigate(destinations.current[next])}
        options={[
          { value: "chats", label: "Chats", icon: MessageCircle },
          { value: "circles", label: "Circles", icon: MessagesSquare },
          { value: "friends", label: "Friends", icon: Users, count: pendingRequests.length, accentCount: true },
        ]}
        ariaLabel="Social views"
        className="sm:max-w-lg"
      >
        {view === "friends" ? <Friends embedded /> : <SocialInbox />}
      </PlayerSegmentedControl>
    </div>
  );
}
