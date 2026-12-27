import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CityAutocomplete } from "@/components/match-wizard/CityAutocomplete";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
const boston = { label: "Boston, MA", primary: "Boston", secondary: "MA", placeId: "bos" };
const select = vi.fn();
const busy = vi.fn();
let client: QueryClient;
let view: ReactTestRenderer;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  invoke.mockReset();
  client = new QueryClient();
  act(() => {
    view = create(
      <QueryClientProvider client={client}>
        <CityAutocomplete onSelect={select} onResolvingChange={busy} />
      </QueryClientProvider>,
    );
  });
});

afterEach(() => {
  act(() => view.unmount());
  client.clear();
  vi.useRealTimers();
});

const options = () => view.root.findAllByProps({ role: "option" });
const type = (value: string) => act(() => {
  view.root.findByType("input").props.onChange({ target: { value } });
});
async function waitForSearch() {
  // Let the debounce render, then flush React Query's observer notification.
  await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  await act(async () => { await vi.advanceTimersByTimeAsync(5); });
}

it("hides earlier cities immediately and distinguishes failed searches from no matches", async () => {
  invoke.mockResolvedValueOnce({ data: { suggestions: [boston] } });
  type("Bos");
  await waitForSearch();
  expect(options()).toHaveLength(1);
  type("New");
  expect(options()).toHaveLength(0);
  invoke.mockResolvedValueOnce({ error: new Error("Disconnected") });
  await waitForSearch();
  expect(view.root.findByProps({ role: "alert" })).toBeTruthy();
  invoke.mockResolvedValueOnce({ data: { suggestions: [] } });
  await act(async () => {
    view.root.findByType("button").props.onClick();
    await vi.advanceTimersByTimeAsync(10);
  });
  expect(view.root.findByProps({ role: "status" }).children.join("")).toContain("No matches");
  expect(select).not.toHaveBeenCalled();
});

it("verifies a double tap just once and lets the player retry the same city", async () => {
  invoke.mockResolvedValueOnce({ data: { suggestions: [boston] } });
  type("Bos");
  await waitForSearch();
  invoke.mockResolvedValueOnce({ error: new Error("Unavailable") });
  const choose = options()[0].props.onClick;
  await act(async () => { choose(); choose(); });
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(busy.mock.calls).toEqual([[true], [false]]);
  expect(select).not.toHaveBeenCalled();
  const city = { name: "Boston, MA", placeId: "bos", city: "Boston", state: "MA", country: "US" };
  invoke.mockResolvedValueOnce({ data: city });
  await act(async () => { view.root.findByType("button").props.onClick(); });
  expect(select).toHaveBeenCalledWith(city);
  expect(select).toHaveBeenCalledTimes(1);
  expect(invoke.mock.calls[2][1].body.sessionToken).toBe(invoke.mock.calls[0][1].body.sessionToken);
});
