import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { createRoutePreloader, playerRouteTemplate } from '@/lib/navigation/routeWarmup';
import { fetchUserRoundRobinEvents, type RoundRobinUserEventEntry } from '@/lib/roundRobin/userEvents';
import { groupRoundRobins, usePlayerRoundRobins } from '@/hooks/usePlayerRoundRobins';
import { PlayerEventList } from '@/components/round-robin/PlayerEventList';

vi.mock('@/lib/roundRobin/userEvents', () => ({ fetchUserRoundRobinEvents: vi.fn() }));

it('warms one chunk per destination across input methods and retries failed imports', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({});
  const preload = createRoutePreloader({ '/round-robin/:id': load });
  const first = preload(playerRouteTemplate('/round-robin/one'));
  expect(preload(playerRouteTemplate('/round-robin/two'))).toBe(first);
  await first;
  expect(load).toHaveBeenCalledOnce();
  await preload(playerRouteTemplate('/round-robin/one'));
  await preload(playerRouteTemplate('/round-robin/two'));
  expect(load).toHaveBeenCalledTimes(2);
  expect(preload(playerRouteTemplate('/round-robin/create'))).toBeUndefined();
  expect(preload(playerRouteTemplate('/round-robin/one/kiosk'))).toBeUndefined();
  expect(playerRouteTemplate('/player/messages')).toBe('/player/social');
  expect(playerRouteTemplate('/player/messages/chat')).toBe('/player/messages/:conversationId');
  expect(playerRouteTemplate('/player/leagues/123')).toBe('/player/leagues/:leagueId');
  expect(playerRouteTemplate('/player/leagues/123/manage')).toBe('/player/leagues/123/manage');
});

type Row = RoundRobinUserEventEntry;

function entry(id: string, status: Row['event']['status'], day: number, role: Row['role'] = 'player'): Row {
  return {
    role,
    event: {
      id, name: id, status, date: '2026-08-' + day, organizer_id: 'organizer',
      current_round: status === 'live' ? 2 : null, num_rounds: 5, num_courts: 4, voided: false,
    },
  };
}

it('puts live rounds first, counts a playing host once, and keeps voided rounds out of play', () => {
  const cancelled = entry('cancelled', 'live', 19);
  cancelled.event.voided = true;
  const entries = [
    entry('late', 'draft', 24), entry('hosted', 'live', 20, 'host'), entry('hosted', 'live', 20),
    cancelled, entry('early', 'draft', 21), entry('finished', 'completed', 16), entry('void', 'voided', 18),
  ];
  const result = groupRoundRobins(entries);
  expect(result.active.map(row => row.event.id)).toEqual(['hosted', 'early', 'late']);
  expect(result.past.map(row => row.event.id)).toEqual(['cancelled', 'void', 'finished']);
  expect(result.hostingCount).toBe(1);
  expect(result.liveCount).toBe(1);
  expect(entries[0].event.id).toBe('late');
});

it('sorts two round robins on the same day using the scheduled start time', () => {
  const early = entry('early', 'draft', 19);
  const late = entry('late', 'draft', 19);
  early.event.start_time = '09:30:00';
  late.event.start_time = '17:00:00';
  expect(groupRoundRobins([late, early]).active).toEqual([early, late]);
});

it('shares a request, keeps links available on return, and never carries a roster into another account', async () => {
  const fetchEvents = vi.mocked(fetchUserRoundRobinEvents);
  let resolve!: (data: Row[]) => void;
  fetchEvents.mockImplementation(() => new Promise(done => { resolve = done; }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const List = ({ user }: { user?: string }) => {
    const { data } = usePlayerRoundRobins(user);
    return <PlayerEventList entries={data?.active ?? []} />;
  };
  const screen = (user?: string) => (
    <QueryClientProvider client={client}>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <List user={user} />
        <List user={user} />
      </MemoryRouter>
    </QueryClientProvider>
  );
  let view!: ReactTestRenderer;
  const links = () => view.root.findAllByType('a').map(a => a.props.href);
  try {
    act(() => { view = create(screen()); });
    expect(fetchEvents).not.toHaveBeenCalled();
    act(() => view.update(screen('alex')));
    expect(fetchEvents).toHaveBeenCalledOnce();
    await act(async () => {
      resolve([entry('rally', 'live', 20)]);
      await vi.waitFor(() => expect(links()).toHaveLength(2));
    });
    expect(JSON.stringify(view.toJSON())).toContain('Round 2 of 5');
    act(() => view.update(<></>));
    act(() => view.update(screen('alex')));
    expect(links()).toEqual(['/round-robin/rally', '/round-robin/rally']);
    expect(fetchEvents).toHaveBeenCalledTimes(2);
    const oldRequest = resolve;
    act(() => view.update(screen('jordan')));
    expect(links()).toEqual([]);
    expect(fetchEvents).toHaveBeenLastCalledWith('jordan');
    await act(async () => {
      resolve([entry('new', 'draft', 23)]);
      oldRequest([entry('old', 'live', 22)]);
      await vi.waitFor(() => expect(links()).toEqual(['/round-robin/new', '/round-robin/new']));
    });
  } finally {
    act(() => view.unmount());
    client.clear();
  }
});

it('offers withdrawal only beside a player’s upcoming event and keeps navigation independent', () => {
  const leave = vi.fn();
  const upcoming = entry('summer', 'draft', 20);
  const cancelled = entry('cancelled', 'draft', 20);
  cancelled.event.voided = true;
  const entries = [entry('hosted', 'draft', 20, 'host'), entry('live', 'live', 20), upcoming, cancelled];
  let view!: ReactTestRenderer;
  act(() => {
    view = create(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <PlayerEventList entries={entries} showDetails onLeave={leave} />
      </MemoryRouter>,
    );
  });
  const buttons = view.root.findAllByType('button');
  expect(buttons).toHaveLength(1);
  expect(buttons[0].props['aria-label']).toBe('Leave summer');
  expect(view.root.findAllByType('a').every(a => !a.findAllByType('button').length)).toBe(true);
  act(() => buttons[0].props.onClick());
  expect(leave).toHaveBeenCalledWith(upcoming.event);
  act(() => view.unmount());
});
