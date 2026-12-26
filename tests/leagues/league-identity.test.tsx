import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LeagueDetailBanner } from "@/components/leagues/LeagueIdentity";
import { leagueBrandStyle, leagueIdentity, LEAGUE_PALETTES } from "@/lib/leagues/branding";
import { LEAGUE_TYPE_META } from "@/lib/leagues/typeMeta";
import { contrastInk, contrastRatio } from "@/lib/venues/palette";

const league = { id: "club-1", name: "Harbor · Ladder", league_type: "ladder" } as const;

describe("league identity", () => {
  it("keeps generated colors stable across surfaces, renames and new uploads", () => {
    const original = leagueIdentity(league);
    const renamed = { ...league, name: "Harbor Winter Ladder", branding: { logo_url: "/harbor.png" } };
    expect(leagueIdentity(renamed)).toEqual({ ...original, ...renamed.branding });
    expect(leagueIdentity({ ...league, id: "club-2" })).not.toEqual(original);
    expect(leagueIdentity({ id: league.id, branding: {} })).toEqual(original);
    expect(renamed.branding).toEqual({ logo_url: "/harbor.png" });
    expect(Object.keys(original).sort()).toEqual(["accent_color", "primary_color", "secondary_color"]);
  });

  it("preserves uploaded assets, edits and legacy partial colors without passing through invalid CSS", () => {
    const branding = {
      primary_color: "#09F", secondary_color: "url(overlay)", logo_url: "/badge.png",
      logo_shape: "circle", logo_fit: "contain", cover_url: "/court.jpg",
      cover_crop: { x: 32, y: 51, zoom: 1.1 },
    } as const;
    expect(leagueIdentity({ id: league.id, branding })).toEqual({
      ...branding, primary_color: "#0099ff", secondary_color: "#203b31", accent_color: "#0099ff",
    });
    expect(leagueIdentity({ id: league.id, branding: { primary_color: "url(overlay)" } })).toEqual(leagueIdentity(league));
    const named = LEAGUE_PALETTES[0];
    expect(leagueIdentity({ id: league.id, branding: named })).toMatchObject(named);
  });

  it("keeps every automatic combination readable in both themes", () => {
    const combinations = new Set<string>();
    for (let i = 0; i < 25; i++) {
      const colors = leagueIdentity({ id: "league-" + String.fromCharCode(65 + i) });
      combinations.add(JSON.stringify(colors));
      for (const dark of [false, true]) {
        const vars = leagueBrandStyle(colors, dark);
        const action = vars["--lg-accent-gold"];
        expect(contrastRatio(action, dark ? "#24272c" : "#eeeae1")).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(action, contrastInk(action))).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(vars["--league-header"], vars["--league-brand-accent"])).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(combinations.size).toBe(25);
  });

  it("shows the format in text and uses distinct artwork on all five courts", () => {
    const courts = new Set<string>();
    for (const { key, label } of Object.values(LEAGUE_TYPE_META)) {
      const html = renderToStaticMarkup(<LeagueDetailBanner league={{ ...league, league_type: key }} />);
      expect(html).toContain(label);
      expect(html).toContain(">HL</span>");
      expect(html).toContain(">Harbor · Ladder</h1>");
      courts.add(html.match(/class="league-court".*?<path d="([^"]+)"/)?.[1] ?? "");
    }
    expect(courts.has("")).toBe(false);
    expect(courts.size).toBe(5);
  });

  it("uses real cover and logo settings on invitations, previews and tickets without truncating the name", () => {
    const branded = {
      ...league, name: "Thursday Night Pickleball Championship Series • Eastern Division",
      branding: { logo_url: "/logo.png", cover_url: "/cover.jpg", logo_fit: "contain" as const },
    };
    for (const variant of ["invitation", "preview", "ticket", "page"] as const) {
      const html = renderToStaticMarkup(<LeagueDetailBanner league={branded} variant={variant} />);
      expect(html).toContain("league-face--long");
      expect(html).toContain(branded.name + "</h");
      expect(html).toContain('src="/cover.jpg"');
      expect(html).toContain('src="/logo.png"');
      expect(html).toContain("object-fit:contain");
    }
  });
});
