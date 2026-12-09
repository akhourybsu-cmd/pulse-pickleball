import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const state = vi.hoisted(() => ({ error: false, withRoles: false, retry: vi.fn() }));
vi.mock("@/hooks/useGroupMembers", () => ({
  useGroupMembers: () => ({
    members: Array.from({ length: 48 }, (_, i) => ({
      id: String(i),
      user_id: String(i),
      role: state.withRoles && i < 2 ? ["owner", "moderator"][i] : "member",
      status: "active",
      joined_at: "2026-01-01T12:00:00Z",
      profile: {
        full_name: i === 47 ? "Zoe Last" : `Player ${i}`,
        display_name: null,
        avatar_url: null,
      },
    })),
    pendingMembers: state.withRoles ? [{
      id: "pending",
      user_id: "pending-user",
      role: "member",
      status: "pending",
      joined_at: "2026-01-01T12:00:00Z",
      profile: { full_name: "New Player", display_name: null, avatar_url: null },
    }] : [],
    loading: false,
    isError: state.error,
    refetch: state.retry,
  }),
}));
vi.mock("@/hooks/useFriends", () => ({
  useFriends: () => ({
    sendFriendRequest: vi.fn(),
    getFriendshipStatus: () => "none",
  }),
}));
vi.mock("@/hooks/useDirectMessages", () => ({
  useDirectMessages: () => ({ startConversation: vi.fn() }),
}));
vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
  AvatarFallback: ({ children }: { children: React.ReactNode }) => (
    <span>{children}</span>
  ),
  AvatarImage: () => null,
}));
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: React.ReactNode }) => children,
  DropdownMenuTrigger: ({ children }: { children: React.ReactNode }) => children,
  DropdownMenuContent: () => null,
  DropdownMenuItem: () => null,
  DropdownMenuSeparator: () => null,
}));
import { GroupMembers } from "@/components/community/GroupMembers";
let view: ReactTestRenderer;
beforeEach(() => {
  state.error = false;
  state.withRoles = false;
  state.retry.mockReset();
});
afterEach(() => act(() => view.unmount()));
function mount(communityPermissions?: { approve: boolean; remove: boolean }) {
  act(() => {
    view = create(
      <MemoryRouter>
        <GroupMembers
          groupId="group"
          isAdmin={!!communityPermissions}
          isOwner={false}
          currentUserId="me"
          communityPermissions={communityPermissions}
        />
      </MemoryRouter>
    );
  });
}
const content = () => JSON.stringify(view.toJSON());
it("searches beyond the first page, clears safely and handles no matches", () => {
  mount();
  expect(content()).not.toContain("Zoe Last");
  act(() =>
    view.root.findByType("input").props.onChange({ target: { value: " zoe " } })
  );
  expect(content()).toContain("Zoe Last");
  expect(content()).not.toContain("Show more members");
  act(() =>
    view.root
      .findByType("input")
      .props.onChange({ target: { value: "Nobody matching" } })
  );
  expect(content()).toContain("No members match");
  act(() =>
    view.root.findByType("input").props.onChange({ target: { value: "" } })
  );
  expect(content()).toContain("Show more members");
});
it("shows a working retry without a misleading empty roster", () => {
  state.error = true;
  mount();
  expect(content()).toContain("We couldn’t load");
  expect(content()).not.toContain("No members to display");
  act(() =>
    view.root
      .findAllByType("button")
      .find((button) => button.children.includes("Try again"))!
      .props.onClick()
  );
  expect(state.retry).toHaveBeenCalledOnce();
});

it.each([{ approve: true, remove: false }, { approve: false, remove: true }])(
  "honors the moderator's independent request and removal permissions (%o)",
  (permissions) => {
    state.withRoles = true;
    mount(permissions);
    const labels = view.root.findAllByType("button").map(button => button.props["aria-label"]);
    expect(labels.includes("Approve New Player")).toBe(permissions.approve);
    expect(labels.includes("Reject New Player")).toBe(permissions.approve);
    expect(labels.includes("Manage Player 2")).toBe(permissions.remove);
    expect(labels).not.toContain("Manage Player 0");
    expect(labels).not.toContain("Manage Player 1");
  }
);
