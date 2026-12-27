import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NavigationTrailProvider } from '@/contexts/NavigationTrail';
import { useNavigationTrail, useViewState } from '@/hooks/useNavigationTrail';
import { useReturnNavigation, useParentNavigation } from '@/hooks/useReturnNavigation';
import { useSetupDraft } from '@/hooks/useSetupDraft';
import { clearAccountSession } from '@/lib/accountSession';
import { listenForBrowserBack, nativeParent, registerBackAction, requestRouteExit } from '@/lib/navigation/backActions';
import { pageLabel } from '@/lib/navigation/routeOrigins';

let view: ReactTestRenderer;
let location: ReturnType<typeof useLocation>;
let navigate: ReturnType<typeof useNavigate>;
let back: ReturnType<typeof useReturnNavigation>;
let toVenue: () => void;
let trail: ReturnType<typeof useNavigationTrail>;
let draft: ReturnType<typeof useSetupDraft<{ step: number; players: string[] }>>;
let message: ReturnType<typeof useViewState<string>>;

function Screen() {
  location = useLocation();
  navigate = useNavigate();
  trail = useNavigationTrail();
  back = useReturnNavigation('/player/matches', 'Matches');
  toVenue = useParentNavigation('/player/community/group/club');
  draft = useSetupDraft('match', { step: 0, players: [] as string[] });
  message = useViewState('chat:' + location.pathname, '');
  return null;
}

function Harness() {
  return <Screen key={useLocation().key} />;
}

