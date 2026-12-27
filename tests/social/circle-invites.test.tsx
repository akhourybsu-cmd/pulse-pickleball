import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { QRCodeSVG } from "qrcode.react";
import CircleInvitation from "@/pages/player/CircleInvitation";
import { CircleInviteDialog } from "@/components/social/CircleInviteDialog";
import { JoinCircleDialog } from "@/components/social/JoinCircleDialog";
import { MessageText } from "@/components/messaging/MessageText";
import { circleInvitePath, circleInviteUrl, circleTokenFromText } from "@/lib/social/circleInvite";
import { messagePreview } from "@/lib/social/inbox";
import { isSharedPageReturnPath } from "@/lib/authRedirect";
import { distinctOnlinePlayers } from "@/hooks/useGroupPresence";

const mock = vi.hoisted(() => ({ signedIn: false, rpc: vi.fn(), copy: vi.fn() }));
vi.mock("@/hooks/useAuthState", () => ({
  useAuthState: () => ({ isAuthenticated: mock.signedIn, user: mock.signedIn ? { id: "player" } : null }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mock.rpc } }));
vi.mock("@/components/ui/dialog", () => ({
  Dialog: "section", DialogContent: "div", DialogDescription: "p", DialogHeader: "header", DialogTitle: "h2",
}));

const token = "12345678-9012-4abc-9abc-123456789012";
const url = circleInviteUrl(token);
const path = circleInvitePath(token);
const preview = { status: "preview", players: 3, name: "Friday doubles" };
const result = (data: object | null, error: object | null = null) => ({ abortSignal: async () => ({ data, error }) });
const ready = (value = token) => result({ status: "ready", token: value, expires_at: new Date(Date.now() + 300000).toISOString() });
let view: ReactTestRenderer | undefined;
let cache: QueryClient;
let destination: string;
function Location() {
  destination = useLocation().pathname;
  return null;
}
async function mount(ui?: React.ReactNode) {
  await act(async () => {
    view = create(<QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={[ui ? "/player/social" : path]}>
        <Location />
        {ui ?? <Routes>
          <Route path="/player/circles/join/:token" element={<CircleInvitation />} />
          <Route path="*" element={<p>Destination</p>} />
        </Routes>}
      </MemoryRouter>
    </QueryClientProvider>);
  });
}
const button = (label: string) => view!.root.findAllByType("button").find(b => b.children.includes(label))!;
const tap = async (label: string) => act(async () => { button(label).props.onClick(); });
const text = () => JSON.stringify(view!.toJSON());
beforeEach(() => {
  mock.signedIn = false;
  mock.rpc.mockReset();
  mock.copy.mockReset();
  cache = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
});
afterEach(() => {
  act(() => view?.unmount());
  view = undefined;
  cache.clear();
  vi.unstubAllGlobals();
});

it("preserves Circle invitations through sign-up and sign-in without loading private data for a guest", async () => {
  await mount();
  expect(mock.rpc).not.toHaveBeenCalled();
  const links = view!.root.findAllByType("a").map(a => new URL(a.props.href, "https://pulsepb.com"));
  expect(links.map(link => link.searchParams.get("mode"))).toEqual(["signin", "signup"]);
  expect(links.every(link => link.searchParams.get("redirect") === path)).toBe(true);
  expect(isSharedPageReturnPath(path)).toBe(true);
  expect(isSharedPageReturnPath(path + "/other")).toBe(false);
});

it("previews first, joins only on confirmation and ignores double taps", async () => {
  mock.signedIn = true;
  mock.rpc.mockReturnValueOnce(result(preview)).mockReturnValueOnce(result({ status: "joined", group_id: "crew" }));
  await mount();
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  expect(mock.rpc).toHaveBeenCalledWith("visit_circle_invite", { p_token: token, p_join: false });
  expect(text()).toContain("Friday doubles");
  const submit = button("Join circle");
  await act(async () => { submit.props.onClick(); submit.props.onClick(); });
  expect(mock.rpc).toHaveBeenCalledTimes(2);
  expect(mock.rpc).toHaveBeenLastCalledWith("visit_circle_invite", { p_token: token, p_join: true });
  expect(destination).toBe("/player/messages/circle/crew");
});

