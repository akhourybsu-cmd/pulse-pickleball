export type EmailAction = { type: 'signup' | 'recovery'; token_hash: string };

let emailAction: EmailAction | null = null;
let codePath: string | undefined;

// Run before the Supabase client and router. Keep email credentials out of
// history, route state, and storage. Only a user action can redeem the link.
export function captureAuthArrival(url: URL, replace: (path: string) => void) {
  const hash = new URLSearchParams(url.hash.slice(1));
  const type = hash.get('type') || url.searchParams.get('type');
  emailAction = null;
  codePath = undefined;
  if (url.pathname === '/auth/confirm') {
    const token = hash.get('token_hash');
    if (token && (type === 'signup' || type === 'recovery')) emailAction = { type, token_hash: token };
    const query = new URLSearchParams();
    const redirect = url.searchParams.get('redirect');
    if (redirect) query.set('redirect', redirect);
    // Refresh can offer the correct replacement link without retaining its token.
    if (type === 'signup' || url.searchParams.get('for') === 'signup') query.set('for', 'signup');
    const path = emailAction?.type === 'recovery' ? '/reset-password' : '/auth/confirm';
    replace(path + (query.size ? '?' + query : ''));
    return;
  }
  // Older links may fall back to the project's site URL.
  if ((type === 'recovery' && ['/', '/auth'].includes(url.pathname)) || url.pathname === '/reset-password/') {
    url.pathname = '/reset-password';
    replace(url.pathname + url.search + url.hash);
  }
  // The SDK can finish exchanging a code before React's first render. Retain
  // only the route, never the single-use code itself.
  if (url.searchParams.get('code') && ['/', '/auth', '/reset-password'].includes(url.pathname)) {
    codePath = url.pathname;
  }
}

export function arrivedWithCode(pathname: string) {
  return codePath === pathname;
}

export function takeRecoveryCode() {
  if (codePath !== '/reset-password') return false;
  codePath = undefined;
  return true;
}

export function takeEmailAction() {
  const action = emailAction;
  emailAction = null;
  return action;
}
