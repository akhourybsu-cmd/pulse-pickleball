import { reportFailure, trackStep } from '../launchHealth';
import { ASSESSMENT_VERSION } from './model';

export type AssessmentFunnelEvent = 'started' | 'completed' | 'save_requested' | 'auth_started' | 'saved' | 'save_failed' | 'invite_copied';
/** Integration point for consent-aware analytics. Never includes answers, levels, email or IDs. */
export function trackAssessmentFunnel(event: AssessmentFunnelEvent, version = ASSESSMENT_VERSION) {
  if (event === 'started' || event === 'completed' || event === 'saved') trackStep(event);
  if (event === 'save_failed') void reportFailure('save');
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('pulse:assessment', {
    detail: { event, version },
  }));
}
