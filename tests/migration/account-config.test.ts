import { expect, it, vi } from 'vitest';
import { accountReadiness } from '../../scripts/check-account-config.mjs';

const projectRef = 'rqfqwavhtfwwtmfjnxkx';
const accessToken = 'sbp_test_only';

it('checks only the production Auth endpoint and reports booleans without provider settings', async () => {
  const fetchImpl = vi.fn().mockResolvedValue(Response.json({
    site_url: 'https://pulsepb.com', external_google_enabled: true, external_email_enabled: true,
    mailer_autoconfirm: false, hook_send_email_enabled: true, security_manual_linking_enabled: false,
    hook_send_email_uri: 'https://' + projectRef + '.supabase.co/functions/v1/auth-email-hook',
    private_value: 'withhold',
  }));
  const result = await accountReadiness({ projectRef, accessToken, fetchImpl });
  expect(result['Google sign-in']).toBe(true);
  expect(result['PULSE email hook']).toBe(true);
  expect(result['Manual provider linking']).toBe(false);
  expect(Object.values(result).every(value => typeof value === 'boolean')).toBe(true);
  expect(fetchImpl).toHaveBeenCalledWith('https://api.supabase.com/v1/projects/' + projectRef + '/config/auth',
    expect.objectContaining({ method: 'GET', redirect: 'error' }));
});

it('rejects a different project before any network request and ignores error payloads', async () => {
  const fetchImpl = vi.fn().mockResolvedValue(new Response('withhold', { status: 403 }));
  await expect(accountReadiness({ projectRef: 'other', accessToken, fetchImpl })).rejects.toThrow(/production/);
  expect(fetchImpl).not.toHaveBeenCalled();
  await expect(accountReadiness({ projectRef, accessToken, fetchImpl })).rejects.toThrow('Hosted account settings unavailable.');
});
