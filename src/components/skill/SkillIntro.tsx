import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CircleCheck, LockKeyhole, PlayCircle, Target } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GUIDE_PATH } from '@/lib/skill/knowledge';
import { AssessmentArtwork } from './AssessmentArtwork';
import './assessment-brand.css';
import './skill-assessment.css';

export function SkillIntro({ onStart, starting, hasDraft, minItems, maxItems, guest = false, answered = 0, draftVersion }: {
  onStart: () => void; starting?: boolean; hasDraft?: boolean; minItems: number;
  maxItems: number; guest?: boolean; answered?: number; draftVersion?: number;
}) {
  const earlier = hasDraft && draftVersion !== undefined && draftVersion < 4;
  return <div className="skill-studio skill-start">
    <header className="skill-intro-hero">
      <AssessmentArtwork />
      <div className="skill-start-title">
        <div className="skill-overline">Doubles skill assessment</div>
        <h1>Find your <em>level.</em></h1>
      </div>
      <p>See where your game stands, which shots you can count on and what to practice next.</p>
      <div className="skill-start-action">
        <Button onClick={onStart} disabled={starting} className="skill-primary-button min-h-12 h-auto w-full gap-3 whitespace-normal rounded-full py-3 text-[15px]">
          {starting ? 'Starting…' : hasDraft ? 'Resume assessment' : 'Start assessment'} <ArrowRight aria-hidden size={18} />
        </Button>
        <span>{hasDraft ? `${answered} answers saved` : '16 skills'} · {minItems}–{maxItems} questions</span>
      </div>
    </header>
    <div className="skill-start-note"><LockKeyhole size={15} aria-hidden />
      <span>{guest ? 'Free results before signup. Your answers stay in this browser for up to 7 days.' : 'Your answers save as you go. Organizers of your leagues may see your skill summary. Individual answers stay private.'}</span>
    </div>
    <section className="skill-start-steps" aria-label="How to take the assessment">
      <article><PlayCircle /><h2>Picture the play</h2>
        <p>Think of your last 10 doubles games against similar players. Open the court example if a shot is unfamiliar.</p></article>
      <article><CircleCheck /><h2>Count your chances</h2>
        <p>{earlier ? 'Your saved assessment keeps its original choices. Choose the response that best fits your recent games.' : <>Made 8 of 10 serves? Tap <b>8</b>. Estimate from recent games or count on court. Pick <b>Unsure</b> if you need more chances.</>}</p></article>
      <article><Target /><h2>Take it to the court</h2>
        <p>Get a {earlier ? <b>personal</b> : <b>1.5–4.5</b>} self-assessment and check your answers in play. Your match-based PULSE rating and DUPR stay unchanged.</p></article>
    </section>
    <Link className="skill-start-guide" to={GUIDE_PATH + '#score-meaning'}><BookOpen size={17} /> Explore skill levels and pickleball terms <ArrowRight size={15} /></Link>
  </div>;
}
