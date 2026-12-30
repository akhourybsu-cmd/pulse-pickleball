import { ArrowRight, Check, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourtPhoto } from '@/components/homepage/HeroSection';
import { SIGNUP_URL } from '@/components/homepage/marketingContent';

export function PlayerHero({ isLoggedIn = false }: { isLoggedIn?: boolean }) {
  return (
    <section className="mkt-hero mkt-player-hero" aria-labelledby="player-heading">
      <CourtPhoto />
      <div className="mkt-container">
        <div className="mkt-hero-copy">
          <p className="mkt-eyebrow">
            <span className="mkt-live-dot" /> PULSE FOR PICKLEBALL PLAYERS
          </p>
          <h1 id="player-heading">
            Your next game
            <br /> <span>starts here.</span>
          </h1>
          <p className="mkt-hero-description">
            Get your doubles crew together, join a round robin and keep track of every score.
          </p>
          <div className="mkt-actions">
            <Link
              className="mkt-button mkt-button-gold play-action"
              to={isLoggedIn ? '/player/play' : SIGNUP_URL}
            >
              {isLoggedIn ? 'Find a game' : 'Create your free account'} <ArrowRight aria-hidden="true" />
            </Link>
            {isLoggedIn ? (
              <Link className="mkt-hero-explore" to="/player/dashboard">
                Open dashboard <ArrowRight aria-hidden="true" />
              </Link>
            ) : (
              <Link className="mkt-hero-explore" to="/demo">
                <Play aria-hidden="true" /> Try the demo
              </Link>
            )}
          </div>
          {!isLoggedIn && (
            <ul className="mkt-hero-notes" aria-label="Getting started">
              <li>
                <Check aria-hidden="true" /> No credit card
              </li>
              <li>
                <Check aria-hidden="true" /> No download needed
              </li>
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
