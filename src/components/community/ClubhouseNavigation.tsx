import {
  CalendarDays,
  MessageCircle,
  Newspaper,
  Users,
  Compass,
} from "lucide-react";
import { PlayerTabList } from "@/components/layout/PlayerSegmentedControl";

export function ClubhouseNavigation({
  activeTab,
  chatEnabled,
  description,
  onlineCount,
  connected,
}: {
  activeTab: string;
  chatEnabled: boolean;
  description?: string | null;
  onlineCount: number;
  connected: boolean;
}) {
  const tabs = [
    { value: "feed", label: "Updates", icon: Newspaper },
    { value: "schedule", label: "Events", icon: CalendarDays },
    { value: "chat", label: "Chat", icon: MessageCircle },
    { value: "members", label: "Members", icon: Users },
    { value: "more", label: "About", icon: Compass },
  ].filter(({ value }) => value !== "chat" || chatEnabled);
  return (
    <aside className="club-sidebar">
      <PlayerTabList
        value={activeTab}
        options={tabs}
        className="detail-tabs club-navigation"
        ariaLabel="Community sections"
      />
      <div className="club-sidebar-about">
        {description && <p className="line-clamp-4 text-sm leading-relaxed [overflow-wrap:anywhere]">{description}</p>}
        <p className="club-presence">
          <span data-connected={connected} aria-hidden />
          {connected ? `${onlineCount} online` : "Presence unavailable"}
        </p>
      </div>
    </aside>
  );
}
