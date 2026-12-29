import type { Session, SupabaseClient } from '@supabase/supabase-js';
import type { MfaStatus } from './mfa';
import { withAuthDeadline } from './authDeadline';
import { takeRecoveryCode } from './authArrival';

type RecoveryAuth = Pick<SupabaseClient['auth'], 'initialize' | 'setSession' | 'getSession' | 'verifyOtp'>;
type Marker = Pick<MfaStatus, 'userId' | 'sessionId'> & { expires: number };
const markerKey = 'pulse.recovery.v1';
const invalidLink = () => new Error('Please request a new password reset link.');
const authParameters = [
  'access_token', 'refresh_token', 'provider_token', 'provider_refresh_token',
  'expires_in', 'expires_at', 'token_type', 'type', 'code', 'state',
  'error', 'error_code', 'error_description', 'token_hash',
];

// A tab may resume a verified recovery after reload. Store no bearer token,
// email address or password. Recheck against the live session before writing.
function readMarker(): Marker | null {
  try { return JSON.parse(sessionStorage.getItem(markerKey) ?? 'null'); }
  catch { return null; }
}

export function forgetRecovery() {
  try { sessionStorage.removeItem(markerKey); } catch { /* Storage blocked. */ }
}

export function matchesRecovery(marker: Marker, status: MfaStatus) {
  return marker.expires > Date.now() && marker.userId === status.userId && marker.sessionId === status.sessionId;
}

export async function preparePasswordRecovery(
  auth: RecoveryAuth,
  readUrl: () => string,
  replaceUrl: (path: string) => void,
  getStatus: () => Promise<MfaStatus>,
  tokenHash?: string,
) {
  const url = new URL(readUrl());
  const hash = new URLSearchParams(url.hash.slice(1));
  const get = (name: string) => hash.get(name) ?? url.searchParams.get(name);
  const code = takeRecoveryCode() || get('code');
  const access = get('access_token');
  const refresh = get('refresh_token');
  const previous = readMarker();
  const callback = tokenHash || code || authParameters.some(key => hash.has(key) || url.searchParams.has(key));
  if (callback) forgetRecovery();

  try {
    return await withAuthDeadline(async signal => {
      if (get('error') || get('error_code') || get('error_description') || get('token_hash') ||
        (get('type') && get('type') !== 'recovery')) throw invalidLink();

      let session: Session | null;
      if (tokenHash) {
        const { data, error } = await auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
        if (error) throw error;
        session = data.session;
      } else if (access || refresh) {
        // Legacy admin links return implicit credentials even on a PKCE client.
        if (!access || !refresh || get('type') !== 'recovery' || code) throw invalidLink();
        const { data, error } = await auth.setSession({ access_token: access, refresh_token: refresh });
        if (error) throw invalidLink();
        session = data.session;
      } else {
        if (!code && (callback || !previous || previous.expires <= Date.now())) throw invalidLink();
        const { error } = await auth.initialize();
        const remaining = new URL(readUrl());
        if (signal.aborted || error || remaining.searchParams.has('code') ||
          new URLSearchParams(remaining.hash.slice(1)).has('code')) throw invalidLink();
        const result = await auth.getSession();
        if (result.error) throw invalidLink();
        session = result.data.session;
      }
      if (signal.aborted || !session?.user?.id) throw invalidLink();
      const status = await getStatus();
      if (signal.aborted || session.user.id !== status.userId ||
        (!callback && (!previous || !matchesRecovery(previous, status)))) throw invalidLink();
      const marker: Marker = {
        userId: status.userId, sessionId: status.sessionId,
        expires: callback ? Date.now() + 15 * 60_000 : previous!.expires,
      };
      try { sessionStorage.setItem(markerKey, JSON.stringify(marker)); } catch { /* Current page still works. */ }
      return { marker, status, email: session.user.email ?? '' };
    }, 25_000);
  } finally {
    const cleaned = new URL(readUrl());
    if (cleaned.pathname === url.pathname) {
      authParameters.forEach(name => cleaned.searchParams.delete(name));
      replaceUrl(cleaned.pathname + cleaned.search);
    }
  }
}
