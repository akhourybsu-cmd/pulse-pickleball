import { supabase } from '@/integrations/supabase/client';
import { APP_VERSION } from '@/config/version';

// First touch is kept in memory only until the visitor opts in. Never forward
// a full URL, referrer, error, answer, account ID or unrecognized tag.
export const sources = ['instagram', 'facebook', 'meta', 'google', 'tiktok', 'email', 'partner', 'qr'];
export const campaigns = ['pilot', 'pilot-a', 'pilot-b', 'doubles', 'assessment', 'signup', 'league', 'organizers'];
const steps = ['landed', 'started', 'completed', 'verified', 'saved'] as const;
export type LaunchStep = typeof steps[number];
export type FailureKind = 'render' | 'signup' | 'resend' | 'reset' | 'save';
export interface HealthSummary {
  campaigns: Array<{ source: string; campaign: string } & Record<LaunchStep, number>>;
  email: Record<string, number>;
  authEmail?: Record<string, { accepted: number; delivered: number; failed: number }>;
  openReports: number;
  latest: { area: string; version: string; kind: FailureKind } | null;
  failures: Partial<Record<FailureKind, number>>;
}
const key = 'pulse.measurement.v1';
const week = 7 * 86400000;
type Visit = {
  visit: string; source: string; campaign: string; expires: number;
  pending: LaunchStep[]; sent: LaunchStep[];
};
function tags(source = '', campaign = '') {
  return {
    source: !source || source === 'direct' ? 'direct' : sources.includes(source) ? source : 'other',
    campaign: !campaign || campaign === 'none' ? 'none'
      : campaigns.includes(campaign) || /^p[0-9]{3}$/.test(campaign) ? campaign : 'other',
  };
}
export function campaignTags(search: string) {
  const params = new URLSearchParams(search);
  return tags(params.get('utm_source')?.toLowerCase(), params.get('utm_campaign')?.toLowerCase());
}
const entry = campaignTags(typeof window === 'undefined' ? '' : window.location?.search ?? '');
export function measurementBlocked() {
  if (typeof navigator === 'undefined') return true;
  return navigator.doNotTrack === '1' || ('globalPrivacyControl' in navigator && !!navigator.globalPrivacyControl);
}
function read(): Visit | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const v: Visit = JSON.parse(raw);
    if (measurementBlocked() || !Number.isFinite(v.expires) || Date.now() >= v.expires ||
        v.expires > Date.now() + week || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v.visit) ||
        !Array.isArray(v.sent) || !Array.isArray(v.pending)) {
      localStorage.removeItem(key);
      return null;
    }
    return { ...v, ...tags(v.source, v.campaign) };
  } catch { return null; }
}
function write(value: Visit) {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
}
export function optedIn() { return !!read(); }
export function setMeasurement(enabled: boolean) {
  try {
    if (!enabled) localStorage.removeItem(key);
    else if (!measurementBlocked() && !read()) {
      // Some private browsers permit writes but throw on every read.
      localStorage.getItem(key);
      if (!write({ ...entry, visit: crypto.randomUUID(), expires: Date.now() + week, pending: ['landed'], sent: [] })) return false;
      void flush();
    }
    return optedIn() === enabled;
  } catch { return false; }
}

// Re-read before each request and acknowledgement so late responses cannot
// undo an opt-out or erase a different step from an email confirmation tab.
const sending = new Set<string>();
async function flush() {
  const initial = read();
  if (!initial?.pending.length || sending.has(initial.visit)) return;
  sending.add(initial.visit);
  try {
    // Collect steps from the same interaction, then recheck consent and expiry
    // immediately before dispatch, even if the client is already loaded.
    await Promise.resolve();
    for (const step of steps) {
      const v = read();
      if (v?.visit !== initial.visit || !v.pending.includes(step)) continue;
      const { error, data } = await supabase.rpc('record_launch_step', {
        p_visit: v.visit, p_source: v.source, p_campaign: v.campaign, p_step: step,
      });
      if (error || !data) continue;
      const latest = read();
      if (latest?.visit !== v.visit) return;
      latest.pending = latest.pending.filter(s => s !== step);
      if (!latest.sent.includes(step)) latest.sent.push(step);
      write(latest);
    }
  } catch { /* Retry pending steps on the next step or page load. */ }
  finally { sending.delete(initial.visit); }
}
export function trackStep(step: LaunchStep) {
  const v = read();
  if (!v) return;
  if (!v.sent.includes(step) && !v.pending.includes(step)) {
    v.pending.push(step);
    if (!write(v)) return;
  }
  void flush();
}

const reported = new Set<FailureKind>();
export async function reportFailure(kind: FailureKind) {
  if (typeof window === 'undefined' || reported.has(kind)) return;
  reported.add(kind);
  try {
    const path = window.location?.pathname;
    const area = path === '/' ? 'home' : path === '/skill-assessment' ? 'assessment'
      : path === '/auth' || path === '/reset-password' || path === '/auth/confirm' ? 'account' : 'app';
    await supabase.rpc('record_launch_failure', { p_kind: kind, p_area: area, p_version: APP_VERSION });
  } catch { /* Diagnostics must never interrupt recovery. */ }
}
