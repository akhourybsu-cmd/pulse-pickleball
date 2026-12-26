import { describe, expect, it, vi } from "vitest";
import { eventPrice, eventTimeRange, groupRegistrations, playEventPath, registrationPhase, roundRobinStart } from "@/lib/playSchedule";
import { discoveryRangeEnd } from "@/hooks/useDiscoverEvents";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

const now = new Date(2026, 0, 31, 12);
const game = (hour: number, status = "confirmed", eventStatus = "published") => ({
  status, event: { status: eventStatus, start_time: new Date(2026, 0, 31, hour).toISOString(), end_time: null as string | null },
});

describe("Play and My Events", () => {
  it("preserves local round robin times and dates", () => {
    expect(roundRobinStart({ date: "2026-01-31", start_time: "23:30:00" })).toEqual(new Date(2026, 0, 31, 23, 30));
    expect(roundRobinStart({ date: "2026-01-31" })).toEqual(new Date(2026, 0, 31));
  });
  it("keeps live games on the schedule and shows cancellations exactly once", () => {
    const live = game(11), waiting = game(16, "waitlisted"), later = game(19);
    const missed = game(2, "no_show"), cancelled = game(8, "cancelled"), calledOff = game(18, "confirmed", "cancelled");
    const gone = { status: "confirmed", event: null };
    expect(groupRegistrations([later, missed, cancelled, waiting, live, calledOff, gone], now)).toEqual({
      upcoming: [live, waiting, later], cancelled: [cancelled, calledOff], past: [missed], unavailable: [gone],
    });
    expect(registrationPhase(live, now)).toBe("live");
    expect(eventTimeRange(live.event)).toBe("11:00 AM");
    expect(registrationPhase(live, new Date(2026, 1, 1))).toBe("past");
  });
  it("does not drop a game between its start and end time", () => {
    const registration = game(11);
    registration.event.end_time = new Date(2026, 0, 31, 13).toISOString();
    expect(registrationPhase(registration, now)).toBe("live");
    expect(registrationPhase(registration, new Date(2026, 0, 31, 13))).toBe("past");
    expect(eventTimeRange(registration.event)).toBe("11:00 AM – 1:00 PM");
  });
  it("uses the listing's own ID unless there is an explicit original event", () => {
    expect(playEventPath({ id: "play" })).toBe("/player/play/event/play");
    expect(playEventPath({ id: "play", legacy_table: "round_robin_events", legacy_id: "rr" })).toBe("/round-robin/rr");
    expect(playEventPath({ id: "play", legacy_table: "events", legacy_id: "e" })).toBe("/events/e");
    expect(playEventPath({ id: "play", legacy_table: "anything", legacy_id: "e" })).toBe("/player/play/event/play");
    expect(eventPrice({ price: 12.5 })).toBe("$12.50");
    expect(eventPrice({ price: 0, price_label: "Members only" })).toBe("Members only");
  });
  it("ends the month on the right day even before a shorter month", () => {
    expect(discoveryRangeEnd("this_month", now)).toEqual(new Date(2026, 0, 31, 23, 59, 59, 999));
    expect(discoveryRangeEnd("this_month", new Date(2028, 1, 2))).toEqual(new Date(2028, 1, 29, 23, 59, 59, 999));
    expect(discoveryRangeEnd("all", now)).toBeNull();
    expect(now.getHours()).toBe(12);
  });
});
