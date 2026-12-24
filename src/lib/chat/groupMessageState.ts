import type { GroupMessage } from '@/hooks/useGroupChat';
import { compareMessages } from './history';

export const groupChatKey = (groupId?: string, viewer?: string | null) =>
  ['group-messages', groupId, viewer] as const;

export function groupMessageKey(row: GroupMessage) {
  const local = row.client_id ?? row._clientId;
  return local ? row.user_id + ':' + local : row.id;
}

/** Both the insert response and the socket confirm the same local bubble.
 * Prefer a row already updated by a later edit, reaction or pin. */
export function deliverGroupMessage(current: GroupMessage[], row: GroupMessage) {
  const existing = current.find(message => message.id === row.id);
  const optimistic = row.client_id && current.find(message =>
    message.user_id === row.user_id && message._clientId === row.client_id);
  if (existing && !optimistic) return current;
  const next = optimistic ? current.filter(message => message !== optimistic) : current.slice();
  if (!existing) next.push({
    ...row,
    _status: 'sent',
    profile: row.profile ?? current.find(message => message.user_id === row.user_id && message.profile)?.profile,
    reactions: row.reactions ?? [],
  });
  return next.sort(compareMessages);
}

/** Retain scrollback and changes received while the newest page was in flight.
 * An authoritative page can remove older deleted rows within its own range. */
export function mergeGroupWindow(
  before: GroupMessage[], current: GroupMessage[], page: GroupMessage[], limit: number,
) {
  const original = new Map(before.map(row => [row.id, row]));
  const now = new Map(current.map(row => [row.id, row]));
  const confirmed = new Set(page.map(groupMessageKey));
  const merged = page.flatMap(row => {
    const cached = now.get(row.id);
    if (!cached) return original.has(row.id) ? [] : [row];
    if (cached === original.get(row.id)) return [row];
    // Profiles may arrive after the message. Keep live edits and reaction changes.
    return [{ ...cached, profile: cached.profile ?? row.profile }];
  });
  for (const row of current) {
    if (confirmed.has(groupMessageKey(row))) continue;
    if (row._clientId || !original.has(row.id) ||
        (page.length >= limit && compareMessages(row, page[0]) < 0)) merged.push(row);
  }
  return merged.sort(compareMessages);
}
