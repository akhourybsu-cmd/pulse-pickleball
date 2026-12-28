import { hashKey, hydrate, type QueryClient } from '@tanstack/react-query';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { persistQueryClientSubscribe, removeOldestQuery, type PersistedClient } from '@tanstack/react-query-persist-client';

const STORAGE_KEY = 'pulse.rq-cache';
const VERSION = 'v3-account';
const MAX_AGE = 24 * 60 * 60 * 1000;
const dashboardKeys = new Set([
  'my-leagues',
  'my-upcoming-league-matches',
  'upcoming-registered-events',
  'player-pulse',
]);

let generation = 0;

export function clearPersistedQueryCache() {
  // A throttled write may still be pending when the sign-out event arrives.
  generation++;
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    try { window[name].removeItem(STORAGE_KEY); } catch { /* Storage is optional. */ }
  }
}

/** Attach only after session verification. Hydrate synchronously so a late
 * restore cannot race a different account or overwrite a newly fetched row. */
export function persistDashboard(client: QueryClient, account: string) {
  let storage: Storage;
  const version = generation;
  const buster = VERSION + ':' + account;
  const belongs = (key: readonly unknown[]) => typeof key[0] === 'string'
    && dashboardKeys.has(key[0]) && key[1] === account;
  try {
    storage = window.localStorage.getItem('pulse_persist_session') === 'false'
      ? window.sessionStorage : window.localStorage;
  } catch { return; }
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (raw) {
      const cached: PersistedClient = JSON.parse(raw);
      const age = Date.now() - cached.timestamp;
      if (cached.buster === buster && age >= 0 && age <= MAX_AGE) {
        const queries = cached.clientState.queries.filter(q => q.state.status === 'success'
          && belongs(q.queryKey) && q.queryHash === hashKey(q.queryKey));
        hydrate(client, { queries, mutations: [] });
      } else storage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Corrupt or unavailable storage must never block sign-in.
    try { storage.removeItem(STORAGE_KEY); } catch { return; }
  }

  let active = true;
  const unsubscribe = persistQueryClientSubscribe({
    queryClient: client,
    buster,
    persister: createSyncStoragePersister({
      key: STORAGE_KEY,
      storage: {
        getItem: key => storage.getItem(key),
        removeItem: key => storage.removeItem(key),
        setItem: (key, value) => {
          if (active && generation === version) storage.setItem(key, value);
        },
      },
      throttleTime: 2000,
      retry: removeOldestQuery,
    }),
    dehydrateOptions: {
      shouldDehydrateMutation: () => false,
      shouldDehydrateQuery: query => query.state.status === 'success' && belongs(query.queryKey),
    },
  });
  return () => { active = false; unsubscribe(); };
}
