import {
  CalendarDays,
  MessageCircle,
  Newspaper,
  Users,
  Compass,
} from "lucide-react";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";

export function ClubhouseNavigation({
  chatEnabled,
  subtitle,
  onlineCount,
  connected,
}: {
  chatEnabled: boolean;
  subtitle: string;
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
      <TabsList className="club-navigation" aria-label="Community sections">
        {tabs.map(({ value, label, icon: Icon }) => (
          <TabsTrigger key={value} value={value} className="club-nav-item">
            <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="club-sidebar-about">
        <p className="text-sm font-medium">{subtitle}</p>
        <p className="club-presence">
          <span data-connected={connected} aria-hidden />
          {connected ? `${onlineCount} online` : "Presence unavailable"}
        </p>
      </div>
    </aside>
  );
}
