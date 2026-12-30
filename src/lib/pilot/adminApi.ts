import { supabase } from '@/integrations/supabase/client';
import type { Study } from './model';

type Command = 'list' | 'enroll' | 'issue' | 'withdraw' | 'revoke' | 'close' | 'return';
type Result = { ticket?: string; until?: string };
type PilotRpc = {
  rpc(
    name: 'admin_pilot_v4',
    params: { p_action: Command; p_code?: number; p_args?: object }
  ): PromiseLike<{ data: unknown; error: unknown }>;
};
export async function pilotCommand(action: Command, code?: number, args?: object) {
  const { data, error } = await (supabase as unknown as PilotRpc).rpc('admin_pilot_v4', {
    p_action: action,
    p_code: code,
    p_args: args,
  });
  if (error) throw error;
  return data as Result;
}
export const loadStudy = () => pilotCommand('list') as Promise<Study>;
