import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Trophy } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { JoinCreateActions, PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { PlayerSegmentedControl, PlayerTabList } from "@/components/layout/PlayerSegmentedControl";

const options = [
  { value: "mine", label: "Joined", count: 120 },
  { value: "discover", label: "Discover", count: 0 },
] as const;

describe("player views", () => {
  it("renders one current view with a labelled tablist, capped counts and linked panels", () => {
    const html = renderToStaticMarkup(
      <PlayerSegmentedControl value="discover" options={options} onValueChange={vi.fn()} ariaLabel="Community views">
        <input aria-label="Find a group" />
      </PlayerSegmentedControl>,
    );
    expect(html).toContain('aria-label="Community views"');
    expect(html).toContain('aria-orientation="horizontal"');
    expect(html.match(/aria-selected="true"/g)).toHaveLength(1);
    expect(html.match(/role="tab"/g)).toHaveLength(2);
    expect(html.match(/role="tabpanel"/g)).toHaveLength(2);
    expect(html.match(/aria-label="Find a group"/g)).toHaveLength(1);
    expect(html).toContain("99+");
    expect(html).not.toContain(">0<");
    expect(html).toContain("--selected:1");
    for (const [, id] of html.matchAll(/aria-controls="([^"]+)"/g)) {
      expect(html).toContain(`id="${id}"`);
    }
  });

  it("follows the desktop league rail orientation and its current view", () => {
    const html = renderToStaticMarkup(
      <Tabs orientation="vertical" value="mine">
        <PlayerTabList value="mine" options={options} ariaLabel="Find leagues" />
        <TabsContent value="mine">My leagues</TabsContent>
        <TabsContent value="discover">Public leagues</TabsContent>
      </Tabs>,
    );
    expect(html).toContain('aria-orientation="vertical"');
    expect(html).toContain("--selected:0");
    expect(html).toContain("My leagues");
    expect(html).not.toContain("Public leagues");
  });

  it("keeps a read-only history available when the viewer has no private tabs", () => {
    const html = renderToStaticMarkup(
      <PlayerSegmentedControl value="all" options={[]} onValueChange={vi.fn()} ariaLabel="Match views">
        <section>Completed matches</section>
      </PlayerSegmentedControl>,
    );
    expect(html).toContain("Completed matches");
    expect(html).not.toContain("tablist");
  });

  it("keeps join and create actions distinct and court artwork out of the accessible title", () => {
    const html = renderToStaticMarkup(
      <PlayerPageHeader icon={Trophy} title="Leagues"
        action={<JoinCreateActions onJoin={vi.fn()} onCreate={vi.fn()} createLabel="Create league" />}
      />,
    );
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toMatch(/<h1[^>]*>Leagues<\/h1>/);
    expect(html).toMatch(/Join with code.*Create league/);
    expect(html).toContain('class="player-court" aria-hidden="true"');
  });
});
