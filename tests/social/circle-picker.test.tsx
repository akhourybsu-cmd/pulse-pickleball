import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { MessageFriendPickerSheet } from "@/components/messaging/MessageFriendPickerSheet";

const mock = vi.hoisted(() => ({ rpc: vi.fn(), dm: vi.fn(), dismiss: vi.fn(), toast: vi.fn() }));
vi.mock("@/components/ui/sheet", () => ({
  Sheet: "section", SheetContent: "div", SheetHeader: "header", SheetTitle: "h2", SheetDescription: "p",
}));
vi.mock("@/components/ui/avatar", () => ({ Avatar: "div", AvatarImage: "img", AvatarFallback: "span" }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mock.toast }) }));
vi.mock("@/hooks/useFriends", () => ({
  useFriends: () => ({
    currentUserId: "me", loading: false, error: null,
    friends: ["Sam", "Taylor", "Alex"].map(id => ({ id, profile: { id, full_name: id, handle: id.toLowerCase() } })),
  }),
}));
vi.mock("@/hooks/useDirectMessages", () => ({ useDirectMessages: () => ({ startConversation: mock.dm }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: mock.rpc } }));

let view: ReactTestRenderer;
let cache: QueryClient;
let destination: ReturnType<typeof useLocation>;
function Location() {
  destination = useLocation();
  return null;
}
function mount(mode: "direct" | "circle", circle?: { id: string; memberIds: string[] }) {
  cache = new QueryClient();
  act(() => {
    view = create(<QueryClientProvider client={cache}>
      <MemoryRouter initialEntries={["/player/social?filter=circles"]}>
        <Location />
        <MessageFriendPickerSheet open mode={mode} circle={circle} onOpenChange={mock.dismiss} returnFocusRef={{ current: null }} />
      </MemoryRouter>
    </QueryClientProvider>);
  });
}
const button = (label: string) => view.root.findAllByType("button")
  .find(b => b.props["aria-label"] === label || b.children.includes(label))!;
const tap = (label: string) => act(() => { button(label).props.onClick(); });
const type = (placeholder: string, value: string) => act(() => {
  view.root.findAllByType("input").find(input => input.props.placeholder === placeholder)!
    .props.onChange({ target: { value } });
});

beforeEach(() => {
  vi.clearAllMocks();
  mock.rpc.mockReturnValue({ abortSignal: async () => ({ data: "crew", error: null }) });
});
afterEach(() => {
  act(() => view.unmount());
  cache.clear();
});

it("keeps selections across searches, requires a name, and only sends one create request", async () => {
  mount("direct");
  tap("New group chat");
  tap("Sam");
  type("Search friends", "@tay");
  tap("Taylor");
  expect(button("Start group chat").props.disabled).toBe(true);
  type("Friday doubles", "  Friday crew  ");
  tap("Deselect Sam");
  expect(button("Create & invite").props.disabled).toBe(false);
  type("Search friends", "");
  tap("Sam");
  const submit = button("Start group chat");
  expect(submit.props.disabled).toBe(false);
  await act(async () => { submit.props.onClick(); submit.props.onClick(); });
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  expect(mock.rpc).toHaveBeenCalledWith("create_friend_circle", { p_name: "Friday crew", p_friend_ids: ["Sam", "Taylor"] });
  expect(mock.dm).not.toHaveBeenCalled();
  expect(destination.pathname).toBe("/player/messages/circle/crew");
  expect(destination.state.returnContext.to).toBe("/player/social?filter=circles");
});

it("excludes members and preserves the selection when adding a friend is denied", async () => {
  mount("circle", { id: "crew", memberIds: ["me", "Sam"] });
  expect(button("Sam")).toBeUndefined();
  tap("Alex");
  mock.rpc.mockReturnValueOnce({ abortSignal: async () => ({ data: null, error: { code: "42501" } }) });
  await act(async () => { button("Add friends").props.onClick(); });
  expect(view.root.findByProps({ role: "alert" })).toBeTruthy();
  expect(button("Alex").props["aria-pressed"]).toBe(true);
  expect(mock.dismiss).not.toHaveBeenCalled();
  await act(async () => { button("Add friends").props.onClick(); });
  expect(mock.rpc).toHaveBeenLastCalledWith("add_circle_friends", { p_group_id: "crew", p_friend_ids: ["Alex"] });
  expect(mock.dismiss).toHaveBeenCalledWith(false);
});

it("still opens a one-on-one chat from New message", async () => {
  mount("direct");
  mock.dm.mockResolvedValue("dm-1");
  await act(async () => { button("Message Sam").props.onClick(); });
  expect(mock.dm).toHaveBeenCalledWith("Sam");
  expect(mock.rpc).not.toHaveBeenCalled();
  expect(destination.pathname).toBe("/player/messages/dm-1");
});

it.each([{ ids: [] }, { ids: ["Sam"] }])("allows the host to start with $ids and opens the invitation once", async ({ ids }) => {
  mount("circle");
  expect(button("Create & invite").props.disabled).toBe(true);
  type("Friday doubles", "Saturday crew");
  for (const id of ids) tap(id);
  const submit = button("Create & invite");
  await act(async () => { submit.props.onClick(); submit.props.onClick(); });
  expect(mock.rpc).toHaveBeenCalledTimes(1);
  expect(mock.rpc).toHaveBeenCalledWith("create_friend_circle", { p_name: "Saturday crew", p_friend_ids: ids });
  expect(destination.pathname).toBe("/player/messages/circle/crew");
  expect(destination.state.inviteOnArrival).toBe(true);
});
