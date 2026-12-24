import { useCallback, useEffect, useRef } from 'react';

/** Queue only timestamps the viewer has actually reached. During a burst we
 * need one membership update for the latest visible message, even when leaving
 * the thread before the timer fires. Explicit "Mark as read" stays immediate. */
export function useChatReadReceipt(threadId?: string, viewerId?: string | null) {
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pending = useRef<() => void>();
  const flush = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = undefined;
    const write = pending.current;
    pending.current = undefined;
    write?.();
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);
    return () => {
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [threadId, viewerId, flush]);

  return useCallback((write: () => void) => {
    pending.current = write;
    // Start one window, never restart it for a stream of new arrivals.
    timer.current ??= setTimeout(flush, 220);
  }, [flush]);
}
