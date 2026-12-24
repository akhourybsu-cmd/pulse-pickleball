import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { browserHistoryIndex } from '@/lib/navigation/returnContext';
import { listenForBrowserBack, nativeParent } from '@/lib/navigation/backActions';
import { newTrail, recordVisit } from '@/lib/navigation/routeOrigins';
import { NavigationTrail as Trail } from '@/hooks/useNavigationTrail';

export function NavigationTrailProvider({ accountId, children }: { accountId?: string; children: ReactNode }) {
  const location = useLocation();
  const action = useNavigationType();
  const navigate = useNavigate();
  const committed = useRef(newTrail(accountId));
  const trail = useMemo(() => {
    const previous = committed.current;
    return recordVisit(previous.accountId === accountId ? previous : newTrail(accountId),
      location, action, browserHistoryIndex());
  }, [accountId, action, location]);
  useLayoutEffect(() => { committed.current = trail; }, [trail]);
  // Install once, before BrowserRouter's layout effect registers its listener.
  // Chromium dispatches window popstate handlers in registration order.
  useLayoutEffect(() => listenForBrowserBack(() => committed.current.current?.index), []);
  useLayoutEffect(() => {
    if (typeof window === 'undefined') return;
    const onNativeRootBack = (event: Event) => {
      const parent = nativeParent(location.pathname);
      if (parent && accountId) {
        event.preventDefault();
        navigate(parent, { replace: true });
      }
    };
    window.addEventListener('pulse:root-back', onNativeRootBack);
    return () => window.removeEventListener('pulse:root-back', onNativeRootBack);
  }, [navigate, accountId, location.pathname]);
  return <Trail.Provider value={trail}>{children}</Trail.Provider>;
}
