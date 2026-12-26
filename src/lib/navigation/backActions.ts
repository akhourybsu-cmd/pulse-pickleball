/** Transient UI takes precedence over leaving the current route. */
type BackAction = () => void;
const handlers = new Set<BackAction>();

export function registerBackAction(action: BackAction) {
  handlers.add(action);
  return () => { handlers.delete(action); };
}

export function localBackAction(): BackAction | undefined {
  // Let Radix pick the top dismissable layer. Its Escape handling respects
  // nested pickers, focus restoration and dialogs locked during a save.
  if (typeof document !== 'undefined' && document.querySelector?.(
    '[data-state="open"]:is([role="menu"],[role="listbox"],[role="dialog"],[role="alertdialog"]),[data-radix-popper-content-wrapper] [role="listbox"]',
  )) {
    return () => {
      const target = document.activeElement ?? document;
      target.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape', code: 'Escape', bubbles: true, cancelable: true,
      }));
    };
  }
  return Array.from(handlers).at(-1);
}

// An explicit Exit control should leave the wizard even when there are
// earlier steps. Scope this exception to that single history traversal.
let requestedExit: { from: number; at: number } | undefined;
export function requestRouteExit(index: number | undefined) {
  if (index != null) requestedExit = { from: index, at: performance.now() };
}

// On the web a POP cannot be cancelled. For one in-app Back, restore the
// existing entry before dismissing a layer. Neither POP reaches the router,
// so the underlying screen, URL, query state and draft remain mounted.
// Do not intercept Forward, history-menu jumps or cross-document navigation.
export function listenForBrowserBack(getIndex: () => number | undefined) {
  if (typeof window === 'undefined') return;
  let pending: BackAction | undefined;
  function onPop(event: PopStateEvent) {
    const index = getIndex();
    if (!index) return;
    const next = event.state?.idx;
    if (pending) {
      const action = pending;
      pending = undefined;
      if (next === index) {
        event.stopImmediatePropagation();
        action();
      }
      return;
    }
    const exit = requestedExit;
    requestedExit = undefined;
    if (next !== index - 1 || (exit?.from === index && performance.now() - exit.at < 1500)) return;
    const action = localBackAction();
    if (!action) return;
    pending = action;
    event.stopImmediatePropagation();
    window.history.go(1);
  }
  window.addEventListener('popstate', onPop, true);
  return () => {
    requestedExit = undefined;
    window.removeEventListener('popstate', onPop, true);
  };
}

export function nativeParent(path: string) {
  if (path === '/player/dashboard' || path === '/' || path === '/auth') return null;
  if (path.startsWith('/player/play/event/')) return '/player/play';
  if (path === '/player/matches/new') return '/player/matches';
  if (path === '/player/self-assessment' || path === '/player/my-bookings' || path === '/player/bookings') return '/player/profile';
  if (path.startsWith('/player/messages/')) return '/player/social';
  if (/^\/player\/profile\/(edit|security|notifications|data-export|blocked)$/.test(path) || path === '/player/payments') return '/player/profile';
  if (path.startsWith('/player/profile/') || path.startsWith('/profile/') || path.startsWith('/u/')) return '/player/social';
  const league = path.match(/^\/player\/leagues\/([^/]+)\/(manage|poster)$/);
  if (league) return `/player/leagues/${league[1]}` + (league[2] === 'poster' ? '/manage' : '');
  if (path.startsWith('/player/leagues/')) return '/player/leagues';
  const community = path.match(/^\/player\/community\/group\/[^/]+/);
  if (community) return community[0] === path ? '/player/community' : community[0];
  if (path.startsWith('/round-robin/')) return '/player/round-robins';
  if (path.endsWith('/add-match') && path.startsWith('/events/')) return path.slice(0, -10);
  if (path.startsWith('/events/')) return '/events';
  if (path.startsWith('/tournament-admin/')) return '/tournament-admin';
  if (path.startsWith('/tournaments/')) return '/tournaments';
  if (path === '/admin/pairing' || path.startsWith('/admin/manage/')) return '/admin/session';
  if (path.startsWith('/admin/')) return '/admin';
  if (path.startsWith('/player/') ||
      ['/tournaments', '/tournament-admin', '/play', '/faq', '/admin', '/events', '/venues', '/round-robin', '/privacy', '/terms', '/players'].includes(path)) return '/player/dashboard';
  return null;
}
