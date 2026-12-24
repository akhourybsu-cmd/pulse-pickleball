import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGroupChat, type GroupMessage } from '@/hooks/useGroupChat';
import { useGroupRealtime } from '@/hooks/useGroupRealtime';
import { useChatReadReceipt } from '@/hooks/useChatReadReceipt';
import { groupChatKey } from '@/lib/chat/groupMessageState';

const mocks = vi.hoisted(() => ({ from: vi.fn(), channel: vi.fn(), remove: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { from: mocks.from, channel: mocks.channel, removeChannel: mocks.remove },
}));
vi.mock('@/hooks/useAuthState', () => ({ useAuthState: () => ({ user: { id: 'me' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const row = (i: number): GroupMessage => ({
  id: String(i).padStart(4, '0'), user_id: 'alex', group_id: 'crew', content: 'Game ' + i,
  created_at: '2026-09-10T12:00:00Z', updated_at: '2026-09-10T12:00:00Z',
});
const key = groupChatKey('crew', 'me');
let client: QueryClient, view: ReactTestRenderer;
let status: (value: string) => void;
const listeners = new Map<string, (payload: unknown) => void>();
let history: GroupMessage[];
let fetchAuthor: () => Promise<unknown>;
let queue: ReturnType<typeof useChatReadReceipt>;

function Screen() {
  useGroupRealtime('crew');
  useGroupChat('crew');
  queue = useChatReadReceipt('crew', 'me');
  return null;
}

beforeEach(async () => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  listeners.clear();
  history = [row(0)];
  fetchAuthor = async () => null;
  mocks.channel.mockImplementation(() => {
    const channel = {
      on: (_method: string, spec: { table: string; event: string }, listener: (payload: unknown) => void) => {
        listeners.set(spec.table + ':' + spec.event, listener);
        return channel;
      },
      subscribe: (notify: typeof status) => { status = notify; return channel; },
    };
    return channel;
  });
  mocks.from.mockImplementation((table: string) => {
    let first = '9999', limit = 100;
    const q = {
      select: () => q, eq: () => q, in: () => q, order: () => q, abortSignal: () => q,
      maybeSingle: async () => ({ data: await fetchAuthor(), error: null }),
      limit: (count: number) => { limit = count; return q; },
      or: (filter: string) => { first = filter.split('id.lt.')[1].slice(0, -1); return q; },
      then: (done: (value: unknown) => void) => done({ error: null, data: table === 'group_messages'
        ? history.filter(item => item.id < first).slice(-limit).reverse() : [] }),
    };
    return q;
  });

  await act(async () => {
    view = create(<QueryClientProvider client={client}><Screen /></QueryClientProvider>);
  });
});
afterEach(() => {
  act(() => view.unmount());
  client.clear();
  vi.useRealTimers();
});

const messages = () => client.getQueryData<GroupMessage[]>(key)!;
const insert = (message: GroupMessage) => listeners.get('group_messages:INSERT')!({ new: message });

it('shows a burst before profile resolution, looks up once, and respects deletion during hydration', async () => {
  let finish!: (result: unknown) => void;
  fetchAuthor = vi.fn(() => new Promise(resolve => { finish = resolve; }));
  act(() => {
    insert(row(1));
    insert(row(2));
    insert({ ...row(3), group_id: 'other' });
  });
  expect(messages().map(item => item.id)).toEqual(['0000', '0001', '0002']);
  expect(fetchAuthor).toHaveBeenCalledTimes(1);
  act(() => listeners.get('group_messages:DELETE')!({ old: { id: '0001' } }));
  await act(async () => { finish({ id: 'alex', display_name: 'Alex' }); });
  expect(messages().map(item => item.id)).toEqual(['0000', '0002']);
  expect(messages()[1].profile?.display_name).toBe('Alex');
});

it('fills a missed page even if the latest live event wins the race to reconnect', async () => {
  history = Array.from({ length: 118 }, (_, i) => row(i));
  await act(async () => {
    status('CHANNEL_ERROR');
    insert(row(117));
    status('SUBSCRIBED');
  });
  expect(messages().map(item => item.id)).toEqual(history.map(item => item.id));
});

it('removes other players’ reactions using the old key in the delete payload', () => {
  const event = listeners.get('group_message_reactions:*')!;
  const reaction = { message_id: '0000', user_id: 'alex', emoji: '🙌' };
  act(() => event({ eventType: 'INSERT', new: reaction }));
  expect(messages()[0].reactions).toMatchObject([{ count: 1 }]);
  act(() => event({ eventType: 'DELETE', old: reaction, new: {} }));
  expect(messages()[0].reactions).toEqual([]);
});

it('batches automatic read updates and flushes the last visible one on navigation', () => {
  vi.useFakeTimers();
  const write = vi.fn();
  for (let i = 0; i < 12; i++) queue(() => write(i));
  vi.advanceTimersByTime(230);
  expect(write.mock.calls).toEqual([[11]]);
  queue(() => write(12));
  act(() => view.unmount());
  vi.advanceTimersByTime(1000);
  expect(write.mock.calls).toEqual([[11], [12]]);
});
