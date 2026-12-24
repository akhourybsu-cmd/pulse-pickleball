import { afterEach, beforeEach, vi } from "vitest";

/** Radix tab panels schedule a frame after mount. Node has no animation clock. */
export function stubAnimationFrame() {
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => {
      frame(0);
      return 1;
    });
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());
}
