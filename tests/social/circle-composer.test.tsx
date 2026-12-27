import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { GroupChat } from "@/components/community/GroupChat";

const send = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/hooks/useGroupChat", () => ({ useGroupChat: () => ({ messages: [], sendMessage: send }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useAuthState", () => ({ useAuthState: () => ({ profile: {} }) }));
vi.mock("@/hooks/useTypingIndicator", () => ({
  useTypingIndicator: () => ({ typingUsers: [], startTyping: vi.fn(), stopTyping: vi.fn() }),
}));
vi.mock("@/contexts/ActiveViewContext", () => ({ useRegisterActiveContext: () => {} }));
vi.mock("@/hooks/useImageUpload", () => ({ useImageUpload: () => ({ uploading: false }) }));
vi.mock("@/hooks/useChatReadReceipt", () => ({ useChatReadReceipt: () => vi.fn() }));
vi.mock("@/hooks/useChatViewport", () => ({ useChatViewport: vi.fn(), useChatComposerSize: vi.fn() }));
vi.mock("@/components/community/ImageLightbox", () => ({ ImageLightbox: () => null }));

let view: ReactTestRenderer;
afterEach(() => {
  act(() => view.unmount());
  send.mockClear();
});
const button = (label: string) => view.root.findAllByType("button")
  .find(row => row.props["aria-label"] === label || row.children.includes(label));
const input = () => view.root.findByType("textarea");

it("lets the owner invite from chat and edit a quick message without sending or duplicating a draft", async () => {
  const invite = vi.fn();
  act(() => { view = create(<GroupChat circle onInvite={invite} isActive={false} groupId="crew" currentUserId="me" />); });
  act(() => button("Invite players by link or QR code")!.props.onClick());
  expect(invite).toHaveBeenCalledOnce();
  act(() => button("Quick messages")!.props.onClick());
  act(() => button("Need one more")!.props.onClick());
  expect(send).not.toHaveBeenCalled();
  expect(input().props.value).toContain("one more for doubles");
  expect(button("Quick messages")).toBeUndefined();
  act(() => input().props.onChange({ target: { value: "Need a fourth at 6?" } }));
  const submit = button("Send message")!.props.onClick;
  await act(async () => { await Promise.all([submit(), submit()]); });
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith("Need a fourth at 6?", undefined);
  expect(input().props.value).toBe("");
  act(() => input().props.onChange({ target: { value: "Court 2" } }));
  await act(async () => { await button("Send message")!.props.onClick(); });
  expect(send).toHaveBeenCalledTimes(2);
});

it("hides owner invitations from members and leaves the standard community composer alone", () => {
  act(() => { view = create(<GroupChat circle isActive={false} groupId="crew" currentUserId="me" />); });
  expect(button("Invite players by link or QR code")).toBeUndefined();
  expect(button("Quick messages")).toBeTruthy();
  act(() => view.update(<GroupChat isActive={false} groupId="other" currentUserId="me" />));
  expect(button("Quick messages")).toBeUndefined();
});
