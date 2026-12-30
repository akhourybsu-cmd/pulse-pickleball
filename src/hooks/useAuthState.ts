import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';
import { isTransientAuthError } from '@/lib/authErrors';
import { getMfaStatus, MFA_VERIFIED_EVENT } from '@/lib/mfa';
import { withAuthDeadline } from '@/lib/authDeadline';
import { canPreserveAuthView } from '@/lib/authContinuity';

type ProfileRow = Database['public']['Tables']['profiles']['Row'];
export type AuthProfile = Pick<
  ProfileRow,
  | 'id'
  | 'player_state'
  | 'tutorial_completed'
  | 'full_name'
  | 'display_name'
  | 'first_name'
  | 'last_name'
  | 'name_locked'
  | 'avatar_url'
  | 'initial_self_rating'
  | 'current_rating'
  | 'week_start_rating'
  | 'total_matches'
  | 'wins'
  | 'losses'
  | 'total_points_for'
  | 'total_points_against'
  | 'avg_opponent_rating'
  | 'state'
  | 'town'
>;

export const AUTH_PROFILE_COLUMNS = [
  'id',
  'player_state',
  'tutorial_completed',
  'full_name',
  'display_name',
  'first_name',
  'last_name',
  'name_locked',
  'avatar_url',
  'initial_self_rating',
  'current_rating',
  'week_start_rating',
  'total_matches',
  'wins',
  'losses',
  'total_points_for',
  'total_points_against',
  'avg_opponent_rating',
  'state',
  'town',
].join(',');

interface AuthState {
  user: User | null;
  profile: AuthProfile | null;
  loading: boolean;
  isAuthenticated: boolean;
  isOnboarding: boolean;
  isActive: boolean;
}

type AuthStateValue = AuthState & {
  refresh: () => Promise<void>;
  sessionError: string | null;
  acceptSavedProfile: (row: AuthProfile) => boolean;
};

const AuthStateContext = createContext<AuthStateValue | null>(null);

const PROFILE_CACHE_KEY = 'pulse.auth-profile.v1';
const PROFILE_CACHE_MAX_AGE = 24 * 60 * 60 * 1000;

interface CachedAuthProfile {
  userId: string;
  cachedAt: number;
  profile: AuthProfile;
}

function profileStorage(): Storage {
  return localStorage.getItem('pulse_persist_session') === 'false'
    ? sessionStorage
    : localStorage;
}

