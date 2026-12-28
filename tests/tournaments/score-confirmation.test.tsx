import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerScoreEntry } from "@/components/tournament/scoring/PlayerScoreEntry";

const mocks = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn(), update: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));

const initial = {
  id: "match", team1_id: "a", team2_id: "b", team1_score: 11, team2_score: 9,
  status: "in_progress", player_score_submitted_by: "player",
  player_score_submitted_at: "2026-12-01T12:00:00.000Z",
  opponent_confirmed: null as boolean | null, auto_confirmed: false,
};
let stored = { ...initial };
const onComplete = vi.fn();
let view: ReactTestRenderer;

beforeEach(async () => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(Date.parse(initial.player_score_submitted_at) + 59_500);
  stored = { ...initial };
  mocks.from.mockImplementation((table: string) => {
    if (table === "tournaments_teams") return {
      select: () => ({ in: async () => ({ data: [
        { id: "a", player1_id: "player", team_name: "A" },
        { id: "b", player1_id: "opponent", team_name: "B" },
      ] }) }),
    };
    const filters = new Map<keyof typeof stored, unknown>();
    const query = {
      select: () => query,
      update: (patch: Partial<typeof stored>) => { mocks.update(patch); return query; },
      eq: (key: keyof typeof stored, value: unknown) => { filters.set(key, value); return query; },
      is: (key: keyof typeof stored, value: null) => query.eq(key, value),
      single: async () => ({ data: { ...stored }, error: null }),
      maybeSingle: async () => ({
        data: [...filters].every(([key, value]) => stored[key] === value) ? { id: stored.id } : null,
        error: null,
      }),
    };
    return query;
  });
  await act(async () => {
    view = create(<PlayerScoreEntry matchId="match" currentUserId="player" autoConfirmMinutes={1} onComplete={onComplete} />);
  });
});
afterEach(() => {
  act(() => view.unmount());
  vi.useRealTimers();
});

describe("tournament score timer", () => {
  it("waits for the deadline, then confirms only once", async () => {
    expect(mocks.update).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(mocks.update).toHaveBeenCalledWith({ status: "completed", opponent_confirmed: true, auto_confirmed: true });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it.each([
    { opponent_confirmed: false },
    { player_score_submitted_at: "2026-12-01T12:00:45.000Z" },
  ])("keeps a concurrent change to %o", async (change) => {
    Object.assign(stored, change);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(mocks.update).toHaveBeenCalledTimes(1);
    expect(onComplete).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("cancels the timer when leaving before expiry", async () => {
    act(() => view.unmount());
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
