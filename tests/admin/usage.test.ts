import { readFileSync } from 'node:fs';
import { it, expect, vi } from 'vitest';
import { change, percentage, periods, usageCsv, type UsageReport } from '@/lib/admin/usage';
import { isVerifiedOwner } from '../../supabase/functions/_shared/platform-admin';

const data: UsageReport = {
  play: { matches: 19, players: 16, multiple: 9 },
  days: 7, asOf: '2026-12-14T13:00:00Z', accounts: 42, verified: 40, confirmedNew: 2, activated: 1,
  engaged: 12, previousEngaged: 10, retained: 7, repeat: 5, access: [{ days: 7, signedIn: 8, engaged: 12 }],
  features: [{ feature: 'matches', actions: 49, previous: 28, players: 12 }],
  daily: Array.from({ length: 14 }, (_, i) => ({
    day: '2026-12-' + String(i + 1).padStart(2, '0'), actions: i > 6 ? 7 : 4, signups: i > 10 ? 1 : 0, engaged: 3,
  })),
};

it('uses unique accounts for engagement, sums actions and sign-ups, and handles an empty baseline', () => {
  expect(periods(data)).toMatchObject({ total: { engaged: 12, signups: 3, actions: 49 }, prior: { engaged: 10, signups: 0, actions: 28 } });
  expect(change(12, 10)).toBe('+20%');
  expect(change(0, 10)).toBe('−100%');
  expect(change(3, 0)).toBe('New');
  expect(change(0, 0)).toBe('No change');
  expect(percentage(0, 0)).toBe('—');
});

it('exports both periods, daily counts and feature totals without arbitrary input', () => {
  const csv = usageCsv(data);
  expect(csv).toContain('Current,2026-12-08,2026-12-14,Engaged,12');
  expect(csv).toContain('Previous,2026-12-01,2026-12-07,Actions,28');
  expect(csv).toContain('Feature players,2026-12-08,2026-12-14,Matches recorded,12');
  expect(csv.match(/Daily,/g)).toHaveLength(42);
  expect(() => usageCsv({ ...data, daily: [{ ...data.daily[0], day: '=bad' }, ...data.daily.slice(1)] })).toThrow('invalid');
});

it('checks the authenticated caller at each privileged edge entry point before privileged work', async () => {
  for (const name of ['admin-test-push','preview-transactional-email','create-test-accounts','simulate-league','simulate-ladder-season']) {
    const source = readFileSync('supabase/functions/' + name + '/index.ts', 'utf8');
    expect(source.indexOf('if (!await isVerifiedOwner(req,')).toBeGreaterThan(source.indexOf('.auth.getUser('));
    expect(source).not.toMatch(/SIM_ADMIN_SECRET|caller_user_id|user_roles|has_role/);
  }
  const request = new Request('https://local.test', { headers: { Authorization: 'Bearer example-token' } });
  const call = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json('granted'))
    .mockResolvedValueOnce(Response.json('setup')).mockResolvedValueOnce(Response.json('granted', { status: 403 }))
    .mockResolvedValueOnce(Response.json(true)).mockRejectedValueOnce(new Error('offline'));
  const deps = { url: 'https://local.test', key: 'example-public-key', fetch: call };
  expect(await isVerifiedOwner(new Request(request.url), 'player', deps)).toBe(false);
  expect(call).not.toHaveBeenCalled();
  expect(await isVerifiedOwner(request, 'player', deps)).toBe(true);
  expect(call).toHaveBeenCalledWith('https://local.test/rest/v1/rpc/platform_admin_access', expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer example-token', apikey: 'example-public-key' }),
    body: JSON.stringify({ p_user_id: 'player' }), method: 'POST', redirect: 'error',
  }));
  for (let i = 0; i < 4; i++) expect(await isVerifiedOwner(request, 'player', deps)).toBe(false);
});
