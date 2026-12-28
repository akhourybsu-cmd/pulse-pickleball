import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { useRecentCoPlayers } from "@/hooks/useRecentCoPlayers";

const fixture = vi.hoisted(() => ({ id: "one", fail: false, getUser: vi.fn(), reads: [] as string[] }));
vi.mock("@/hooks/useAuthState", () => ({
  useAuthState: () => ({ user: { id: fixture.id }, isAuthenticated: true }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser: fixture.getUser },
    from(table: string) {
      fixture.reads.push(table);
      const account = fixture.id;
      const data = {
        round_robin_events: [{ id: account, created_at: "2026-10-01" }],
        round_robin_players: [{ event_id: account, player_id: account + "-partner" }],
        profiles_public: [{ id: account + "-partner" }],
      }[table];
      return {
        select() { return this; }, order() { return this; }, eq() { return this; },
        limit() { return this; }, in() { return this; }, not() { return this; },
        abortSignal() { return this; },
        then(resolve: (result: unknown) => void) {
          resolve(fixture.fail ? { error: new Error("Request failed") } : { data });
        },
      };
    },
  },
}));

let root: ReactTestRenderer;
let result: ReturnType<typeof useRecentCoPlayers>;
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Recent() {
  result = useRecentCoPlayers();
  return <p>{result.isError ? "Retry" : result.data?.[0]?.id}</p>;
}
const tree = () => <QueryClientProvider client={client}><Recent /></QueryClientProvider>;
async function open() {
  vi.useFakeTimers();
  fixture.id = "one";
  fixture.getUser.mockImplementation(async () => ({ data: { user: { id: fixture.id } } }));
  await act(async () => { root = create(tree()); });
  await act(async () => { await vi.advanceTimersByTimeAsync(20); });
}
afterEach(() => {
  act(() => root.unmount());
  client.clear();
  fixture.reads.length = 0;
  fixture.fail = false;
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("switches recent players without a sign-out or a second identity request", async () => {
  await open();
  expect(result.data?.[0].id).toBe("one-partner");
  fixture.id = "two";
  act(() => root.update(tree()));
  expect(result.data).toBeUndefined();
  await act(async () => { await vi.advanceTimersByTimeAsync(20); });
  expect(result.data?.[0].id).toBe("two-partner");
  expect(fixture.getUser).not.toHaveBeenCalled();
  expect(fixture.reads).toHaveLength(6);
});

it("exposes a failed lookup and retries without caching an empty roster", async () => {
  fixture.fail = true;
  await open();
  expect(result.isError).toBe(true);
  fixture.fail = false;
  await act(async () => { await result.refetch(); });
  await act(async () => { await vi.advanceTimersByTimeAsync(20); });
  expect(result.data?.[0].id).toBe("one-partner");
});
