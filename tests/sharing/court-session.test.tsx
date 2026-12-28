import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useCourtSession } from "@/hooks/useCourtSession";

const fixture = vi.hoisted(() => ({
  owner: "host", user: "host", reads: [] as string[], blocked: false,
  navigate: vi.fn(), toast: vi.fn(), remove: vi.fn(), start: vi.fn(),
  handlers: new Map<string, (payload: unknown) => void>(),
  status: vi.fn(),
}));
vi.mock("react-router-dom", () => ({ useNavigate: () => fixture.navigate }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: fixture.toast }) }));
vi.mock("@/hooks/useAuthState", () => ({
  useAuthState: () => ({ user: { id: fixture.user }, isAuthenticated: !!fixture.user, loading: false }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from(table: string) {
      fixture.reads.push(table);
      let id = "";
      return {
        select() { return this; }, in() { return this; }, order() { return this; },
        eq(name: string, value: string) { if (name === "id") id = value; return this; },
        abortSignal() { return this; },
        maybeSingle: () => fixture.blocked ? new Promise(() => {}) :
          Promise.resolve({ data: { id, created_by: fixture.owner } }),
        then(done: (data: unknown) => void) { done({ data: [] }); },
      };
    },
    channel(name: string) {
      fixture.start(name);
      return {
        on(_event: string, { table }: { table: string }, handler: (payload: unknown) => void) {
          fixture.handlers.set(table, handler);
          return this;
        },
        subscribe(callback: (value: string) => void) {
          fixture.status.mockImplementation(callback);
          callback("SUBSCRIBED");
          return this;
        },
      };
    },
    removeChannel: fixture.remove,
  },
}));
let current: ReturnType<typeof useCourtSession>;
let root: ReactTestRenderer;
const client = new QueryClient();
function Board({ id, kiosk }: { id: string; kiosk: boolean }) {
  current = useCourtSession(id, kiosk);
  return <p>{current.failed ? "Retry" : current.board?.session.id}</p>;
}
const tree = (id: string, kiosk = false) =>
  <QueryClientProvider client={client}><Board id={id} kiosk={kiosk} /></QueryClientProvider>;
async function tick(ms = 15) {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms); });
}
async function mount(kiosk = false) {
  await act(async () => { root = create(tree("one", kiosk)); });
  await tick();
}
beforeEach(() => {
  vi.useFakeTimers();
  fixture.blocked = false;
  fixture.user = "host";
  fixture.handlers.clear();
  fixture.reads.length = 0;
  vi.clearAllMocks();
});
afterEach(() => {
  act(() => root?.unmount());
  client.clear();
  vi.useRealTimers();
});
it("does not fetch a roster or open a channel for someone else's kiosk", async () => {
  fixture.user = "player";
  await mount(true);
  expect(fixture.reads).toEqual(["sessions"]);
  expect(current.denied).toBe(true);
  expect(fixture.start).not.toHaveBeenCalled();
});
it("loads once, batches changes and lets the existing channel rejoin", async () => {
  await mount();
  expect(fixture.reads).toEqual(["sessions", "check_ins", "queue_entries", "match_tickets"]);
  fixture.status("CHANNEL_ERROR");
  fixture.status("SUBSCRIBED");
  fixture.handlers.get("check_ins")!({});
  fixture.handlers.get("queue_entries")!({});
  await tick(1500);
  expect(fixture.start).toHaveBeenCalledTimes(1);
  expect(fixture.reads).toHaveLength(8);
  fixture.handlers.get("sessions")!({ new: { status: "completed" } });
  const previous = fixture.handlers.get("match_tickets")!;
  act(() => root.update(tree("two")));
  await tick();
  previous({ eventType: "INSERT", new: { team1_player1_id: "host" } });
  await tick(3100);
  expect(current.board?.session.id).toBe("two");
  expect(fixture.toast).toHaveBeenCalledTimes(1);
  expect(fixture.navigate).not.toHaveBeenCalled();
  expect(fixture.remove).toHaveBeenCalledTimes(1);
  fixture.status("CHANNEL_ERROR");
  act(() => root.unmount());
  await tick(3000);
  expect(fixture.remove).toHaveBeenCalledTimes(2);
  expect(fixture.start).toHaveBeenCalledTimes(2);
});
it("recovers from a stalled read without exposing the old court", async () => {
  await mount();
  fixture.blocked = true;
  act(() => root.update(tree("slow")));
  expect(current.board).toBeNull();
  await tick(15010);
  expect(current.failed).toBe(true);
  fixture.blocked = false;
  await act(async () => { await current.refetch(); });
  await tick();
  expect(current.board?.session.id).toBe("slow");
});
