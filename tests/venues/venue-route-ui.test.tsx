import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GroupRoute from '@/pages/player/GroupRoute';

const state = vi.hoisted(() => ({
  group: {} as { group?: Record<string, unknown>; membership?: { status: string }; isError?: boolean; loading?: boolean; refetch?: () => unknown }, modules: {} as Record<string, unknown>, params: new URLSearchParams(), setParams: vi.fn(),
  buttons: [] as { label: React.ReactNode; click?: () => unknown }[], role: null as string | null,
  navigate: vi.fn(), returnState: null as unknown,
}));
vi.mock('react', async importOriginal => {
  const actual = await importOriginal<typeof import('react')>(); let index = 0;
  return { ...actual, lazy: () => { const label = ['Free community shell', 'Facility shell', 'Public overview'][index++]; return () => actual.createElement('p', null, label); } };
});
vi.mock('react-router-dom', () => ({ Link: ({ children, to, ...props }: React.ComponentProps<"a"> & { to: string }) => <a href={to} {...props}>{children}</a>, useSearchParams: () => [state.params, state.setParams], useParams: () => ({ groupId: 'group' }), useLocation: () => ({ pathname: '/player/community/group/group', search: '?' + state.params, hash: '', state: state.returnState }), useNavigate: () => state.navigate }));
vi.mock('@/hooks/useMarkCommunityRead', () => ({ useMarkCommunityRead: vi.fn() }));
vi.mock('@/hooks/useGroupDetail', () => ({ useGroupDetail: () => state.group }));
vi.mock('@/hooks/useVenueModules', () => ({ useVenueModules: () => state.modules }));
vi.mock('@/lib/venues/featureFlag', () => ({ isVenueCommunitiesEnabled: () => true }));
vi.mock('@/components/venue/VenueStaffContext', () => ({ VenueStaffProvider: ({ children }: React.PropsWithChildren) => children, useMyVenueRole: () => ({role: state.role, loading: false}) }));
vi.mock('@/components/venue/VenueLoadState', () => ({ VenueLoadState: () => <p>Venue data unavailable</p> }));
vi.mock('@/components/ui/button', () => ({ Button: ({ children, onClick }: React.PropsWithChildren<{ onClick?: () => unknown; disabled?: boolean; asChild?: boolean }>) => { state.buttons.push({ label: children, click: onClick }); return <button>{children}</button>; } }));
const render = () => renderToStaticMarkup(<GroupRoute />);
beforeEach(() => {
  vi.clearAllMocks(); state.buttons = []; state.params = new URLSearchParams('tab=members'); state.role = null; state.returnState = null;
  state.group = { group: { venue_id: 'venue', venue: { name: 'ELEVENO' } }, loading: false, isError: false, refetch: vi.fn() };
  state.modules = { loading: false, isError: false, booking: true, facility: true, refetch: vi.fn() };
});

describe('venue community fallback routing', () => {
  it('offers a return to the league when its host community is unavailable', () => {
    state.returnState = { returnContext: { to: '/player/leagues/ladder?season=autumn#standings', label: 'League', scrollY: 500 } };
    state.group.group = null; state.group.isError = true;
    expect(render()).toContain('Back to League');
    state.buttons.find(button => Array.isArray(button.label) && button.label.join('') === 'Back to League')!.click!();
    expect(state.navigate).toHaveBeenCalledWith('/player/leagues/ladder?season=autumn#standings', expect.objectContaining({ replace: true }));
  });
  it('keeps signed-in nonmembers and pending members on the public overview, preserving staff access', () => {
    state.group.group.visibility = 'public';
    expect(render()).toContain('Public overview');
    state.group.membership = {status: 'pending'};
    expect(render()).toContain('Public overview');
    state.group.membership = {status: 'active'};
    expect(render()).toContain('Facility shell');
    state.group.membership = null; state.role = 'manager';
    expect(render()).toContain('Facility shell');
  });
  it('uses the administrator’s branding while facility access is loading', () => {
    state.group.group.venue = { name: 'Pickleball Palace', logo_url: '/palace-logo.png', primary_color: '#123456', secondary_color: '#26343a', logo_shape: 'circle', logo_image_fit: 'contain' };
    state.modules.loading = true;
    const html = render(); expect(html).toContain('Opening Pickleball Palace');
    expect(html).toContain('/palace-logo.png'); expect(html).toContain('--venue-entrance-accent:#123456');
    expect(html).not.toContain('Facility shell');
  });
  it('includes the entrance on a free venue without changing a direct chat link', () => {
    state.modules.booking = false; state.modules.facility = false; state.params.set('tab', 'chat');
    const html = render(); expect(html).toContain('Opening ELEVENO'); expect(html).toContain('Free community shell');
    expect(state.setParams).not.toHaveBeenCalled(); expect(state.params.get('tab')).toBe('chat');
  });
  it('does not apply a venue entrance to ordinary communities or hide errors', () => {
    state.group.group.venue_id = null;
    expect(render()).not.toContain('venue-entrance');
    state.group.group.venue_id = 'venue'; state.modules.isError = true;
    expect(render()).not.toContain('data-testid="venue-entrance"');
    expect(render()).toContain('Open community');
  });
  it('uses the facility shell only with confirmed feature access', () => {
    expect(render()).toContain('Facility shell'); state.modules.booking = false; state.modules.facility = false;
    expect(render()).toContain('Free community shell');
  });
  it('offers the free community when module loading fails, preserving the requested member tab', () => {
    state.modules.isError = true; const html = render();
    expect(html).toContain('Facility features couldn’t load'); expect(html).not.toContain('Facility shell');
    state.buttons.find(button => button.label === 'Open community')!.click!();
    expect(state.setParams.mock.calls[0][0].get('view')).toBe('community');
    expect(state.setParams.mock.calls[0][0].get('tab')).toBe('members');
  });
  it('opens explicit community links without waiting for optional access checks', () => {
    state.params.set('view', 'community'); state.modules.loading = true;
    expect(render()).toContain('Free community shell');
    state.modules.loading = false; state.modules.isError = true;
    expect(render()).toContain('Free community shell');
  });
  it('never bypasses a failed or missing core community query', () => {
    state.params.set('view', 'community'); state.group.isError = true;
    expect(render()).toContain('Venue data unavailable'); expect(render()).not.toContain('Free community shell');
  });
});
