import { requestRouteExit } from '@/lib/navigation/backActions';
import { useLocation, useNavigate } from 'react-router-dom';
import { useNavigationTrail } from '@/hooks/useNavigationTrail';
import { browserHistoryIndex, readReturnContext, returnHistoryDelta } from '@/lib/navigation/returnContext';
import { previousVisit } from '@/lib/navigation/routeOrigins';

export function useReturnNavigation(fallback = '/player/community', fallbackLabel = 'Communities', fallbackToHistory = false) {
  const location = useLocation();
  const navigate = useNavigate();
  const trail = useNavigationTrail();
  const context = readReturnContext(location.state);
  const previous = previousVisit(trail);
  const to = context?.to ?? previous?.to ?? fallback;
  return {
    to,
    hasSource: !!(context || previous),
    label: context?.label ?? previous?.label ?? fallbackLabel,
    goBack: () => {
      const index = browserHistoryIndex() ?? trail.current?.index;
      const source = context ?? (previous && { historyIndex: previous.index, to, label: previous.label, scrollY: 0 });
      const delta = source && returnHistoryDelta(source, index);
      if (delta != null) {
        if (delta === -1) requestRouteExit(browserHistoryIndex());
        navigate(delta);
      } else if (!source && !trail.current && fallbackToHistory && (index ?? 0) > 0) navigate(-1);
      else navigate(to, {
        replace: true,
        state: context ? { restoreScrollY: context.scrollY, restoreScrollFor: context.to } : undefined,
      });
    },
  };
}

/** For controls that explicitly name a parent (e.g. "Back to venue"),
 * skip any intermediate tools and reuse the parent's tab and scroll. */
export function useParentNavigation(parent: string) {
  const trail = useNavigationTrail();
  const navigate = useNavigate();
  return () => {
    const index = trail.current?.index;
    let source = previousVisit(trail);
    while (source?.index != null && index != null && source.index < index) {
      if (source.to.split(/[?#]/)[0] === parent) {
        navigate(source.index - index);
        return;
      }
      if (!source.to.startsWith(parent + '/')) break;
      source = previousVisit({ ...trail, current: source });
    }
    navigate(parent, { replace: true });
  };
}
