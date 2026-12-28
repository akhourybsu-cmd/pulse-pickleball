import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { usePlayerSearch } from "@/components/round-robin/usePlayerSearch";

const search = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from() {
    let filter = "";
    return {
      select() { return this; },
      or(value: string) { filter = value; return this; },
      limit() { return this; },
      abortSignal(signal: AbortSignal) { return search(filter, signal); },
    };
  } },
}));

let result: ReturnType<typeof usePlayerSearch>;
let root: ReactTestRenderer;
const client = new QueryClient();
const lookup = (term: string) => <QueryClientProvider client={client}><View term={term} /></QueryClientProvider>;
function View({ term }: { term: string }) {
  result = usePlayerSearch(term, new Set(["already-playing"]));
  return null;
}
async function tick(ms: number) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}

afterEach(() => {
  act(() => root?.unmount());
  client.clear();
  vi.useRealTimers();
  search.mockReset();
});

it("drops prior results immediately, cancels slow reads and never offers existing players", async () => {
  vi.useFakeTimers();
  let finish!: (data: unknown) => void;
  const harper = { id: "harper", display_name: "Harper Green" };
  search.mockResolvedValueOnce({ data: [harper, { id: "already-playing", full_name: "Harper Hill" }] })
    .mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ data: [{ id: "alex", display_name: "Alex Lee" }] });
  await act(async () => { root = create(lookup("Harper")); });
  await tick(10);
  expect(result.players).toEqual([harper]);
  act(() => root.update(lookup("Sam")));
  expect(result.players).toEqual([]);
  await tick(200);
  expect(search).toHaveBeenCalledTimes(1);
  await tick(60);
  act(() => root.update(lookup("Lee, Alex")));
  expect(search.mock.calls[1][1].aborted).toBe(true);
  await tick(260);
  await tick(5);
  expect(search.mock.calls[2][0]).toContain('ilike."%Lee, Alex%"');
  finish({ data: [{ id: "sam", display_name: "Sam Lee" }] });
  await tick(5);
  expect(result.players.map(p => p.id)).toEqual(["alex"]);
  act(() => root.update(lookup(" ")));
  expect(result.players).toEqual([]);
  expect(search).toHaveBeenCalledTimes(3);
});

it("distinguishes a failed search from an empty result and retries the current name", async () => {
  vi.useFakeTimers();
  search.mockResolvedValueOnce({ error: new Error("Temporary failure") }).mockResolvedValueOnce({ data: [] });
  await act(async () => { root = create(lookup("Jo")); });
  await tick(10);
  expect(result.failed).toBe(true);
  await act(async () => { await result.retry(); });
  await tick(10);
  expect(result.failed).toBe(false);
  expect(result.message).toContain("No matching players");
});
