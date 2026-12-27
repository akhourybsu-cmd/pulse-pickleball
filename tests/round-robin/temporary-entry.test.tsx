import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import RoundRobinEntry from "@/pages/RoundRobinEntry";

const entry = vi.hoisted(() => ({
  auth: { user: { id: "sub" }, isAuthenticated: true },
  data: { can_open: true, status: "live" } as { can_open: boolean; status: string } | null,
  isSuccess: true,
}));
vi.mock("@/hooks/useRoundRobinEntry", () => ({ useRoundRobinEntry: () => entry }));
vi.mock("@/lib/authRedirect", () => ({ clearPostAuthRedirect: vi.fn() }));
vi.mock("@/components/round-robin/RoundRobinTopBar", () => ({ RoundRobinTopBar: () => null }));
vi.mock("@/components/round-robin/RoundRobinRegistration", () => ({ RoundRobinRegistration: () => "Registration" }));
vi.mock("@/pages/RoundRobinDetail", () => ({ default: () => "Private court" }));

it("replaces an expired live court with a history link and keeps it scoped to the original account", async () => {
  const screen = () => <MemoryRouter initialEntries={["/round-robin/one"]}>
    <Routes><Route path="/round-robin/:id" element={<RoundRobinEntry />} /></Routes>
  </MemoryRouter>;
  let root!: ReactTestRenderer;
  await act(async () => { root = create(screen()); await vi.dynamicImportSettled(); });
  try {
    expect(JSON.stringify(root.toJSON())).toContain("Private court");
    entry.data = null;
    await act(async () => root.update(screen()));
    expect(JSON.stringify(root.toJSON())).not.toContain("Private court");
    expect(root.root.findByType("a").props.href).toBe("/player/matches");
    entry.auth.user.id = "other";
    await act(async () => root.update(screen()));
    expect(JSON.stringify(root.toJSON())).toContain("Registration");
    expect(root.root.findAllByType("a")).toHaveLength(0);
  } finally { act(() => root.unmount()); }
});
