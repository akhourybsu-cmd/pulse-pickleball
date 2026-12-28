import { createContext, useContext, useEffect } from 'react';

/**
 * Tracks what the user is *actively* looking at (a DM conversation, a group
 * chat, an event page, or simply the current route) so incoming notifications
 * for that same context can be auto-cleared instead of popping a toast for
 * something already on screen.
 *
 * Keys are opaque strings, e.g. `conversation:<id>`, `group:<id>`,
 * `event:<id>`, plus the current pathname (registered automatically).
 */

export type Matchable = {
  link?: string | null;
  metadata?: Record<string, unknown> | null;
  event_id?: string | null;
};

interface ActiveViewValue {
  registerContext: (keys: string[]) => () => void;
  /** True when the notification targets something currently on screen. */
  isContextActive: (n: Matchable) => boolean;
}

export const ActiveViewContext = createContext<ActiveViewValue | null>(null);

export function useActiveView(): ActiveViewValue {
  return (
    useContext(ActiveViewContext) ?? {
      registerContext: () => () => {},
      isContextActive: () => false,
    }
  );
}

/** Declare that this screen is actively showing the given context(s). */
export function useRegisterActiveContext(keys: (string | null | undefined)[]) {
  const { registerContext } = useActiveView();
  const stable = keys.filter((k): k is string => Boolean(k));
  const signature = stable.join('|');

  useEffect(() => {
    if (!signature) return;
    return registerContext(signature.split('|'));
  }, [signature, registerContext]);
}
