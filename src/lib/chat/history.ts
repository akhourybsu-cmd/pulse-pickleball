export interface ChatCursor {
  created_at: string;
  id: string;
}

// Postgres preserves microseconds. Several rows can share a JS millisecond.
export function compareChatTime(a: string, b: string): number {
  const ms = Date.parse(a) - Date.parse(b);
  if (ms) return ms;
  const fraction = (s: string) => s.match(/\.(\d+)/)?.[1].padEnd(6, '0') ?? '000000';
  return fraction(a).localeCompare(fraction(b));
}

export function compareMessages(a: ChatCursor, b: ChatCursor) {
  return compareChatTime(a.created_at, b.created_at) || a.id.localeCompare(b.id);
}

// Both fields come from server rows, never user-entered text. Match the
// compound order exactly, including a batch that straddles a page boundary.
export function beforeMessage(cursor: ChatCursor) {
  return `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`;
}

/** Fetch newest first. If the app slept through a whole page, bridge back to
 * the last known message before joining these rows to the loaded history. */
export async function readChatWindow<T extends ChatCursor>(
  readPage: (before?: ChatCursor) => Promise<T[]>,
  limit: number,
  anchor?: ChatCursor,
): Promise<T[]> {
  const rows = await readPage();
  let oldest = rows.at(-1);
  while (anchor && oldest && rows.length % limit === 0 && compareMessages(oldest, anchor) > 0) {
    const next = await readPage(oldest);
    if (!next.length || compareMessages(next[0], oldest) >= 0) break;
    rows.push(...next);
    oldest = next.at(-1);
  }
  return rows.reverse();
}
