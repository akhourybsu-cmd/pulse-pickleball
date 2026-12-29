import { afterEach, describe, expect, it, vi } from 'vitest';
import { captureAuthArrival, takeEmailAction } from '@/lib/authArrival';
import { hasPendingAuthCallback } from '@/lib/authCallback';
import { buildPulseEmailUrl } from '../../supabase/functions/_shared/auth-email-links';
import { deliveryOutcome } from '../../supabase/functions/_shared/email-events';
import { deliverAuthEmail, sendViaResend } from '../../supabase/functions/_shared/resend';

const issuer = 'https://rqfqwavhtfwwtmfjnxkx.supabase.co';
const base = 'https://pulsepb.com';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  captureAuthArrival(new URL(base), vi.fn());
});

describe('handoffs between PULSE, Supabase and the mailbox', () => {
  it.each(['signup', 'recovery'])('keeps the %s credential in a fragment until PULSE can remove it before routing', type => {
    const path = type === 'signup' ? '/auth' : '/reset-password';
    const redirect = '/player/community/join/EXAMPLE';
    const target = base + path + '?' + new URLSearchParams({ redirect, confirm: '1', extra: 'omit' });
    const url = new URL(buildPulseEmailUrl(issuer, type, 'one-use+hash/=', target));
    expect(url.origin + url.pathname).toBe(base + '/auth/confirm');
    expect(url.searchParams.get('redirect')).toBe(redirect);
    expect(url.searchParams.size).toBe(1);
    const replace = vi.fn();
    captureAuthArrival(url, replace);
    expect(replace).toHaveBeenCalledOnce();
    expect(replace.mock.calls[0][0]).not.toMatch(/hash|token|one-use/);
    expect(new URL(replace.mock.calls[0][0], base).pathname).toBe(type === 'signup' ? '/auth/confirm' : '/reset-password');
    expect(takeEmailAction()).toEqual({ type, token_hash: 'one-use+hash/=' });
    expect(takeEmailAction()).toBeNull();
  });
  it.each(['https://pulsepb.com.example.test/auth','https://other.example.test/auth','http://pulsepb.com/auth',base + '/profile'])('never sends a first-party token to %s', target => {
    const url = new URL(buildPulseEmailUrl(issuer, 'signup', 'one-use', target + '?confirm=1'));
    expect(url.origin + url.pathname).toBe(issuer + '/auth/v1/verify');
    expect(url.hash).toBe('');
  });
  it('keeps old clients on the existing Supabase verification URL until the web update arrives', () => {
    const link = new URL(buildPulseEmailUrl(issuer, 'recovery', 'test', base + '/reset-password'));
    expect(link.origin + link.pathname).toBe(issuer + '/auth/v1/verify');
  });
  it('does not move another project’s credentials to production', () => {
    const staging = 'https://fixture.supabase.co';
    const url = new URL(buildPulseEmailUrl(staging, 'recovery', 'test', base + '/reset-password?confirm=1'));
    expect(url.origin).toBe(staging);
  });
  it('recognizes an exchange that finished before the router loaded', () => {
    captureAuthArrival(new URL(base + '/auth?code=fake'), vi.fn());
    expect(hasPendingAuthCallback(base + '/auth')).toBe(true);
    expect(hasPendingAuthCallback(base + '/player/play?code=event')).toBe(false);
  });
  it('routes a legacy recovery callback on the homepage to the reset form', () => {
    const replace = vi.fn();
    captureAuthArrival(new URL(base + '/#type=recovery&access_token=fixture'), replace);
    expect(replace).toHaveBeenCalledWith('/reset-password#type=recovery&access_token=fixture');
  });
});

describe('Resend acceptance and webhook semantics', () => {
  const email = { to: 'fixture@example.test', from: 'support@pulsepb.com', html: '<p>test</p>', subject: 'test', idempotencyKey: 'auth/test' };
  const mockProvider = (status: number, body: object) => {
    vi.stubGlobal('Deno', { env: { get: () => 'test' } });
    const send = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Retry-After': '32' } }));
    vi.stubGlobal('fetch', send);
    return send;
  };
  it('uses provider IDs and sends a stable idempotency key for retries', async () => {
    const send = mockProvider(200, { id: 'provider-id' });
    const log = vi.fn().mockResolvedValue({ error: null });
    await deliverAuthEmail(email, 'recovery', log);
    expect(send.mock.calls[0][1].headers['Idempotency-Key']).toBe('auth/test');
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ status: 'sent', message_id: 'provider-id' }));
  });
  it('does not resend when only the log fails', async () => {
    const send = mockProvider(200, { id: 'accepted' });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const log = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(deliverAuthEmail(email, 'signup', log)).resolves.toBeUndefined();
    expect(send).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledOnce();
  });
  it('rejects a missing provider ID, and keeps private response content out of errors and logs', async () => {
    mockProvider(200, {});
    await expect(sendViaResend(email)).rejects.toThrow('Missing Resend');
    mockProvider(429, { message: 'private response detail' });
    const log = vi.fn().mockResolvedValue({ error: null });
    await expect(deliverAuthEmail(email, 'mfa', log)).rejects.toMatchObject({
      status: 429, retryAfterSeconds: 32, message: 'Resend send failed (429)',
    });
    expect(log.mock.calls[0][0].status).toBe('failed');
    expect(JSON.stringify(log.mock.calls)).not.toContain('private response');
  });
  it('does not suppress recipients for ordinary delivery updates', () => {
    for (const type of ['email.delivered','email.delivery_delayed','email.failed']) expect(deliveryOutcome(type)?.reason).toBeNull();
    expect(deliveryOutcome('email.bounced')?.reason).toBe('bounce');
    expect(deliveryOutcome('email.complained')?.reason).toBe('complaint');
    expect(deliveryOutcome('email.sent')).toBeNull();
  });
});
