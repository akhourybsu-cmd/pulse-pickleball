import { useCallback, useState, type SetStateAction } from 'react';
import { useAccountSessionState } from '@/lib/accountSession';
import { useNavigationTrail } from '@/hooks/useNavigationTrail';

const empty = {};

/** The current setup and its step travel together. Only a signed-in account
 * keeps a recoverable copy in this tab. Signing out clears accountSession. */
export function useSetupDraft<T extends object>(name: string, initial: T, validate?: (data: T) => boolean) {
  const { accountId } = useNavigationTrail();
  const [stored, save] = useAccountSessionState<{ draft?: T }>(accountId ?? '', 'setup:v1:' + name, empty);
  const [local, setLocal] = useState<{ draft?: T }>({});
  function valid(data?: T) {
    return data && typeof data === 'object' &&
      Object.keys(initial).every(key => Object.prototype.hasOwnProperty.call(data, key)) &&
      (!validate || validate(data)) ? data : undefined;
  }
  const draft = valid(accountId ? stored.draft : local.draft);
  const write = accountId ? save : setLocal;
  const [opened, setOpened] = useState(() => draft ? name : null);

  function setter<K extends keyof T>(key: K) {
    return (next: SetStateAction<T[K]>) => write(previous => {
      const data = valid(previous.draft) ?? initial;
      const value = typeof next === 'function' ? (next as (v: T[K]) => T[K])(data[key]) : next;
      return { draft: { ...data, [key]: value } };
    });
  }

  const clear = useCallback(() => {
    write({});
    setOpened(null);
  }, [write]);

  return { data: draft ?? initial, setter, clear, restored: !!draft && opened === name };
}
