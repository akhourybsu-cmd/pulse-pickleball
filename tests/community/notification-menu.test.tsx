import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GroupNotificationSettingsSheet } from '@/components/community/GroupNotificationSettingsSheet';

const mock = vi.hoisted(() => ({ read: vi.fn(), rpc: vi.fn(), toast: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: mock.read };
  return { supabase: { from: () => chain, rpc: mock.rpc } };
});
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mock.toast }) }));
vi.mock('@/hooks/useAuthState', () => ({ useAuthState: () => ({ user: { id: 'player' } }) }));
vi.mock('@/components/venue/VenueEmailPreference', () => ({ VenueEmailPreference: () => null }));
vi.mock('@/components/ui/sheet', () => {
  const inline = ({ children }: { children: ReactNode }) => children;
  return { Sheet: inline, SheetContent: inline, SheetHeader: inline, SheetTitle: inline, SheetDescription: inline };
});
vi.mock('@/components/ui/switch', () => ({
  Switch: ({ onCheckedChange, ...props }: { onCheckedChange: (checked: boolean) => void }) =>
    <input type="checkbox" {...props} onChange={event => onCheckedChange(event.target.checked)} />,
}));

let client: QueryClient;
let view: ReactTestRenderer;
function open() {
  act(() => {
    view = create(
      <QueryClientProvider client={client}>
        <GroupNotificationSettingsSheet open onOpenChange={vi.fn()} groupId="league-crew" />
      </QueryClientProvider>,
    );
  });
}
const toggle = (name: string) => view.root.findByProps({ 'aria-label': name, type: 'checkbox' });
const change = (name: string, checked: boolean) => act(() => toggle(name).props.onChange({ target: { checked } }));

beforeEach(() => {
  vi.resetAllMocks();
  client = new QueryClient();
  mock.read.mockResolvedValue({ data: null, error: null });
  mock.rpc.mockResolvedValue({ error: null });
});
afterEach(() => {
  act(() => view.unmount());
  client.clear();
});

it('offers retry instead of replacing a failed read with default notifications', async () => {
  mock.read.mockResolvedValueOnce({ data: null, error: new Error('offline') });
  open();
  await vi.waitFor(() => expect(view.root.findByProps({ role: 'alert' })).toBeDefined());
  expect(view.root.findAllByType('input')).toHaveLength(0);
  act(() => view.root.findByType('button').props.onClick());
  await vi.waitFor(() => expect(toggle('Chat').props.checked).toBe(true));
  expect(mock.rpc).not.toHaveBeenCalled();
});

it('mutes regular channels while keeping the independent announcements toggle available', async () => {
  open();
  await vi.waitFor(() => expect(toggle('Chat').props.disabled).toBe(false));
  change('Mute this community', true);
  await vi.waitFor(() => {
    expect(toggle('Chat').props.disabled).toBe(true);
    expect(toggle('Announcements').props.disabled).toBe(false);
  });
  expect(mock.rpc).toHaveBeenCalledWith('set_group_notification_pref', {
    p_group_id: 'league-crew', p_channel: 'all', p_enabled: false,
  });
});

it('restores the saved value and enables retry after a rejected write', async () => {
  mock.rpc.mockRejectedValueOnce(new Error('connection lost'));
  open();
  await vi.waitFor(() => expect(toggle('Events').props.checked).toBe(true));
  change('Events', false);
  await vi.waitFor(() => {
    expect(mock.toast).toHaveBeenCalledOnce();
    expect(toggle('Events').props.checked).toBe(true);
    expect(toggle('Events').props.disabled).toBe(false);
  });
  change('Events', false);
  await vi.waitFor(() => expect(toggle('Events').props.checked).toBe(false));
  expect(mock.rpc).toHaveBeenCalledTimes(2);
});
