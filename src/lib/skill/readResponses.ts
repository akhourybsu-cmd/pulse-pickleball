import { supabase } from '@/integrations/supabase/client';
import { assessmentBank } from './banks';
import { validResponse } from './model';
import type { Responses } from './scoring';

/** Read only the owner's answers for this attempt, with their original scale. */
export async function readResponses(id: string, version: number, signal: AbortSignal): Promise<Responses> {
  const { data, error } = await supabase.from('skill_assessment_responses' as never)
    .select('item_key, response_key').eq('attempt_id', id).abortSignal(signal);
  if (error) throw error;
  const bank = assessmentBank(version);
  const answers: Responses = {};
  for (const row of (data ?? []) as unknown as { item_key: string; response_key: unknown }[]) {
    if (validResponse(version, row.response_key) && bank.some(i => i.active && i.itemKey === row.item_key)) {
      answers[row.item_key] = row.response_key;
    }
  }
  return answers;
}
