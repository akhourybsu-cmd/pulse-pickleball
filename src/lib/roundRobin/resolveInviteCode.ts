import { supabase } from '@/integrations/supabase/client';
import { withAuthDeadline } from '@/lib/authDeadline';
import { roundRobinPath } from './sharing';

/** Public, read-only preview. A missing event and a failed connection need different next steps. */
export async function resolveInviteCode(code: string) {
  const { data, error } = await withAuthDeadline((signal) =>
    supabase.rpc('preview_round_robin_by_code', { p_code: code }).abortSignal(signal)
  );
  if (error) {
    if (error.code === '02000' || error.message === 'Invalid invite code') return null;
    throw error;
  }
  return data?.[0]?.event_id ? roundRobinPath(data[0].event_id, code) : null;
}
