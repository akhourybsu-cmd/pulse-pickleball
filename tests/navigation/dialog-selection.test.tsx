import React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { useDialogSelection } from "@/components/ui/use-dialog-selection";

describe("controlled dialogs", () => {
  let dialog: ReturnType<typeof useDialogSelection<string>>;
  let view: ReactTestRenderer;

  function TestDialog() {
    dialog = useDialogSelection<string>();
    return null;
  }

  beforeEach(() => {
    act(() => { view = create(<TestDialog />); });
  });
  afterEach(() => act(() => view.unmount()));

  it("disables actions immediately but keeps the last selection visible through dismissal", () => {
    act(() => dialog.select("first"));
    expect(dialog.selected).toBe("first");
    act(() => dialog.select(null));
    expect(dialog.selected).toBeNull();
    expect(dialog.displayed).toBe("first");
    act(() => dialog.afterClose());
    expect(dialog.displayed).toBeNull();
  });

  it("does not clear a newly opened selection if the previous close finishes late", () => {
    act(() => dialog.select("first"));
    const finishFirstClose = dialog.afterClose;
    act(() => dialog.select(null));
    act(() => dialog.select("second"));
    act(finishFirstClose);
    expect(dialog.displayed).toBe("second");
    expect(dialog.selected).toBe("second");
  });
});
