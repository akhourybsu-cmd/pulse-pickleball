import { useRef, useState } from "react";

/** Ignore repeat clicks on a group of related controls, including clicks
 * in the same frame before React can disable the controls. */
export function useSingleAction() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { busy, run };
}