const page = (initial: string, accountId = 'one') => (
  <MemoryRouter initialEntries={[initial]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
    <NavigationTrailProvider accountId={accountId}><Harness /></NavigationTrailProvider>
  </MemoryRouter>
);
const mount = (initial: string) => act(() => { view = create(page(initial)); });
const go = (to: string, replace = false) => act(() => navigate(to, { replace }));
const url = () => location.pathname + location.search + location.hash;

afterEach(() => {
  act(() => view?.unmount());
  clearAccountSession();
  vi.unstubAllGlobals();
});

describe('return paths', () => {
  it('returns to the actual previous screen, including its filters, even after tab changes', () => {
    mount('/player/social?filter=direct&q=jo');
    const original = location.key;
    go('/player/messages/one');
    go('/profile/friend');
    go('/profile/friend?tab=matches', true);
    expect(back.label).toBe('Conversation');
    act(back.goBack);
    expect(url()).toBe('/player/messages/one');
    act(back.goBack);
    expect(location.key).toBe(original);
    expect(url()).toBe('/player/social?filter=direct&q=jo');
  });

  it('skips setup after creation and drops the old forward branch after a new navigation', () => {
    mount('/player/round-robins');
    go('/round-robin/create');
    go('/round-robin/first', true);
    expect(back.label).toBe('Round robins');
    act(back.goBack);
    expect(url()).toBe('/player/round-robins');
    go('/round-robin/second');
    expect(trail.visits.map(v => v.to)).toEqual(['/player/round-robins', '/round-robin/second']);
  });

  it('uses an internal fallback for direct links and transient entry points', () => {
    mount('/player/matches/new');
    act(back.goBack);
    expect(url()).toBe('/player/matches');
    go('/auth');
    go('/profile/another');
    expect(back.to).toBe('/player/matches');
    for (const path of ['/venue-payment/secret', '/claim-guest/secret', '/player/leagues/join/code', '/auth']) {
      expect(pageLabel(path)).toBeUndefined();
    }
  });

  it('a named parent control returns past intermediate tools to the same venue tab', () => {
    mount('/player/community/group/club?tab=play');
    go('/player/community/group/club/manage');
    go('/player/community/group/club/ops?view=courts');
    act(toVenue);
    expect(url()).toBe('/player/community/group/club?tab=play');
  });

  it('stores a reusable list without private player history, thread or command links', () => {
    mount('/player/matches?tab=pending');
    go('/player/matches?player=other');
    go('/player/social?filter=direct&q=jo&open=compose&token=secret');
    go('/player/messages/private');
    expect(trail.lists.get('/player/matches')).toBe('/player/matches?tab=pending');
    expect(trail.lists.get('/player/social')).toBe('/player/social?filter=direct&q=jo');
    act(() => view.update(page('/', 'two')));
    expect(trail.lists.size).toBe(0);
  });

  it('retains separate chat and friend filters and excludes one-shot commands', () => {
    mount('/player/social?q=robin&filter=groups');
    go('/player/friends?q=lee&tab=requests&connect=1');
    go('/profile/lee');
    act(back.goBack);
    expect(trail.lists.get('/player/messages')).toBe('/player/social?q=robin&filter=groups');
    expect(trail.lists.get('/player/friends')).toBe('/player/friends?q=lee&tab=requests');
  });

  it('restores circle and inbox searches separately after opening a group chat', () => {
    mount('/player/social?q=robin&filter=groups');
    go('/player/social?filter=circles&q=friday');
    go('/player/messages/circle/crew?members=1');
    expect(trail.lists.get('/player/social?filter=chats')).toBe('/player/social?q=robin&filter=groups');
    expect(trail.lists.get('/player/social?filter=circles')).toBe('/player/social?filter=circles&q=friday');
    expect(trail.lists.get('/player/messages')).toBe('/player/social?filter=circles&q=friday');
    act(back.goBack);
    expect(url()).toBe('/player/social?filter=circles&q=friday');
  });

  it('recognizes match details as a separate visit from the list on the same path', () => {
    mount('/player/matches?tab=pending');
    go('/player/matches?tab=pending&match=example');
    expect(back.to).toBe('/player/matches?tab=pending');
    act(back.goBack);
    expect(url()).toBe('/player/matches?tab=pending');
  });

  it('keeps chat text in memory by conversation and account only', () => {
    mount('/player/messages/a');
    act(() => message[1]('Thursday?'));
    go('/player/messages/b');
    expect(message[0]).toBe('');
    act(back.goBack);
    expect(message[0]).toBe('Thursday?');
    act(() => view.update(page('/', 'two')));
    expect(message[0]).toBe('');
  });

  it('recovers the step and fields together and clears them after discard or completion', () => {
    mount('/player/matches/new');
    act(() => {
      draft.setter('players')(['one', 'two']);
      draft.setter('step')(n => n + 1);
    });
    expect(draft.restored).toBe(false);
    go('/player/dashboard');
    act(() => navigate(-1));
    expect(draft.data).toEqual({ players: ['one', 'two'], step: 1 });
    expect(draft.restored).toBe(true);
    act(() => view.update(page('/', 'two')));
    expect(draft.data).toEqual({ step: 0, players: [] });
    act(() => view.update(page('/', 'one')));
    act(draft.clear);
    go('/player/dashboard');
    act(() => navigate(-1));
    expect(draft.restored).toBe(false);
    expect(draft.data).toEqual({ step: 0, players: [] });
  });
});

describe('system Back', () => {
  it('restores the entry before closing a layer, and honors Exit, forward and long history jumps', () => {
    const history = { go: vi.fn() };
    const browser = Object.assign(new EventTarget(), { history });
    vi.stubGlobal('window', browser);
    const pop = (idx: number) => browser.dispatchEvent(Object.assign(new Event('popstate'), { state: { idx } }));
    const close = vi.fn(), step = vi.fn(), router = vi.fn();
    const stop = listenForBrowserBack(() => 4);
    const unregisterStep = registerBackAction(step);
    const unregisterClose = registerBackAction(close);
    browser.addEventListener('popstate', router);
    try {
      pop(3);
      expect(history.go).toHaveBeenCalledWith(1);
      expect(close).not.toHaveBeenCalled();
      pop(4);
      expect(close).toHaveBeenCalledOnce();
      expect(router).not.toHaveBeenCalled();
      unregisterClose();
      pop(3); pop(4);
      expect(step).toHaveBeenCalledOnce();
      requestRouteExit(4);
      pop(3); pop(1); pop(5);
      expect(router).toHaveBeenCalledTimes(3);
      expect(history.go).toHaveBeenCalledTimes(2);
    } finally { stop(); unregisterStep(); unregisterClose(); }
  });

  it('gives native deep links an in-app parent before allowing exit', () => {
    expect(nativeParent('/player/messages/one')).toBe('/player/social');
    expect(nativeParent('/player/community/group/one/manage')).toBe('/player/community/group/one');
    expect(nativeParent('/player/leagues/one')).toBe('/player/leagues');
    expect(nativeParent('/round-robin/create')).toBe('/player/round-robins');
    expect(nativeParent('/player/dashboard')).toBeNull();
  });
});
