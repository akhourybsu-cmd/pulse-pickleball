import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GroupMessage } from '@/hooks/useGroupChat';
import { beforeMessage, compareChatTime, compareMessages, readChatWindow } from '@/lib/chat/history';
import { deliverGroupMessage, groupChatKey, groupMessageKey, mergeGroupWindow } from '@/lib/chat/groupMessageState';
import { watchChatConnection } from '@/lib/chat/liveSync';

const make = (id: string, changes: Partial<GroupMessage> = {}): GroupMessage => ({
  id, user_id: 'sam', group_id: 'club', content: 'Ready?',
  created_at: '2026-09-24T10:00:00.123456Z', updated_at: '2026-09-24T10:00:00.123456Z',
  ...changes,
});

describe('chat history', () => {
  it('breaks ties using database precision and the same secondary key as the query', () => {
    const row = make('a');
    expect(compareChatTime('2026-09-24T10:00:00.123457Z', row.created_at)).toBeGreaterThan(0);
    expect(compareChatTime('2026-09-24T11:00:00.123456+01:00', row.created_at)).toBe(0);
    expect(compareMessages(row, make('b'))).toBeLessThan(0);
    expect(beforeMessage(row)).toBe(`created_at.lt.${row.created_at},and(created_at.eq.${row.created_at},id.lt.a)`);
  });

  it('bridges a multi-page backlog even if every row has the same timestamp', async () => {
    const rows = Array.from({ length: 137 }, (_, index) => make(String(index).padStart(3, '0')));
    const read = vi.fn(async (cursor?: { id: string }) => rows.filter(row => !cursor || row.id < cursor.id).reverse().slice(0, 40));
    expect(await readChatWindow(read, 40, rows[19])).toEqual(rows.slice(17));
    expect(read).toHaveBeenCalledTimes(3);
    expect(await readChatWindow(read, 40)).toEqual(rows.slice(-40));
    expect(read).toHaveBeenCalledTimes(4);
  });
});

describe('group delivery', () => {
  const pending = make('temp-abc', { client_id: 'abc', _clientId: 'abc', _status: 'sending' });
  const server = make('stored', { client_id: 'abc' });

  it('keeps accounts and local ids separate, including simultaneous identical messages', () => {
    expect(groupChatKey('team', 'sam')).not.toEqual(groupChatKey('team', 'alex'));
    const other = make('other', { client_id: 'abc', user_id: 'alex' });
    const first = deliverGroupMessage([pending], other);
    expect(first).toHaveLength(2);
    const ack = deliverGroupMessage(first, server);
    expect(ack.map(row => row.id)).toEqual(['other', 'stored']);
    expect(groupMessageKey(ack[1])).toBe(groupMessageKey(pending));
    expect(deliverGroupMessage(ack, server)).toBe(ack);
  });

  it('keeps a live edit when the original acknowledgement arrives after it', () => {
    const edited = { ...server, content: 'Updated' };
    expect(deliverGroupMessage([edited], server)).toEqual([edited]);
  });

  it('retains scrollback, pending and failed rows through refresh and confirms a lost reply', () => {
    const failed = make('temp-b', { _clientId: 'b', _status: 'failed' });
    const before = [make('a'), make('b'), make('c'), pending, failed];
    const merged = mergeGroupWindow(before, before, [make('c'), server], 2);
    expect(merged.map(row => row.id)).toEqual(['a', 'b', 'c', 'stored', 'temp-b']);
    expect(merged.at(-1)?._status).toBe('failed');
  });

  it('does not resurrect a deletion or overwrite a reaction received during a read', () => {
    const before = [make('a'), make('b'), make('c')];
    const reaction = make('b', { reactions: [{ emoji: '🙌', count: 1, hasReacted: false }] });
    const after = [reaction, make('c'), make('d')];
    expect(mergeGroupWindow(before, after, before, 100)).toEqual(after);
    expect(mergeGroupWindow(before, before, before.slice(1), 100)).toEqual(before.slice(1));
  });
});

describe('connection recovery', () => {
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  function mount() {
    vi.useFakeTimers();
    const win = Object.assign(new EventTarget(), { navigator: { onLine: true } });
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);
    const read = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
    const state = vi.fn();
    const live = watchChatConnection(read, state);
    return { win, doc, read, live, state };
  }

  it('catches up on restore and reconnect, with no background or healthy polling', async () => {
    const { win, doc, live, read, state } = mount();
    live.status('SUBSCRIBED');
    await vi.advanceTimersByTimeAsync(60000);
    expect(read).toHaveBeenCalledTimes(1);
    live.status('CHANNEL_ERROR');
    await vi.advanceTimersByTimeAsync(6000);
    expect(read).toHaveBeenCalledTimes(2);
    expect(state).toHaveBeenLastCalledWith('reconnecting');
    win.navigator.onLine = false;
    win.dispatchEvent(new Event('offline'));
    await vi.advanceTimersByTimeAsync(12000);
    expect(state).toHaveBeenLastCalledWith('offline');
    expect(read).toHaveBeenCalledTimes(2);
    win.navigator.onLine = true;
    win.dispatchEvent(new Event('online'));
    live.status('SUBSCRIBED');
    await vi.advanceTimersByTimeAsync(12000);
    expect(read).toHaveBeenCalledTimes(3);
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    live.schedule();
    await vi.advanceTimersByTimeAsync(500);
    expect(read).toHaveBeenCalledTimes(3);
    doc.visibilityState = 'visible';
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(Object.assign(new Event('pageshow'), { persisted: true }));
    await vi.advanceTimersByTimeAsync(200);
    expect(read).toHaveBeenCalledTimes(4);
    live.close();
    live.status('SUBSCRIBED');
    win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(60000);
    expect(read).toHaveBeenCalledTimes(4);
  });

  it('keeps a sustained stream moving and serializes refreshes behind a slow request', async () => {
    const { live, read } = mount();
    let finish!: () => void;
    read.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    for (let i = 0; i < 12; i++) {
      live.schedule();
      await vi.advanceTimersByTimeAsync(60);
    }
    expect(read).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(400);
    expect(read).toHaveBeenCalledTimes(2);
    live.close();
  });
});
