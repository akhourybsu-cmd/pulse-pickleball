import { beforeEach, describe, expect, it, vi } from "vitest";
import { confirmMatchScore } from "@/lib/confirmMatchScore";

const mock = vi.hoisted(() => ({ rpc: vi.fn(), abortSignal: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: mock }));
const signal = new AbortController().signal;
const match = {
  match_id: "match", match_date: "2026-09-01", my_team: 2 as const, team1_score: 9, team2_score: 11,
  partner_name: "Alex", opponent1_name: "Sam", opponent2_name: "Jo", court_name: "Main", is_ranked: true,
};
beforeEach(() => {
  vi.clearAllMocks();
  mock.rpc.mockReturnValue(mock);
});
describe("score confirmation", () => {
  it.each(["pending", "approved", "changed"])("returns the server outcome %s for the exact score", async data => {
    mock.abortSignal.mockResolvedValue({ data, error: null });
    expect(await confirmMatchScore(match, "viewer", true, signal)).toBe(data);
    expect(mock.rpc).toHaveBeenCalledTimes(1);
    expect(mock.rpc).toHaveBeenCalledWith("confirm_pending_match_score", {
      p_match_id: "match", p_player_id: "viewer", p_team: 2, p_team1_score: 9, p_team2_score: 11,
    });
    expect(mock.abortSignal).toHaveBeenCalledWith(signal);
  });
  it("does not claim success when a confirmation has no recorded result", async () => {
    mock.abortSignal.mockResolvedValue({ data: null, error: null });
    await expect(confirmMatchScore(match, "viewer", true, signal)).rejects.toThrow("Could not confirm");
  });
  it("uses the verification RPC for completed matches and surfaces errors", async () => {
    mock.abortSignal.mockResolvedValue({ error: new Error("Not a participant") });
    await expect(confirmMatchScore(match, "viewer", false, signal)).rejects.toThrow("Not a participant");
    expect(mock.rpc).toHaveBeenCalledWith("verify_match", { p_match_id: "match" });
  });
});
