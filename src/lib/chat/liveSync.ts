export type ChatConnection = 'ready' | 'offline' | 'reconnecting';

/**
 * Realtime channels cannot replay a gap. Catch up after a join, browser resume
 * or network recovery. Poll only while the socket is down and the page is visible.
 */
export function watchChatConnection(
  refresh: () => unknown,
  onState?: (state: ChatConnection) => void,
) {
  const browser = typeof window !== 'undefined' && typeof document !== 'undefined';
  const visible = () => !browser || document.visibilityState !== 'hidden';
  const online = () => !browser || window.navigator?.onLine !== false;
  let closed = false;
  let healthy = false;
  let pending = false;
  let dirty = false;
  let batch: ReturnType<typeof setTimeout> | undefined;
  let watchdog: ReturnType<typeof setTimeout> | undefined;

  function schedule() {
    if (closed || !visible() || !online() || batch) return;
    // Fixed window so a continuous stream can never postpone a refresh forever.
    batch = setTimeout(sync, 160);
  }

  async function sync() {
    clearTimeout(batch);
    batch = undefined;
    if (closed || !visible() || !online()) return;
    if (pending) {
      dirty = true;
      return;
    }
    pending = true;
    try {
      await refresh();
    } catch (error) {
      // A failed catch-up must not stop the subscription or the next attempt.
      if (!closed) console.error('Could not refresh chat', error);
    } finally {
      pending = false;
      if (dirty) {
        dirty = false;
        schedule();
      }
    }
  }

  function arm(delay = 6000) {
    clearTimeout(watchdog);
    if (!browser || closed || healthy || !visible() || !online()) return;
    watchdog = setTimeout(() => {
      onState?.('reconnecting');
      void sync();
      arm();
    }, delay);
  }

  function status(value: string) {
    if (closed) return;
    healthy = value === 'SUBSCRIBED';
    onState?.(!online() ? 'offline' : healthy ? 'ready' : 'reconnecting');
    arm();
    if (healthy) void sync();
  }

  function resume() {
    arm();
    if (visible() && online()) schedule();
  }
  function offline() {
    // Some browsers briefly go offline without closing the socket. Keep the
    // last channel state until the transport reports a disconnect.
    clearTimeout(watchdog);
    onState?.('offline');
  }
  function reconnect() {
    onState?.(healthy ? 'ready' : 'reconnecting');
    resume();
  }
  function restore(event: PageTransitionEvent) { if (event.persisted) resume(); }

  if (browser) {
    window.addEventListener('online', reconnect);
    window.addEventListener('offline', offline);
    window.addEventListener('pageshow', restore);
    document.addEventListener('visibilitychange', resume);
    if (!online()) offline();
    else arm(10000);
  }
  return {
    status, schedule,
    close() {
      closed = true;
      clearTimeout(batch);
      clearTimeout(watchdog);
      if (!browser) return;
      window.removeEventListener('online', reconnect);
      window.removeEventListener('offline', offline);
      window.removeEventListener('pageshow', restore);
      document.removeEventListener('visibilitychange', resume);
    },
  };
}
