import { expect, it, vi } from 'vitest';
import { loadPlayerEvents } from '@/lib/playerEvents';

const { from } = vi.hoisted(() => ({ from: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { from } }));

function fixture(size: number, error: Error | null = null) {
  const select = vi.fn();
  const profiles = vi.fn((_column: string, ids: string[]) => ({
    data: ids.slice(0, 1).map(id => ({ id, display_name: 'Organizer', full_name: 'Full name' })),
  }));
  const events = Array.from({ length: size }, (_, i) => ({
    id: 'event-' + i, organizer_id: 'host-' + Math.floor(i / 2), matches: [{ count: i }],
  }));
  from.mockReset().mockImplementation((table: string) => {
    if (table === 'events') return { select: select.mockReturnValue({ order: () => ({ data: events, error }) }) };
    if (table === 'profiles_public') return { select: () => ({ in: profiles }) };
    throw new Error('Unexpected table ' + table);
  });
  return { profiles, select };
}

it('loads counts with events and requests a repeated organizer once per list', async () => {
  const { profiles, select } = fixture(40);
  const events = await loadPlayerEvents();
  expect(select).toHaveBeenCalledWith(expect.stringContaining('matches(count)'));
  expect(from).toHaveBeenCalledTimes(2);
  expect(profiles.mock.calls[0][1]).toHaveLength(20);
  expect(events[1]).toMatchObject({ id: 'event-1', organizer: 'Organizer', matchCount: 1 });
  expect(events[2]).toMatchObject({ id: 'event-2', organizer: undefined, matchCount: 2 });
});

it('keeps profile queries bounded and preserves event order', async () => {
  const { profiles } = fixture(201);
  const events = await loadPlayerEvents();
  expect(profiles.mock.calls.map(([, ids]) => ids.length)).toEqual([100, 1]);
  expect(events[200]).toMatchObject({ id: 'event-200', organizer: 'Organizer' });
});

it('skips empty profile lookups and distinguishes a failed read from an empty list', async () => {
  fixture(0);
  expect(await loadPlayerEvents()).toEqual([]);
  expect(from).toHaveBeenCalledOnce();
  fixture(0, new Error('offline'));
  await expect(loadPlayerEvents()).rejects.toThrow('offline');
  expect(from).toHaveBeenCalledOnce();
});