function readCachedProfile(userId: string): AuthProfile | null {
  try {
    const storage = profileStorage();
    const raw = storage.getItem(PROFILE_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as CachedAuthProfile;
    if (
      cached.userId !== userId ||
      cached.profile?.id !== userId ||
      !Number.isFinite(cached.cachedAt) ||
      Date.now() - cached.cachedAt > PROFILE_CACHE_MAX_AGE
    ) {
      storage.removeItem(PROFILE_CACHE_KEY);
      return null;
    }
    return cached.profile;
  } catch {
    clearCachedProfile();
    return null;
  }
}

function writeCachedProfile(userId: string, profile: AuthProfile): void {
  try {
    profileStorage().setItem(
      PROFILE_CACHE_KEY,
      JSON.stringify({ userId, cachedAt: Date.now(), profile } satisfies CachedAuthProfile),
    );
  } catch {
    // Storage is only a refresh optimization; private webviews may reject it.
  }
}

function clearCachedProfile(): void {
  try {
    localStorage.removeItem(PROFILE_CACHE_KEY);
    sessionStorage.removeItem(PROFILE_CACHE_KEY);
  } catch {
    // Best effort only.
  }
}

const SIGNED_OUT_STATE: AuthState = {
  user: null,
  profile: null,
  loading: false,
  isAuthenticated: false,
  isOnboarding: false,
  isActive: false,
};

/**
 * One app-wide auth bootstrap.
 *
 * Previously every useAuthState consumer performed its own
 * getSession -> getUser -> profile chain, then repeated it when Supabase
 * emitted INITIAL_SESSION. Besides producing loader flashes, that made a cold
 * player-dashboard refresh wait on several duplicate network round trips.
 * The provider keeps one listener and one profile request for the whole app.
 */
export function AuthStateProvider({ children }: { children: ReactNode }) {
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [state, renderState] = useState<AuthState>({
    user: null,
    profile: null,
    loading: true,
    isAuthenticated: false,
    isOnboarding: false,
    isActive: false,
  });
  const stateRef = useRef(state);
  const setState = useCallback((next: AuthState | ((current: AuthState) => AuthState)) => {
    const value = typeof next === 'function' ? next(stateRef.current) : next;
    stateRef.current = value;
    renderState(value);
  }, []);
  const mountedRef = useRef(false);
  const requestIdRef = useRef(0);
  const profileRevision = useRef(0);

  // Only a confirmed update of the signed-in player's own row may replace
  // the snapshot. An earlier background read must not undo a later save.
  const acceptSavedProfile = useCallback((profile: AuthProfile) => {
    const current = stateRef.current;
    if (!mountedRef.current || !canPreserveAuthView(current, profile.id)) return false;
    profileRevision.current++;
    writeCachedProfile(profile.id, profile);
    setState({
      ...current,
      profile,
      isOnboarding: profile.player_state === 'onboarding' || !profile.tutorial_completed,
      isActive: profile.player_state === 'active',
    });
    return true;
  }, [setState]);

  const loadSession = useCallback(async (session: Session | null, refreshProfile: boolean) => {
    const requestId = ++requestIdRef.current;
    if (mountedRef.current) setSessionError(null);

    if (!session?.user) {
      clearCachedProfile();
      if (mountedRef.current) setState(SIGNED_OUT_STATE);
      return;
    }

    const current = stateRef.current;
    const preserveView = canPreserveAuthView(current, session.user.id);
    // SDK SIGNED_IN can mean "this tab became visible", not a new login.
    // Keep both object identities stable so form-hydration effects do not rerun.
    const user = preserveView && !refreshProfile ? current.user! : session.user;
    // Cached profile data is never evidence that the current session completed
    // MFA. Recheck before rendering it, including OAuth, reloads and refreshes.
    if (mountedRef.current && !preserveView) setState({ ...SIGNED_OUT_STATE, user, loading: true });
    try {
      const security = await getMfaStatus();
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      if (security.userId !== user.id || !security.verified) {
        clearCachedProfile();
        setState({ ...SIGNED_OUT_STATE, user });
        return;
      }
    } catch (error) {
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      if (preserveView && isTransientAuthError(error)) {
        // Keep the draft during a reconnect. Server RLS/MFA still authorizes
        // every request; this does not turn an unavailable check into approval.
        setSessionError('Unable to reconnect. Your open page has been kept. Check your connection before saving.');
        return;
      }
      clearCachedProfile();
      setSessionError(error instanceof Error ? error.message : 'Could not verify your sign-in security.');
      setState({ ...SIGNED_OUT_STATE, user });
      return;
    }
    // Focus, periodic checks, and token renewal verify security only. Profile
    // hydration is for a new account or an explicit refresh after an edit.
    if (preserveView && !refreshProfile) return;
    const cachedProfile = preserveView ? current.profile : readCachedProfile(user.id);
    if (!preserveView && cachedProfile && mountedRef.current) {
      // Returning sessions can paint the shell immediately from a small,
      // user-scoped snapshot while the authoritative RLS-protected row
      // revalidates in the background.
      setState({
        user,
        profile: cachedProfile,
        loading: false,
        isAuthenticated: true,
        isOnboarding: cachedProfile.player_state === 'onboarding' || !cachedProfile.tutorial_completed,
        isActive: cachedProfile.player_state === 'active',
      });
    } else if (!preserveView && mountedRef.current) {
      setState((current) => ({
        ...current,
        user,
        loading: true,
        isAuthenticated: true,
      }));
    }

    try {
      // The profile request itself is authenticated and RLS-protected, so an
      // additional network getUser() validation adds latency without adding a
      // security boundary. Server policies remain authoritative.
      const version = profileRevision.current;
      const stale = () => !mountedRef.current || requestId !== requestIdRef.current || version !== profileRevision.current;
      const readProfile = () => withAuthDeadline(signal => supabase
        .from('profiles')
        .select(AUTH_PROFILE_COLUMNS)
        .eq('id', user.id)
        .abortSignal(signal).single());

      let result = await readProfile();
      if (stale()) return;
      // The primary-key lookup can only return zero or one row. Never try
      // to create a profile after an unrelated network or permission failure.
      if (result.error?.code === 'PGRST116' && !cachedProfile) {
        const repair = await withAuthDeadline(signal =>
          supabase.rpc('ensure_my_player_profile').abortSignal(signal));
        if (repair.error) throw repair.error;
        if (stale()) return;
        result = await readProfile();
      }
      if (stale()) return;
      if (result.error) throw result.error;
      const authProfile = result.data as unknown as AuthProfile;
      if (authProfile?.id !== user.id) throw new Error('Player profile unavailable');
      writeCachedProfile(user.id, authProfile);

      setState({
        user,
        profile: authProfile,
        loading: false,
        isAuthenticated: true,
        isOnboarding: authProfile.player_state === 'onboarding' || !authProfile.tutorial_completed,
        isActive: authProfile.player_state === 'active',
      });
    } catch (error) {
      console.error('Error fetching auth state:', error);
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      if (cachedProfile) return;
      setSessionError('Could not load your player information. Check your connection and retry.');
      setState({
        user,
        profile: null,
        loading: false,
        isAuthenticated: true,
        isOnboarding: false,
        isActive: false,
      });
    }
  }, [setState]);

  const refresh = useCallback(async (refreshProfile = true) => {
    const generation = requestIdRef.current;
    if (mountedRef.current) {
      setSessionError(null);
      if (refreshProfile && !stateRef.current.profile) {
        setState(current => ({ ...current, loading: true }));
      }
    }
    try {
      const { data: { session }, error } = await withAuthDeadline(() => supabase.auth.getSession());
      if (!mountedRef.current || generation !== requestIdRef.current) return;
      if (error) throw error;
      await loadSession(session, refreshProfile);
    } catch (error) {
      if (!mountedRef.current || generation !== requestIdRef.current) return;
      console.error('Error reading auth session:', error);
      if (isTransientAuthError(error)) {
        // A network outage must not pretend the user signed out. On a cold
        // start, show an explicit retry surface without claiming authentication.
        setSessionError('Unable to reconnect to your session. Check your connection and retry.');
        setState(current => ({ ...current, loading: false }));
      } else {
        await loadSession(null, false);
      }
    }
  }, [loadSession, setState]);

  useEffect(() => {
    mountedRef.current = true;
    let disposed = false;
    const pendingEvents = new Set<ReturnType<typeof setTimeout>>();
    void refresh();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // refresh() already owns initial hydration. Processing INITIAL_SESSION
      // here as well was the source of the duplicate cold-start request.
      if (event === 'INITIAL_SESSION') return;

      // Supabase recommends deferring client work from inside this callback.
      const timer = setTimeout(() => {
        pendingEvents.delete(timer);
        if (!disposed) void loadSession(session, event === 'USER_UPDATED');
      }, 0);
      pendingEvents.add(timer);
    });

    const recheck = () => {
      if (document.visibilityState === 'visible' && stateRef.current.user) void refresh(false);
    };
    const verified = () => { void refresh(); };
    window.addEventListener(MFA_VERIFIED_EVENT, verified);
    document.addEventListener('visibilitychange', recheck);
    const checkTimer = window.setInterval(recheck, 60_000);

    return () => {
      mountedRef.current = false;
      disposed = true;
      pendingEvents.forEach(clearTimeout);
      requestIdRef.current += 1;
      subscription.unsubscribe();
      window.removeEventListener(MFA_VERIFIED_EVENT, verified);
      document.removeEventListener('visibilitychange', recheck);
      window.clearInterval(checkTimer);
    };
  }, [loadSession, refresh]);

  return createElement(
    AuthStateContext.Provider,
    { value: { ...state, refresh, sessionError, acceptSavedProfile } },
    children,
  );
}

export function useAuthState(): AuthStateValue {
  const value = useContext(AuthStateContext);
  if (!value) {
    throw new Error('useAuthState must be used within AuthStateProvider');
  }
  return value;
}
