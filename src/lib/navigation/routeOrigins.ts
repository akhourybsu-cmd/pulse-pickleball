import { primaryTabPath } from './primaryTabs';

type Page = { pathname: string; search: string; hash: string; key: string };
type Visit = { key: string; to: string; label: string; index?: number; sourceKey?: string };
type RouteTrail = {
  accountId?: string;
  current?: Visit;
  visits: Visit[];
  lists: Map<string, string>;
  views: Map<string, unknown>;
  positions: Map<string, number>;
};

const labels: Record<string, string> = {
  dashboard: 'Home', matches: 'Matches', leagues: 'Leagues', friends: 'Friends',
  social: 'Chats', messages: 'Chats', community: 'Communities', profile: 'Profile',
  payments: 'Payments', 'round-robins': 'Round robins', play: 'Play', 'my-bookings': 'Bookings',
  bookings: 'Bookings', 'my-events': 'My events', events: 'Events', coaching: 'Coaching',
  pulse: 'My Pulse', guests: 'Guests', 'self-assessment': 'Assessment', 'venue-requests': 'Venue requests',
};

// Exclude sign-in, callback, kiosk, invitation and checkout routes. These
// URLs should never become a menu destination or a return after a save.
export function pageLabel(path: string): string | undefined {
  if (path === '/') return 'Home';
  const [, root, section, item, child] = path.split('/');
  if (root === 'player') {
    if (section === 'play' && item === 'event' && child) return 'Event';
    if (section === 'matches' && item === 'new') return;
    if (section === 'leagues' && item) return item === 'join' ? undefined : child === 'manage' ? 'League management' : 'League';
    if (section === 'community' && item) {
      if (item !== 'group') return;
      if (path.endsWith('/competitions')) return 'Venue competitions';
      if (path.endsWith('/ops')) return 'Venue operations';
      if (path.endsWith('/manage')) return 'Manage community';
      return 'Community';
    }
    if (section === 'messages' && item) return 'Conversation';
    if (section === 'profile' && item) return 'Profile';
    return Object.prototype.hasOwnProperty.call(labels, section) ? labels[section] : undefined;
  }
  switch (root) {
    case 'u': case 'profile': return 'Player profile';
    case 'play': return 'Play';
    case 'round-robin': return section === 'create' || item === 'kiosk' ? undefined : section ? 'Round robin' : 'Round robins';
    case 'events': return section === 'new' || item === 'add-match' ? undefined : section && section !== 'browse' ? 'Event' : 'Events';
    case 'tournaments': return section === 'new' || item?.startsWith('payment-') ? undefined : 'Tournaments';
    case 'tournament': return 'Tournament';
    case 'tournament-admin': return 'Tournament management';
    case 'admin': return section === 'session' ? 'Sessions' : section === 'legacy-tools' ? 'Legacy tools' : 'Admin';
    case 'archive': return 'Archive';
    case 'session': return 'Queue';
    case 'venues': return 'Venue';
    case 'faq': return 'FAQ';
    case 'players': return 'Players';
    case 'pickleball-guide': return 'Pickleball guide';
  }
}

export function newTrail(accountId?: string): RouteTrail {
  return { accountId, visits: [], lists: new Map(), views: new Map(), positions: new Map() };
}

export function recordVisit(
  trail: RouteTrail, page: Page, action: 'PUSH' | 'POP' | 'REPLACE', index?: number,
): RouteTrail {
  const { pathname, search, hash, key } = page;
  const to = pathname + search + hash;
  const last = trail.current;
  if (last?.key === key && last.to === to) return trail;

  const found = action === 'POP' ? trail.visits.find(visit => visit.key === key && visit.to === to) : undefined;
  // An edit to the current tab, search or filter is still the same screen.
  const pageChanged = (key: string) => new URLSearchParams(last?.to.split('?')[1]?.split('#')[0]).get(key) !== new URLSearchParams(search).get(key);
  const samePage = last?.to.split(/[?#]/)[0] === pathname
    && !(pathname === '/player/matches' && (pageChanged('player') || pageChanged('match')))
    && !(pathname.startsWith('/player/community/group/') && pageChanged('view'));
  const sourceKey = action === 'POP' ? found?.sourceKey :
    action === 'REPLACE' || samePage ? last?.sourceKey : last?.key;
  const params = new URLSearchParams(search);
  const label = pathname === '/player/matches' && params.has('match') ? 'Match' : pageLabel(pathname);
  // MemoryRouter and embedded readers don't expose a browser history index.
  const visitIndex = index ?? (action === 'POP' ? found?.index ?? 0
    : (last?.index ?? 0) + (action === 'PUSH' ? 1 : 0));
  const current: Visit = { key, to: label ? to : '', label: label ?? '', index: visitIndex, sourceKey };
  const visits = trail.visits.filter(visit => visit.key !== key &&
    !(action === 'REPLACE' && last?.key === visit.key) &&
    !(action === 'PUSH' && visit.index != null && visit.index >= visitIndex));
  visits.push(current);

  const lists = new Map(trail.lists);
  const root = primaryTabPath(pathname);
  // Restore a list, never a particular player's history, a command to open
  // a dialog, a payment token or the last person's private thread.
  if (root && (pathname === root || pathname === '/player/friends' || pathname === '/player/messages') &&
      root !== '/player/dashboard' && root !== '/player/profile') {
    if (!(root === '/player/matches' && params.has('player'))) {
      const allowed = new Set(['tab', 'q', 'shown', 'filter', 'view', 'season', 'ranked', 'type', 'sort', 'archived', 'page', 'online', 'city', 'state']);
      for (const key of [...params.keys()]) if (!allowed.has(key)) params.delete(key);
      const list = pathname + (params.size ? '?' + params : '');
      if (root === '/player/social') {
        // The Social tab remembers the last section. Within it, each list
        // keeps its own filters even if a visit to a profile unmounted it.
        lists.set(pathname === '/player/friends' ? pathname : '/player/messages', list);
        if (pathname !== '/player/friends') {
          lists.set(params.get('filter') === 'circles' ? '/player/social?filter=circles' : '/player/social?filter=chats', list);
        }
      }
      lists.set(root, list);
    }
  }
  return { ...trail, current, visits: visits.slice(-120), lists };
}

export function previousVisit(trail: RouteTrail) {
  const source = trail.visits.find(entry => entry.key === trail.current?.sourceKey);
  return source?.label && source.to !== trail.current?.to ? source : undefined;
}
