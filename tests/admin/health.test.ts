import { afterEach, expect, it, vi } from "vitest";
import { checkInvalidScores, runAllHealthChecks } from "@/lib/health-checks";

const db = vi.hoisted(() => ({ from: vi.fn(), fail: false }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: db }));

function prepare() {
  db.from.mockImplementation(() => ({
    select() { return this; }, eq() { return this; }, not() { return this; },
    order() { return this; }, limit() { return this; }, in() { return this; },
    abortSignal() { return this; },
    async throwOnError() {
      if (db.fail) throw new Error("failed");
      return { data: [] };
    },
  }));
}

afterEach(() => { db.fail = false; db.from.mockReset(); });

it("checks scores with one real read", async () => {
  prepare();
  expect(await checkInvalidScores(new AbortController().signal)).toMatchObject({ passed: true });
  expect(db.from).toHaveBeenCalledTimes(1);
});

it("never counts an unavailable health check as a clean result", async () => {
  prepare();
  db.fail = true;
  const results = await runAllHealthChecks();
  expect(results).toHaveLength(7);
  expect(results.filter(r => r.passed || r.fixable)).toEqual([]);
});