it("lets a member reopen without a join write and handles a lost acknowledgement", async () => {
  mock.signedIn = true;
  mock.rpc.mockReturnValueOnce(result(preview)).mockReturnValueOnce(result(null, { code: "timeout" }))
    .mockReturnValueOnce(result({ status: "member", group_id: "crew", name: preview.name }));
  await mount();
  await tap("Join circle");
  expect(text()).toContain("Couldn’t confirm");
  await tap("Join circle");
  expect(destination).toBe("/player/messages/circle/crew");
});

it.each(["full", "unavailable"])("prevents entry when the invitation becomes %s", async status => {
  mock.signedIn = true;
  mock.rpc.mockReturnValueOnce(result(preview)).mockReturnValueOnce(result({ status }));
  await mount();
  await tap("Join circle");
  expect(button("Join circle")).toBeUndefined();
  expect(text()).toContain(status === "full" ? "This circle is full" : "Invite unavailable");
  expect(destination).toBe(path);
});

it("shows an identical QR and copy target, confirms rotation and drops the QR on revocation", async () => {
  const next = token.replace(/^1/, "2");
  vi.stubGlobal("navigator", { clipboard: { writeText: mock.copy } });
  mock.rpc.mockReturnValueOnce(ready()).mockReturnValueOnce(ready(next)).mockReturnValueOnce(result({ status: "disabled" }));
  await mount(<CircleInviteDialog id="crew" name="Doubles" count={1} onClose={() => {}} />);
  expect(view!.root.findByType(QRCodeSVG).props.value).toBe(url);
  await tap("Copy link");
  expect(mock.copy).toHaveBeenCalledWith(url);
  await tap("Replace link");
  await tap("Keep current link");
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  await tap("Replace link");
  await tap("Create replacement link");
  expect(view!.root.findByType(QRCodeSVG).props.value).toBe(circleInviteUrl(next));
  await tap("Turn off");
  await tap("Turn off invitation");
  expect(view!.root.findAllByType(QRCodeSVG)).toHaveLength(0);
  expect(mock.rpc.mock.calls.map(call => call[1].p_action)).toEqual(["open", "replace", "disable"]);
});

it("accepts pasted share text and uses only first-party links for in-app invitations", async () => {
  const sentence = "Our group chat! " + url;
  expect(circleTokenFromText(sentence)).toBe(token);
  expect(circleTokenFromText(url.replace(".com", ".com.invalid"))).toBeNull();
  expect(circleTokenFromText(url + "/more")).toBeNull();
  expect(messagePreview(sentence)).toBe("Circle invitation");
  await mount(<MessageText content={sentence + " https://example.org"} />);
  const links = view!.root.findAllByType("a");
  expect(links.map(a => a.props.href)).toEqual([path, "https://example.org"]);
  expect(links[0].props.target).toBeUndefined();
  expect(links[1].props.target).toBe("_blank");
});

it("rejects an invalid paste before navigating to the invitation, never auto-joins", async () => {
  await mount(<JoinCircleDialog open onOpenChange={() => {}} />);
  const type = (value: string) => act(() => view!.root.findByType("input").props.onChange({ target: { value } }));
  const submit = () => act(() => view!.root.findByType("form").props.onSubmit({ preventDefault: () => {} }));
  type("https://example.org");
  submit();
  expect(text()).toContain("Paste a PULSE circle invitation");
  type("Come play! " + url);
  submit();
  expect(destination).toBe(path);
  expect(mock.rpc).not.toHaveBeenCalled();
});

it("counts a player only once across devices", () => {
  const player = { user_id: "sam", online_at: "now" };
  expect(distinctOnlinePlayers({ sam: [player, player], kai: [{ ...player, user_id: "kai" }] })).toHaveLength(2);
});
