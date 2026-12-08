import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mock = vi.hoisted(() => ({ from: vi.fn(), toast: vi.fn(), result: vi.fn(), filter: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: mock.from } }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mock.toast }) }));
vi.mock('@/hooks/useAuthState', () => ({ useAuthState: () => ({ user: { id: 'organizer' } }) }));

import { useGroupMembers, type GroupMemberWithProfile } from '@/hooks/useGroupMembers';

const pending: GroupMemberWithProfile = {
  id: 'membership', group_id: 'community', user_id: 'entrant', role: 'member', status: 'pending',
  joined_at: '2026-12-08', last_read_at: null,
  profile: { id: 'entrant', display_name: 'Jules', full_name: 'Jules Doe', avatar_url: null, current_rating: null, gender: null },
};
const key = ['group-members', 'community', 'organizer'];
let store: QueryClient;
let rendered: ReactTestRenderer;
let roster: ReturnType<typeof useGroupMembers>;
function Harness() {
  roster = useGroupMembers('community');
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  store = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  store.setQueryData(key, { members: [], pendingMembers: [pending] });
  mock.from.mockImplementation(() => {
    const chain = {
      select: () => chain, update: () => chain,
      eq: (...filter: [string, string]) => { mock.filter(...filter); return chain; },
      order: () => chain,
      range: async () => ({ data: [pending], error: null }),
      in: async () => ({ data: [pending.profile], error: null }),
      maybeSingle: mock.result,
    };
    return chain;
  });
  act(() => {
    rendered = create(<QueryClientProvider client={store}><Harness /></QueryClientProvider>);
  });
});

afterEach(() => {
  act(() => rendered.unmount());
  store.clear();
});

it('keeps the request and reports a stale or denied approval when no row changed', async () => {
  mock.result.mockResolvedValue({ data: null, error: null });
  await act(async () => {
    await expect(roster.approveMember(pending.id)).rejects.toThrow('This membership changed');
  });
  expect(store.getQueryData(key)).toMatchObject({ members: [], pendingMembers: [pending] });
  expect(mock.toast).toHaveBeenCalledOnce();
  expect(mock.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: 'destructive' }));
});

it('moves a request into the roster only after a scoped, successful write', async () => {
  mock.result.mockResolvedValue({ data: { id: pending.id }, error: null });
  await act(async () => { await roster.approveMember(pending.id); });
  expect(mock.filter.mock.calls).toEqual([
    ['group_id', 'community'], ['id', 'membership'], ['role', 'member'], ['status', 'pending'],
  ]);
  expect(store.getQueryData(key)).toMatchObject({ members: [{ id: pending.id, status: 'active' }], pendingMembers: [] });
});
