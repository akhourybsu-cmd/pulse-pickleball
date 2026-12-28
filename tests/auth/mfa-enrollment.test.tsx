import React from "react";
import { act, create } from "react-test-renderer";
import { expect, it, vi } from "vitest";
import { MFAEnrollment } from "@/components/auth/MFAEnrollment";

const totp = vi.hoisted(() => ({ qr_code: "data:image/svg+xml;utf-8,%3Csvg%2F%3E", secret: "fixture" }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { mfa: {
    listFactors: async () => ({ data: { all: [], totp: [] } }),
    enroll: async () => ({ data: { id: "factor", totp } }),
  } } },
}));
vi.mock("@/components/ui/dialog", () => {
  const section = ({ children }: React.PropsWithChildren) => <section>{children}</section>;
  return { Dialog: section, DialogHeader: section, DialogDescription: section, DialogContent: section, DialogTitle: section };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

it("offers the local enrollment image and manual code together", async () => {
  const root = create(<MFAEnrollment open onOpenChange={vi.fn()} onEnrollmentComplete={vi.fn()} />);
  try {
    await act(async () => { await root.root.findByType("button").props.onClick(); });
    expect(root.root.findByType("img").props.src).toBe(totp.qr_code);
    expect(root.root.findAllByType("input").some(i => i.props.value === totp.secret)).toBe(true);
  } finally { act(() => root.unmount()); }
});
