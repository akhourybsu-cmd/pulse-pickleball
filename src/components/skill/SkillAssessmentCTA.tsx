import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useSkillProfileSummary } from '@/hooks/useSkillProfileSummary';
import { isSkillAssessmentEnabled } from '@/lib/skill/featureFlag';
import { SkillCourt } from './SkillCourt';
import './assessment-brand.css';

export function SkillAssessmentCTA({ userId }: { userId?: string }) {
  const navigate = useNavigate();
  const { row, loaded, error, retry } = useSkillProfileSummary(userId);
  if (!isSkillAssessmentEnabled()) return null;
  const level = row?.self_assessed_level;
  const report = '/player/self-assessment?mode=view';
  return (
    <section className="skill-entry" aria-label="PULSE skill self-assessment">
      {!loaded ? (
        <p role="status" className="py-5 text-sm text-muted-foreground">Loading your assessment…</p>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm">Your assessment couldn’t load.</p>
          <Button onClick={retry} className="min-h-11 rounded-full" variant="outline">Retry</Button>
        </div>
      ) : (
        <>
          <div className="flex min-w-0 items-center gap-3">
            {level != null ? (
              <>
                <strong className="skill-entry-level">{level.toFixed(1)}</strong>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-muted-foreground">Self-assessed level</p>
                  <h2 className="font-display text-lg font-bold leading-tight">{row?.self_assessed_band || 'Your estimate'}</h2>
                  <p className="mt-1 text-xs leading-snug text-muted-foreground">Separate from your match rating.</p>
                </div>
              </>
            ) : (
              <>
                <SkillCourt />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold leading-tight">Your skill fingerprint</h2>
                  <p className="mt-1 text-sm leading-snug text-muted-foreground">Find your strengths and what to practice next.</p>
                </div>
              </>
            )}
          </div>
          <div data-testid="profile-assessment-actions" className="relative mt-3 min-w-0">
            {level != null ? (
              <div className="skill-entry-actions">
                <Button onClick={() => navigate(report)} variant="outline" className="h-auto min-h-11 whitespace-normal rounded-full px-2 py-2">
                  View assessment
                </Button>
                <Button onClick={() => navigate(report + '&share=1')} variant="outline" className="h-auto min-h-11 whitespace-normal rounded-full px-2 py-2">
                  <Share2 aria-hidden /> Share card
                </Button>
              </div>
            ) : (
              <Button variant="outline" className="h-auto min-h-11 w-full gap-2 whitespace-normal rounded-full px-2 py-2" onClick={() => navigate('/player/self-assessment')}>
                <span className="min-w-0 break-words">Take the Skill Assessment</span><ArrowUpRight aria-hidden />
              </Button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
