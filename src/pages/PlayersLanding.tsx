import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { MeasurementChoice } from '@/components/MeasurementChoice';
import { HomepageNav, HomepageFooter } from '@/components/homepage';
import { FeatureTour } from '@/components/homepage/FeatureTour';
import { PlayerHero, PlayerInvite, FinalConversionSection } from '@/components/players-landing';
import { PageSEO } from '@/components/seo/PageSEO';
import { useAuthState } from '@/hooks/useAuthState';
import publicPages from '@/lib/publicPages.json';
import { isSkillAssessmentEnabled } from '@/lib/skill/featureFlag';
import '@/components/players-landing/players.css';

export default function PlayersLanding() {
  const { isAuthenticated } = useAuthState();

  return (
    <div className="mkt-page">
      <PageSEO {...publicPages.players} />
      <a className="mkt-skip-link" href="#main-content">
        Skip to content
      </a>
      <HomepageNav isLoggedIn={isAuthenticated} playerPage />
      <main id="main-content" tabIndex={-1}>
        <PlayerHero isLoggedIn={isAuthenticated} />
        <div className="player-invite-wrap">
          <div className="mkt-container">
            <PlayerInvite />
          </div>
        </div>
        {!isAuthenticated && (
          <div className="mkt-container mt-3">
            <MeasurementChoice />
          </div>
        )}
        <section className="mkt-section mkt-chapter" aria-labelledby="player-tour-heading">
          <div className="mkt-container mkt-chapter-grid">
            <div className="mkt-chapter-copy">
              <p className="mkt-eyebrow">INSIDE PULSE</p>
              <h2 id="player-tour-heading">
                Who’s playing?
                <br />
                <span>Which court?</span>
              </h2>
              <p>
                Make plans in a private Circle, check your next pairing on your phone and see where you stand
                in your league.
              </p>
              {isSkillAssessmentEnabled() ? (
                <Link className="mkt-text-link" to="/skill-assessment?source=homepage">
                  Estimate your doubles level for free <ArrowRight aria-hidden="true" />
                </Link>
              ) : (
                <Link className="mkt-text-link" to="/pickleball-guide">
                  Read the pickleball guide <ArrowRight aria-hidden="true" />
                </Link>
              )}
            </div>
            <FeatureTour group="players" />
          </div>
        </section>
        <FinalConversionSection isLoggedIn={isAuthenticated} />
      </main>
      <HomepageFooter isLoggedIn={isAuthenticated} />
    </div>
  );
}
