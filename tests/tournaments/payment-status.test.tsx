import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import TournamentPaymentSuccess from "@/pages/TournamentPaymentSuccess";

const read = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select() { return this; }, eq() { return this; }, abortSignal() { return this; }, single: read }),
  },
}));
vi.mock("@/components/ThemeToggle", () => ({ ThemeToggle: () => null }));
vi.mock("@/components/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/Logo", () => ({ Logo: () => null }));
let root: ReactTestRenderer;
afterEach(() => { act(() => root?.unmount()); vi.useRealTimers(); read.mockReset(); });
async function open() {
  vi.useFakeTimers();
  await act(async () => {
    root = create(<MemoryRouter initialEntries={["/local"]}><Routes>
      <Route path="/:id" element={<TournamentPaymentSuccess />} />
    </Routes></MemoryRouter>);
  });
}

it("stops reading payment status after navigation", async () => {
  read.mockResolvedValue({ data: { payment_status: "pending" } });
  await open();
  act(() => root.unmount());
  await vi.advanceTimersByTimeAsync(5000);
  expect(read).toHaveBeenCalledTimes(1);
});

it("offers another check after a stalled status read", async () => {
  read.mockReturnValue(new Promise(() => {}));
  await open();
  await act(async () => { await vi.advanceTimersByTimeAsync(21000); });
  expect(JSON.stringify(root.toJSON())).toContain("Check Again");
});

it("checks again after a read error and only confirms a paid response", async () => {
  read.mockResolvedValueOnce({ data: null, error: { message: "offline" } })
    .mockResolvedValueOnce({ data: { name: "Local Cup", payment_status: "paid" } });
  await open();
  const retry = root.root.findAllByType("button").find((button) => button.children.includes("Check Again"));
  await act(async () => { retry!.props.onClick(); });
  expect(JSON.stringify(root.toJSON())).toContain("Payment Successful!");
  await vi.advanceTimersByTimeAsync(21000);
  expect(read).toHaveBeenCalledTimes(2);
});
