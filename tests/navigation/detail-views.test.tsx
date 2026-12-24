import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Tabs } from "@/components/ui/tabs";
import { PlayerTabList } from "@/components/layout/PlayerSegmentedControl";
import { visiblePlayerLeagueTabs } from "@/lib/leagues/playerNavigation";
import { ClubhouseNavigation } from "@/components/community/ClubhouseNavigation";
import { CommunityIdentity } from "@/components/community/CommunityIdentity";
import { EventTabs } from "@/components/round-robin/EventTabs";
import { RoundRobinHostHero } from "@/components/round-robin/RoundRobinHostHero";

vi.mock("@/hooks/useCourtName", () => ({ useCourtName: (location: string) => location }));
vi.mock("@/lib/roundRobin/sharing", () => ({ shareRoundRobin: vi.fn() }));

describe("detail navigation", () => {
  it.each([
    { teams: false, value: "results", first: 3, row: 1, column: 0 },
    { teams: true, value: "results", first: 4, row: 0, column: 3 },
    { teams: true, value: "info", first: 4, row: 1, column: 2 },
  ])("keeps the mobile highlight aligned with $value in a $first-wide first row", ({ teams, value, first, row, column }) => {
    const options = visiblePlayerLeagueTabs(teams).map(id => ({ value: id, label: id }));
    const html = renderToStaticMarkup(
      <Tabs value={value}>
        <PlayerTabList value={value} options={options} ariaLabel="League sections" twoRowsOnMobile />
      </Tabs>,
    );
    expect(html.match(/role="tab"/g)).toHaveLength(teams ? 7 : 6);
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html).toContain(`data-first-row="${first}"`);
    expect(html).toContain(`--row:${row}`);
    expect(html).toContain(`--columns:${row ? 3 : first}`);
    expect(html).toContain(`--column:${column}`);
  });

  it("repositions the members tab when community chat is disabled", () => {
    const html = renderToStaticMarkup(
      <Tabs value="members" orientation="vertical">
        <ClubhouseNavigation activeTab="members" chatEnabled={false} onlineCount={0} connected={false} description="Private crew" />
      </Tabs>,
    );
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain("--selected:2");
    expect(html).not.toContain(">Chat<");
    expect(html).toContain("Presence unavailable");
  });

  it("retains a community's artwork and membership information", () => {
    const group = { name: "Sunset Crew", member_count: 1, cover_url: "/sunset.jpg", icon_url: null };
    const html = renderToStaticMarkup(<CommunityIdentity clubhouse group={group} onlineCount={1} />);
    expect(html).toContain('src="/sunset.jpg"');
    expect(html).not.toContain("player-court");
    expect(html).toContain("1 member");
    expect(html).toContain("1 online");
  });

  it.each([true, false])("keeps roster counts and standings aligned for playerHome=$0", playerHome => {
    const html = renderToStaticMarkup(
      <Tabs value="standings">
        <EventTabs value="standings" playerHome={playerHome} playerCount={0} />
      </Tabs>,
    );
    expect(html.match(/role="tab"/g)).toHaveLength(playerHome ? 4 : 3);
    expect(html.includes("Your court")).toBe(playerHome);
    expect(html).toContain("--selected:" + (playerHome ? 3 : 2));
    expect(html).toContain(">0<");
  });

  it("keeps host actions out of the compact round-robin player header", () => {
    const props = {
      name: "Golden hour", date: "2026-09-21", startTime: "17:30", status: "live" as const,
      ratingEligible: true, numRounds: 3, numCourts: 2, playerCount: 8, hasSchedule: true,
      inviteCode: "PULSE-QA", registrationMode: "invite_only", eventId: "123",
      location: "Sunset Park", canEditLocation: true, onUpdateLocation: vi.fn(),
    };
    const host = renderToStaticMarkup(<RoundRobinHostHero {...props} />);
    const player = renderToStaticMarkup(<RoundRobinHostHero {...props} compact />);
    expect(host).toContain("PULSE-QA");
    expect(host).toContain('aria-label="Edit location"');
    expect(player).toContain('aria-label="Event info"');
    expect(player).not.toContain("PULSE-QA");
    expect(player).not.toContain("Edit location");
  });
});
