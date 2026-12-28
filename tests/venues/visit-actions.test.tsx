import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import VenuePlayerCheckin from "@/pages/VenuePlayerCheckin";
import { VenueVisitContent } from "@/pages/VenueVisit";

const api = vi.hoisted(() => ({ rpc: vi.fn(), user: { id: "player" } as { id: string } | null, verified: true }));
vi.mock("@/lib/venues/customerRecords", () => ({ venueRpc: api.rpc }));
vi.mock("@/hooks/useAuthState", () => ({ useAuthState: () => ({ user: api.user, isAuthenticated: api.verified, loading: false }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/venue/VenueTheme", () => ({ VenueTheme: ({ children }) => children }));
vi.mock("@/components/venue/VenueServiceContact", () => ({ VenueServiceContact: () => null }));
vi.mock("@/components/venue/VenueBrandMark", () => ({ VenueBrandMark: () => null }));
vi.mock("qrcode.react", () => ({ QRCodeSVG: () => null }));

const venue = { venue_name: "Practice", brand: {}, timezone: "UTC", expires_at: "2030-01-01" };
const visit = { ...venue, player_name: "Alex", documents: [], visits: [
  { kind: "registration", id: "rsvp", start_time: "2025-01-01", title: "Open play" },
] };
const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
let root: ReactTestRenderer;
async function render(content: React.ReactNode) {
  vi.useFakeTimers();
  await act(async () => {
    root = create(<QueryClientProvider client={client}><MemoryRouter initialEntries={["/check/test"]}>
      <Routes><Route path="/check/:token" element={content} /></Routes>
    </MemoryRouter></QueryClientProvider>);
  });
  await act(async () => { await vi.advanceTimersByTimeAsync(15); });
}
const button = (text: string) => root.root.findAllByType("button").find(b => b.children.includes(text));

afterEach(() => {
  act(() => root?.unmount());
  client.clear();
  api.user = { id: "player" };
  api.verified = true;
  api.rpc.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("sends one check-in for two clicks before the next paint and unlocks after failure", async () => {
  api.rpc.mockResolvedValueOnce(visit).mockRejectedValueOnce(new Error("Try again")).mockResolvedValue(visit);
  await render(<VenueVisitContent token="private" />);
  const submit = button("Check me in")!.props.onClick;
  await act(async () => { await Promise.all([submit(), submit()]); });
  expect(api.rpc.mock.calls.map(call => call[0])).toEqual(["venue_visit_document_view", "venue_self_checkin"]);
  await act(async () => { await button("Check me in")!.props.onClick(); });
  expect(api.rpc).toHaveBeenLastCalledWith("venue_visit_document_view", { p_token: "private" }, expect.any(AbortSignal));
});

it("waits for verified authentication before opening a personal visit", async () => {
  api.verified = false;
  api.rpc.mockResolvedValue(venue);
  await render(<VenuePlayerCheckin />);
  expect(api.rpc.mock.calls.map(call => call[0])).toEqual(["venue_kiosk_view"]);
});

it("keeps a QR station usable on a browser without a fullscreen API", async () => {
  api.user = null;
  api.verified = false;
  api.rpc.mockResolvedValue(venue);
  await render(<VenuePlayerCheckin station />);
  vi.stubGlobal("document", { documentElement: {} });
  await act(async () => { await button("Fullscreen")!.props.onClick(); });
  expect(JSON.stringify(root.toJSON())).toContain("Scan to check in");
  expect(root.root.findByProps({ role: "alert" }).children.join("")).toContain("fullscreen control");
});
