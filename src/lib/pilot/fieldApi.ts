import { backendConfig } from '@/integrations/supabase/config';
import type { Lane, Visit, Row, Report } from './model';

export type Session = {
  code: number;
  lane: Lane;
  visit: Visit;
  focus: number[] | null;
  body: Row[] | null;
  until: string;
  revision: number;
  sealed?: false;
};
export type Change = { p_body: Row[] | Report; p_seal: boolean; p_version: number };
const storage = 'pulse.courtside.device.v4';
export function getDevice(invite: string) {
  if (invite) {
    const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) =>
      b.toString(16).padStart(2, '0')
    ).join('');
    try {
      sessionStorage.setItem(storage, key);
    } catch {
      /* Private browsing can be memory only. */
    }
    return key;
  }
  try {
    return sessionStorage.getItem(storage) || '';
  } catch {
    return '';
  }
}
export function forgetDevice() {
  try {
    sessionStorage.removeItem(storage);
  } catch {
    /* Already memory only. */
  }
}
export class FieldError extends Error {}
// No auth client, account cookies, app analytics or service keys on this page.
export async function fieldRequest(
  key: string,
  ticket: string,
  change?: Change
): Promise<Session | { sealed: true }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12000);
  try {
    const response = await fetch(backendConfig.url + '/rest/v1/rpc/field_pilot_v4', {
      method: 'POST',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: ctrl.signal,
      headers: { apikey: backendConfig.publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_key: key, p_ticket: ticket || null, ...change }),
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403)
        throw new FieldError('Access ended. Ask the coordinator for a fresh link.');
      if (response.status === 409)
        throw new FieldError('Another tab saved a change. Reload to recover the last saved sheet.');
      if (response.status === 400)
        throw new FieldError('Check this sheet with the coordinator before continuing.');
      throw new Error('Network');
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}
