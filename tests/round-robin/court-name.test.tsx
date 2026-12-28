import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, expect, it, vi } from "vitest";
import { useCourtName } from "@/hooks/useCourtName";

const single = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select() { return this; }, eq() { return this; }, abortSignal() { return this; }, single }),
  },
}));

const first = "00000000-0000-4000-8000-000000000001";
const second = "00000000-0000-4000-8000-000000000002";
function Location({ id }: { id: string }) {
  return <span>{useCourtName(id)}</span>;
}
let root: ReactTestRenderer;
afterEach(() => { act(() => root?.unmount()); single.mockReset(); });

it("keeps the current venue when the previous event's lookup finishes last", async () => {
  let finish!: (value: unknown) => void;
  single.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ data: { name: "Current courts" } });
  await act(async () => { root = create(<Location id={first} />); });
  await act(async () => root.update(<Location id={second} />));
  expect(root.root.findByType("span").children).toEqual(["Current courts"]);
  await act(async () => finish({ data: { name: "Previous courts" } }));
  expect(root.root.findByType("span").children).toEqual(["Current courts"]);
});

it("preserves a saved location on failure and skips lookups for custom courts", async () => {
  single.mockRejectedValueOnce(new Error("offline"));
  await act(async () => { root = create(<Location id={first} />); });
  expect(root.root.findByType("span").children).toEqual([first]);
  await act(async () => root.update(<Location id="Oak Park" />));
  expect(root.root.findByType("span").children).toEqual(["Oak Park"]);
  expect(single).toHaveBeenCalledTimes(1);
});
