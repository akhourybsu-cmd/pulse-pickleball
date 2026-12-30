import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { SIGNUP_URL } from '@/components/homepage/marketingContent';

export function FinalConversionSection({ isLoggedIn = false }: { isLoggedIn?: boolean }) {
  return (
    <section className="mkt-closing" aria-labelledby="player-closing">
      <div className="mkt-container mkt-closing-grid">
        <div>
          <p className="mkt-eyebrow">AFTER THE LAST POINT</p>
          <h2 id="player-closing">Keep the score. Plan the rematch.</h2>
          <p>Record a match with your partners and follow your PULSE rating as verified results come in.</p>
        </div>
        <div className="mkt-closing-actions">
          <Link className="mkt-button mkt-button-gold" to={isLoggedIn ? '/player/matches/new' : SIGNUP_URL}>
            {isLoggedIn ? 'Record a match' : 'Join PULSE free'} <ArrowRight aria-hidden="true" />
          </Link>
          {!isLoggedIn && (
            <span>
              Already a member? <Link to="/auth">Sign in</Link>
            </span>
          )}
        </div>
      </div>
    </section>
  );
}
