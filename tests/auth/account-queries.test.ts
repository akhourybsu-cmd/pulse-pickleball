import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { persistDashboard, clearPersistedQueryCache } from "@/lib/queryPersist";

const local = new Map<string, string>();
const session = new Map<string, string>();
const store = (map: Map<string, string>) => ({
  getItem: (key: string) => map.get(key) ?? null,
  setItem: (key: string, value: string) => map.set(key, value),
  removeItem: (key: string) => map.delete(key),
});
const key = "pulse.rq-cache";
const client = new QueryClient();
let stop: (() => void) | undefined;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { localStorage: store(local), sessionStorage: store(session) });
});
afterEach(() => {
  stop?.();
  client.clear();
  local.clear();
  session.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("restores only this player's dashboard data across refresh", () => {
  stop = persistDashboard(client, "alex");
  client.setQueryData(["my-leagues", "alex"], ["Club"]);
  client.setQueryData(["my-leagues", "other"], ["Private"]);
  client.setQueryData(["inbox", "alex"], ["Private"]);
  vi.advanceTimersByTime(2100);
  expect(local.get(key)).not.toContain("Private");
  stop?.();
  client.clear();
  stop = persistDashboard(client, "alex");
  expect(client.getQueryData(["my-leagues", "alex"])).toEqual(["Club"]);
  stop?.();
  client.clear();
  stop = persistDashboard(client, "other");
  expect(client.getQueryCache().getAll()).toHaveLength(0);
});

it("discards scheduled writes on sign-out and respects session-only devices", () => {
  local.set("pulse_persist_session", "false");
  stop = persistDashboard(client, "alex");
  client.setQueryData(["my-leagues", "alex"], ["Club"]);
  vi.advanceTimersByTime(2100);
  expect(session.get(key)).toContain("Club");
  expect(local.has(key)).toBe(false);
  client.setQueryData(["my-leagues", "alex"], ["Private"]);
  clearPersistedQueryCache();
  vi.advanceTimersByTime(2100);
  expect(session.has(key)).toBe(false);
  expect(local.has(key)).toBe(false);
});

it("tolerates damaged and unavailable storage", () => {
  local.set(key, "broken");
  stop = persistDashboard(client, "alex");
  expect(local.has(key)).toBe(false);
  stop?.();
  vi.stubGlobal("window", { get localStorage() { throw new Error("Private"); } });
  expect(persistDashboard(client, "alex")).toBeUndefined();
});
