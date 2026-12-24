// Cache module work by route template, never by account or event ID.
// Hover, focus, a tap and the idle pass can all arrive before the first import resolves.
export function createRoutePreloader(loaders: Record<string, () => Promise<unknown>>) {
  const routes = new Map(Object.entries(loaders));
  const requests = new Map<string, Promise<void>>();
  return (route: string) => {
    const load = routes.get(route);
    if (!load) return;
    const existing = requests.get(route);
    if (existing) return existing;

    const request = Promise.resolve().then(load).then(
      () => undefined,
      () => { requests.delete(route); },
    );
    requests.set(route, request);
    return request;
  };
}

export function playerRouteTemplate(path: string) {
  if (path === '/player/friends' || path === '/player/messages') return '/player/social';
  if (path === '/round-robin/create') return path;
  if (/^\/round-robin\/[^/]+$/.test(path)) return '/round-robin/:id';
  if (/^\/player\/leagues\/[^/]+$/.test(path)) return '/player/leagues/:leagueId';
  if (/^\/player\/messages\/[^/]+$/.test(path)) return '/player/messages/:conversationId';
  if (/^\/player\/community\/group\/[^/]+$/.test(path)) return '/player/community/group/:groupId';
  return path;
}
