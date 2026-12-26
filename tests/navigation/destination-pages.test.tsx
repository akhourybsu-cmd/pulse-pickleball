import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { RoundProgress, ScheduleMark } from "@/components/play/ScheduleMark";
import { useMyBookings } from "@/hooks/useMyBookings";
import { mergeBookings } from "@/lib/venues/bookings";
import MyBookings from "@/pages/player/MyBookings";

vi.mock("@/hooks/useMyBookings", () => ({ useMyBookings: vi.fn() }));
vi.mock("@/hooks/useReturnNavigation", () => ({
  useReturnNavigation: () => ({ goBack: vi.fn(), label: "Profile" }),
}));
vi.mock("@/hooks/useNavigationTrail", () => ({
  useViewState: (_key: string, initial: string) => [initial, vi.fn()],
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/venue/RentalParty", () => ({ RentalParty: () => null }));

function bookings(overrides: Partial<ReturnType<typeof useMyBookings>>) {
  vi.mocked(useMyBookings).mockReturnValue({
    upcoming: [], past: [], userId: "player", loading: false, error: null,
    refresh: vi.fn(), refreshing: false, ...overrides,
  });
  return renderToStaticMarkup(<MemoryRouter><MyBookings /></MemoryRouter>);
}

describe("My bookings", () => {
  it("offers venue discovery only for a confirmed empty schedule", () => {
    const empty = bookings({});
    expect(empty).toContain("Nothing booked");
    expect(empty).toContain("Find a venue");
    expect(bookings({ loading: true })).not.toContain("Nothing booked");
    const offline = bookings({ error: new Error("offline") });
    expect(offline).toContain('role="alert"');
    expect(offline).toContain("Try again");
    expect(offline).not.toContain("Nothing booked");
    expect(offline).not.toContain("Find a venue");
  });

  it("keeps cached court details readable but prevents cancellation after a failed refresh", () => {
    const upcoming = mergeBookings([{
      id: "court", title: "Saturday doubles", group_id: "club", event_format: "reservation",
      start_time: "2027-01-02T16:00:00Z", end_time: "2027-01-02T18:00:00Z",
    }], []);
    expect(bookings({ upcoming })).toContain("Cancel booking");
    const stale = bookings({ upcoming, error: new Error("offline") });
    expect(stale).toContain("Saturday doubles");
    expect(stale).toContain("out of date");
    expect(stale).not.toContain("Cancel booking");
  });
});

describe("Play schedule", () => {
  it("uses the player's local calendar date and reserves the court for live play", () => {
    const date = new Date(2027, 0, 2);
    const badge = renderToStaticMarkup(<ScheduleMark date={date} year />);
    expect(badge).toContain('dateTime="2027-01-02"');
    expect(badge).toContain(">2027<");
    expect(renderToStaticMarkup(<ScheduleMark date={date} live />)).toContain("schedule-court");
  });

  it("marks the active round without showing misleading or unusable progress", () => {
    const progress = renderToStaticMarkup(<RoundProgress current={2} total={6} />);
    expect(progress.match(/data-stage="(\w+)"/g)?.map((s) => s.split('"')[1]))
      .toEqual(["past", "now", "next", "next", "next", "next"]);
    for (const [current, total] of [[0, 4], [5, 4], [1, 1], [1, 21], [1.5, 4]]) {
      expect(renderToStaticMarkup(<RoundProgress current={current} total={total} />)).toBe("");
    }
  });
});
