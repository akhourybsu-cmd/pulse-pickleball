import { APP_VERSION } from '@/config/version';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { campaignTags, optedIn, reportFailure, setMeasurement, trackStep } from '@/lib/launchHealth';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
const storage = new Map<string, string>();
beforeEach(() => {
  storage.clear();
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
  vi.stubGlobal('window', {});
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  });
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('restricts source and campaign labels to known codes without forwarding personal data', () => {
  expect(campaignTags('?utm_source=Instagram&utm_campaign=pilot-a&email=anything&save=draft')).toEqual({ source: 'instagram', campaign: 'pilot-a' });
  expect(campaignTags('?utm_source=google&utm_campaign=p120')).toEqual({ source: 'google', campaign: 'p120' });
  expect(campaignTags('?utm_source=me@example.test&utm_campaign=%2Fplayers%2F1234')).toEqual({ source: 'other', campaign: 'other' });
  expect(campaignTags('')).toEqual({ source: 'direct', campaign: 'none' });
});
it('waits for consent, retries a network failure, deduplicates saves and stops immediately on withdrawal', async () => {
  trackStep('landed');
  expect(storage.size).toBe(0);
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockRejectedValueOnce(new Error('offline'));
  expect(setMeasurement(true)).toBe(true);
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  trackStep('started');
  trackStep('completed');
  trackStep('saved');
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(5));
  trackStep('saved');
  trackStep('landed');
  expect(rpc.mock.calls.map(([, payload]) => payload.p_step)).toEqual(['landed','landed','started','completed','saved']);
  const visit = rpc.mock.calls[0][1].p_visit;
  expect(rpc.mock.calls[4][1]).toEqual({p_visit: visit, p_step: 'saved', p_source: 'direct', p_campaign: 'none'});
  expect(setMeasurement(false)).toBe(true);
  trackStep('verified');
  expect(storage.size).toBe(0);
  expect(rpc).toHaveBeenCalledTimes(5);
});
it('expires on day seven and honors browser privacy signals and blocked storage', async () => {
  vi.useFakeTimers();
  expect(setMeasurement(true)).toBe(true);
  vi.setSystemTime(Date.now() + 7 * 86400000);
  expect(optedIn()).toBe(false);
  expect(storage.size).toBe(0);
  for (const headers of [{ globalPrivacyControl: true }, { doNotTrack: '1' }]) {
    vi.stubGlobal('navigator',headers);
    expect(setMeasurement(true)).toBe(false);
  }
  vi.stubGlobal('navigator',{});
  vi.stubGlobal('localStorage', { getItem() { throw Error('denied'); }, setItem() { throw Error('denied'); } });
  expect(setMeasurement(true)).toBe(false);
  trackStep('saved');
  expect(rpc).not.toHaveBeenCalled();
});
it('ignores a late acknowledgement after opt-out', async () => {
  let finish!: (v: {data: boolean}) => void;
  rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  setMeasurement(true);
  await vi.waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  trackStep('started');
  setMeasurement(false);
  finish({data: true});
  await Promise.resolve();
  expect(storage.size).toBe(0);
  expect(rpc).toHaveBeenCalledTimes(1);
});
it('sends only a bounded operational counter independently of measurement', async () => {
  vi.stubGlobal('window', {location:{pathname:'/skill-assessment',search:'?save=discard'}});
  await reportFailure('save');
  await reportFailure('save');
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith('record_launch_failure', { p_kind: 'save', p_area: 'assessment', p_version: APP_VERSION });
  expect(storage.size).toBe(0);
});
