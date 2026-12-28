import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { isSkillAssessmentEnabled } from '@/lib/skill/featureFlag';
import { AssessmentArtwork } from '@/components/skill/AssessmentArtwork';

export function AssessmentSection() {
  if (!isSkillAssessmentEnabled()) return null;
  return <section id="assessment" className="mkt-assessment" aria-labelledby="assessment-heading">
    <div className="mkt-container mkt-assessment-inner">
      <div className="mkt-assessment-copy">
        <p className="mkt-eyebrow">FREE SKILL ASSESSMENT</p>
        <h2 id="assessment-heading">Find your <span>doubles level.</span></h2>
        <p>From serves to kitchen resets, see where your game shines and what to practice next. Get a provisional level and a full breakdown before signing up.</p>
        <div className="mkt-assessment-actions">
          <Link className="mkt-button mkt-button-gold" to="/skill-assessment?source=homepage">Take the assessment <ArrowRight aria-hidden="true" /></Link>
          <Link className="mkt-text-link" to="/pickleball-guide">Pickleball fundamentals <ArrowRight aria-hidden="true" /></Link>
        </div>
      </div>
      <AssessmentArtwork />
    </div>
  </section>;
}
