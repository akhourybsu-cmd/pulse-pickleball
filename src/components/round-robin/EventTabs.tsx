import { CalendarDays, Trophy, Users, Activity } from "lucide-react";
import { PlayerTabList } from "@/components/layout/PlayerSegmentedControl";
import "./event.css";

export function EventTabs({ value, playerCount, playerHome = false }: {
  value: string;
  playerCount?: number;
  playerHome?: boolean;
}) {
  return (
    <PlayerTabList
      value={value}
      ariaLabel="Event views"
      className="detail-tabs rr-event-tabs"
      options={[
        ...(playerHome ? [{ value: "court", label: "Your court", icon: Activity }] : []),
        { value: "schedule", label: "Schedule", icon: CalendarDays },
        { value: "players", label: "Players", icon: Users, count: playerCount, showZero: true },
        { value: "standings", label: "Standings", icon: Trophy },
      ]}
    />
  );
}
