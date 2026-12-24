import { createContext, useCallback, useContext, useReducer, useState, type SetStateAction } from 'react';
import { newTrail } from '@/lib/navigation/routeOrigins';

export const NavigationTrail = createContext<ReturnType<typeof newTrail> | null>(null);

export function useNavigationTrail() {
  const trail = useContext(NavigationTrail);
  const [local] = useState(newTrail);
  return trail ?? local;
}

/** A screen's transient state survives a detour, but never goes to disk,
 * into a share link or to another account. Each key belongs to one view. */
export function useViewState<T>(key: string, initial: T) {
  const { views } = useNavigationTrail();
  const [, refresh] = useReducer((count: number) => count + 1, 0);
  const value = views.has(key) ? views.get(key) as T : initial;
  const update = useCallback((next: SetStateAction<T>) => {
    const current = views.has(key) ? views.get(key) as T : initial;
    const updated = typeof next === 'function' ? (next as (v: T) => T)(current) : next;
    if (Object.is(current, updated)) return;
    views.delete(key);
    if (!Object.is(initial, updated)) views.set(key, updated);
    if (views.size > 120) views.delete(views.keys().next().value!);
    refresh();
  }, [initial, key, views]);
  return [value, update] as const;
}
