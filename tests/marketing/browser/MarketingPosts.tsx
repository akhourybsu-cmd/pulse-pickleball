import { Logo } from '@/components/Logo';
import { AssessmentArtwork } from '@/components/skill/AssessmentArtwork';

// Render at 1200 × 630 for the public link preview and admin download.
export function AssessmentPost() {
  return <div className="mkt-assessment" style={{ width: 1200, height: 630, position: 'relative', padding: '68px 76px' }}>
    <div style={{ width: 210 }}><Logo compact /></div>
    <div style={{ marginTop: 70, fontSize: 23, fontWeight: 600, letterSpacing: 4, color: '#87dfcf' }}>FREE SKILL ASSESSMENT</div>
    <h2 style={{ fontSize: 94 }}>Find your <span>doubles level.</span></h2>
    <div style={{ marginTop: 52, fontSize: 29, fontWeight: 500, color: '#d8e2e5' }}>pulsepb.com/skill-assessment</div>
    <div style={{ position: 'absolute', top: 102, right: 38, width: 500 }}><AssessmentArtwork /></div>
  </div>;
}

export function HomepagePost() {
  return <div className="mkt-hero" style={{ width: 1200, height: 630, padding: '78px 80px' }}>
    <picture className="mkt-hero-photo" style={{ left: '31%' }}>
      <img src="/images/marketing/pickleball-court.jpg" alt="" style={{ objectPosition: '48% center' }} />
    </picture>
    <div style={{ width: 225 }}><Logo compact /></div>
    <h1 style={{ fontSize: 91, marginTop: 75 }}>For the love<br />of <span>the game.</span></h1>
    <div style={{ marginTop: 58, fontSize: 25, fontWeight: 500, color: '#e2e5e6' }}>Your pickleball life, connected.</div>
  </div>;
}
