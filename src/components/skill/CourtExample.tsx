import { lazy, Suspense } from 'react';
import type { AssessmentItem } from '@/lib/skill/model';

const CourtScenario = lazy(() => import('./CourtScenario').then(m => ({ default: m.CourtScenario })));

/** Keep the animation player out of the introductory and mobile question screens until requested. */
export function CourtExample({ item }: { item: AssessmentItem }) {
  return <Suspense fallback={<p role="status">Loading court…</p>}><CourtScenario item={item} /></Suspense>;
}
