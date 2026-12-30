import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { AUTH_PROFILE_COLUMNS, type AuthProfile, useAuthState } from '@/hooks/useAuthState';
import { supabase } from '@/integrations/supabase/client';
import { storagePathFromPublicUrl } from '@/lib/images/prepareImageUpload';
import { withAuthDeadline } from '@/lib/authDeadline';

export const steps = [
  { label: 'Profile', to: '/onboarding/profile' },
  { label: 'Rating', to: '/onboarding/how-it-works' },
  { label: 'Play', to: '/onboarding/complete' },
] as const;
export const home = '/player/dashboard';

export function useSetupNavigation() {
  const navigate = useNavigate();
  const fromProfile = useLocation().state?.fromProfile === true;
  const exit = fromProfile ? '/player/profile' : home;
  function go(to: string) {
    navigate(to, {
      replace: true,
      state: fromProfile && to.startsWith('/onboarding/') ? { fromProfile } : undefined,
    });
  }
  return { go, exit };
}

const key = (id: string) => 'pulse:quick-start:' + id;
export function resumeStep(id: string) {
  try {
    const saved = localStorage.getItem(key(id));
    return steps.find((step) => step.to === saved);
  } catch {
    return undefined;
  }
}

export function rememberStep(id: string, step?: (typeof steps)[number]) {
  try {
    if (step) localStorage.setItem(key(id), step.to);
    else localStorage.removeItem(key(id));
  } catch {
    /* Private browsing can still use all three steps. */
  }
}

type Changes = Partial<
  Pick<
    AuthProfile,
    | 'first_name'
    | 'last_name'
    | 'full_name'
    | 'name_locked'
    | 'display_name'
    | 'state'
    | 'town'
    | 'avatar_url'
    | 'initial_self_rating'
    | 'current_rating'
    | 'week_start_rating'
    | 'tutorial_completed'
  >
>;

export function usePlayerSetup() {
  const { user, profile, acceptSavedProfile, refresh } = useAuthState();
  const id = user?.id;
  const { go } = useSetupNavigation();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const active = useRef<string>();
  useLayoutEffect(() => {
    active.current = id;
    return () => {
      active.current = undefined;
    };
  }, [id]);

  async function save(to: string, changes: Changes, photo?: () => Promise<string>) {
    if (!id || !profile || profile.id !== id || active.current !== id || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    let uploading = !!photo;
    try {
      const patch = { ...changes };
      if (photo) {
        patch.avatar_url = await photo();
        if (active.current !== id) return;
        uploading = false;
      }
      if (Object.keys(patch).length) {
        const { data, error: writeError } = await withAuthDeadline((signal) => {
          let query = supabase.from('profiles').update(patch).eq('id', id);
          // A second tab can confirm a name or record a match while setup is open.
          if (patch.name_locked) query = query.eq('name_locked', false);
          if (patch.initial_self_rating != null) {
            query = query
              .is('initial_self_rating', null)
              .eq('total_matches', 0)
              .eq('tutorial_completed', false);
          }
          return query.select(AUTH_PROFILE_COLUMNS).abortSignal(signal).maybeSingle();
        });
        if (active.current !== id) return;
        if (writeError) throw writeError;
        const row = data as unknown as AuthProfile | null;
        if (
          !row ||
          row.id !== id ||
          !acceptSavedProfile(row) ||
          Object.entries(patch).some(([key, value]) => row[key as keyof Changes] !== value)
        ) {
          setError('Your profile changed. Check the latest details and try again.');
          void refresh();
          return;
        }
        if (
          patch.avatar_url &&
          row.avatar_url === patch.avatar_url &&
          row.avatar_url !== profile.avatar_url
        ) {
          const oldPath = storagePathFromPublicUrl(profile.avatar_url, 'avatars');
          if (oldPath?.startsWith(id + '/')) void supabase.storage.from('avatars').remove([oldPath]);
        }
        for (const queryKey of [
          ['account-profile', id],
          ['player-profile', id],
          ['view-profile', id],
        ]) {
          void client.invalidateQueries({ queryKey });
        }
      }
      if (changes.tutorial_completed) rememberStep(id);
      if (to) go(to);
    } catch {
      if (active.current === id)
        setError(
          uploading
            ? 'Photo upload failed. Retry or remove the new photo to continue.'
            : 'Could not confirm your save. Check your connection and try again.'
        );
    } finally {
      inFlight.current = false;
      if (active.current === id) setBusy(false);
    }
  }
  const finish = (to: string) => save(to, profile?.tutorial_completed ? {} : { tutorial_completed: true });
  return { profile, busy, error, save, finish };
}
