import React from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { NotificationItem } from "@/components/notifications/NotificationItem";
import { useActiveView, useRegisterActiveContext } from "@/contexts/ActiveViewContext";
import { ActiveViewProvider } from "@/contexts/ActiveViewProvider";
import type { Notification } from "@/hooks/useNotifications";
import { notificationPath } from "@/lib/navigation/notificationLink";

let view: ReactTestRenderer | undefined;
afterEach(() => {
  act(() => view?.unmount());
  view = undefined;
});

it("preserves explicit destinations, league filters and legacy match links", () => {
  const league = "/player/leagues/abc?season=fall#gameday";
  expect(notificationPath("https://pulsepb.com" + league)).toBe(league);
  expect(notificationPath("/Matches/one/")).toBe("/player/matches?match=one");
  expect(notificationPath("/matches/a%20b?tab=pending#score")).toBe("/player/matches?match=a%20b&tab=pending#score");
  expect(notificationPath("/player/matches?match=one", { match_id: "two" })).toBe("/player/matches?match=one");
  expect(notificationPath("/player/social?tab=chats", { match_id: "one" })).toBe("/player/social?tab=chats");
});

it.each([null, "//other.example", "https://pulsepb.com.other.example/chat", "/\\other.example", "javascript:void(0)", "/matches/%xy"])(
  "keeps an alert with an invalid or external link inline (%s)", link => {
    expect(notificationPath(link)).toBeNull();
  },
);

it("does not mark another pending score as seen on a shared match-history route", () => {
  let active: ReturnType<typeof useActiveView>;
  function SelectedScore() {
    active = useActiveView();
    useRegisterActiveContext(["match:one"]);
    return null;
  }
  const link = "/player/matches?tab=pending";
  act(() => {
    view = create(
      <MemoryRouter initialEntries={[link]}>
        <ActiveViewProvider><SelectedScore /></ActiveViewProvider>
      </MemoryRouter>,
    );
  });
  expect(active!.isContextActive({ link, metadata: { match_id: "one" } })).toBe(true);
  expect(active!.isContextActive({ link, metadata: { match_id: "two" } })).toBe(false);
});

const notice: Notification = {
  id: "one", user_id: "player", title: "Open play", message: "Bring a paddle.",
  notification_type: "event_reminder", category: "events", link: null, metadata: {},
  read: false, priority: "normal", actor_id: null, expires_at: null, created_at: "2026-01-01T10:00:00Z",
};

function renderItem(item: Notification) {
  const select = vi.fn();
  const dismiss = vi.fn();
  act(() => {
    view = create(
      <MemoryRouter>
        <NotificationItem notification={item} onSelect={select} onDismiss={dismiss} />
      </MemoryRouter>,
    );
  });
  const root = view!.root;
  return { root, select, dismiss };
}

it("expands informational alerts in place and keeps dismissal independent", () => {
  const { root, select, dismiss } = renderItem(notice);
  const [open, remove] = root.findAllByType("button");
  expect(open.props["aria-expanded"]).toBe(false);
  act(() => open.props.onClick({ detail: 0 }));
  expect(open.props["aria-expanded"]).toBe(true);
  expect(select).toHaveBeenCalledWith(notice, false);
  expect(dismiss).not.toHaveBeenCalled();
  act(() => remove.props.onClick({ detail: 0 }));
  expect(dismiss).toHaveBeenCalledWith(notice);
  expect(select).toHaveBeenCalledTimes(1);
});

it("uses a real link for reviewing a score and a separate button for dismissing it", () => {
  const item = { ...notice, link: "/player/matches?tab=pending", metadata: { match_id: "one" } };
  const { root, select, dismiss } = renderItem(item);
  const link = root.findByType("a");
  expect(link.props.href).toBe("/player/matches?tab=pending&match=one");
  expect(link.findAllByType("button")).toHaveLength(0);
  act(() => root.findByType("button").props.onClick({ detail: 0 }));
  expect(dismiss).toHaveBeenCalledWith(item);
  expect(select).not.toHaveBeenCalled();
});
