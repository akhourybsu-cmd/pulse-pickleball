import { useRef } from "react";

type FocusEvents = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

/** Controlled modals often open from a list with no single Radix Trigger.
 * Give Radix and explicit focus handlers first choice, then restore the
 * opener if dismissal left focus on the body. Never reopen a keyboard. */
export function useOverlayFocus({ onOpenAutoFocus, onCloseAutoFocus }: FocusEvents) {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus(event: Event) {
      const current = document.activeElement;
      opener.current = current instanceof HTMLElement && current.matches('button, a[href], [role="button"]')
        ? current : null;
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus(event: Event) {
      const target = opener.current;
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented || !target) return;
      requestAnimationFrame(() => {
        if (target.isConnected && document.activeElement === document.body &&
            !target.closest('[inert], [aria-hidden="true"]')) {
          target.focus({ preventScroll: true });
        }
      });
    },
  };
}
