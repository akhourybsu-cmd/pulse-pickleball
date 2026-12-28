import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, Search } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { PageSEO } from '@/components/seo/PageSEO';
import { PulseTrace } from '@/components/skill/PulseTrace';
import { KnowledgeLinks, TechniqueLesson } from '@/components/skill/SkillKnowledge';
import { SkillExamples } from '@/components/skill/SkillExamples';
import { ASSESSMENT_REFERENCES, FUNDAMENTALS, GLOSSARY, GUIDE_PATH, KNOWLEDGE_REVIEWED, KNOWLEDGE_SOURCES, SKILL_KNOWLEDGE, getLevelContext } from '@/lib/skill/knowledge';
import { LEVEL_BANDS, SUBSKILL_GROUPS, SUBSKILL_LABELS, type Subskill } from '@/lib/skill/model';
import { isSkillAssessmentEnabled } from '@/lib/skill/featureFlag';
import '@/components/skill/assessment-brand.css';

export default function PickleballGuide() {
  const [query, setQuery] = useState('');
  const { hash } = useLocation();
  const focusSkill = hash.startsWith('#skill-') ? hash.slice(7) : '';
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);
  const matches = (skill: Subskill) => [SUBSKILL_LABELS[skill], ...Object.values(SKILL_KNOWLEDGE[skill])].join(' ').toLowerCase().includes(query.trim().toLowerCase());
  const count = Object.keys(SKILL_KNOWLEDGE).filter(s => matches(s as Subskill)).length;
  return <div className="skill-studio skill-public">
    <PageSEO title="Pickleball Fundamentals & PULSE Score Guide" description="Learn the rules, 16 pickleball skills, practice observations and the difference between a PULSE self-assessment and a match rating." path={GUIDE_PATH} />
    <header className="skill-public-nav"><div className="skill-public-nav-inner"><Link to="/" className="skill-brand-link" aria-label="PULSE home"><Logo compact /></Link><Link className="skill-quiet-link text-sm" to="/">Back to PULSE</Link></div></header>
    <main className="skill-public-main skill-guide space-y-6">
      <section className="skill-intro-hero"><div className="skill-overline">The PULSE learning library · no account needed</div><h1>Understand the play.<br /><em>Understand your score.</em></h1><p>Practical pickleball fundamentals, the meaning of each assessed skill, and a clear way to read your PULSE analysis.</p><PulseTrace /></section>
      <nav className="skill-guide-nav" aria-label="Guide sections"><Link to="#score-meaning">Your PULSE numbers</Link><Link to="#fundamentals">Rules & fundamentals</Link><Link to="#skills">16 skills</Link><Link to="#glossary">Terminology</Link><Link to="#sources">Sources</Link></nav>

      <section id="score-meaning" className="skill-surface space-y-5">
        <div className="skill-section-head"><div><h2>Three numbers with different meanings</h2><small>Use the right kind of evidence for the question you want to answer</small></div><BookOpen aria-hidden="true" /></div>
        <div className="skill-guide-columns">
          <article><h3>PULSE Self-Assessed Level</h3><p>A provisional estimate from your reported doubles situations. The current scale runs from 1.5 to 4.5. It describes the answers you gave and needs confirmation in play.</p></article>
          <article><h3>Evidence confidence</h3><p>How much answer coverage and agreement supports that estimate. Self-report contributes at most 60/100. A confidence of 55 is not a 55% chance your level is correct.</p></article>
          <article><h3>PULSE Performance Rating</h3><p>A separate match-based number influenced by eligible, verified results within PULSE. Completing or saving this assessment does not change it. It does not diagnose individual strokes.</p></article>
        </div>
        <p className="skill-guide-callout">PULSE’s numbers and band names are not a conversion to USA Pickleball skill levels, DUPR, or tournament eligibility. Use your estimate to plan practice. Check the organizer’s placement rules before entering an event.</p>
        <details><summary>Who can see my level?</summary><div className="space-y-3">
          <p>Your individual answers stay private to you. Authorized league organizers can use a visible skill summary to suggest a division or find a substitute. League entry rules still apply.</p>
          <p>When you finish in the player area, a new summary is visible to organizers of leagues you’re in. A new profile created by saving a guest assessment starts private. Existing profiles keep their visibility when you retake the assessment.</p>
          <p>If you choose to share a card, anyone you send it to can see the information on it. Practice tallies in a report stay on that screen and never appear on your card.</p>
        </div></details>
        <details><summary>How the self-assessment calculation works</summary><div className="space-y-3">
          <p>Think of 10 similar chances against comparable players in recent doubles games. Pick any whole number from 0 to 10. Seven successful returns means 7, even if you lost those points. For a three-shot question, count each full rally once. Choose Unsure if you lack experience. It stays out of your success score.</p>
          <p>The first 16 questions cover all 16 skills. You’ll normally answer 37–48 in total, including follow-ups tailored to your answers. A report requires 20 or more scored answers, at least two for each of eight skills including all six essentials, and evidence across at least three of the four measures.</p>
          <p>Making 8 of 10 simple serves and making 8 of 10 deep serves at game point are different evidence. PULSE assigns each situation a provisional difficulty where it expects 8 successes in 10. It looks for the skill level that best fits your answers across situations. More than one answer lets a skill go up to half a level beyond its hardest scored situation.</p>
          <p>Execution and repeatability each carry 30% weight, decisions and placement 25%, and pressure 15%. These weights influence the fit for each skill when those questions have answers.</p>
          <p>The overall blend uses the equal average of answered skills (65%), the lowest answered essential skill (20%), and strategy (15%). When strategy is unanswered, its term uses the overall skill average. The estimate is capped at 0.5 above the lowest essential estimate, and within 1.5–4.5.</p>
          <p>Essential skills are serve, return, dinking, third-shot drop, resets and positioning. Extra follow-up questions add evidence without giving a skill more votes in the overall average. At least two scored answers are needed to mark a skill as supported; full results require broader coverage.</p>
          <p>Percentages show how often you reported success. They don’t rank you against other players. The guide range widens when evidence is thin or inconsistent. It has no validated statistical confidence level.</p>
          <p>Earlier reports keep their original questions and scores. Versions 2 and 3 used steps of two. Today’s assessment accepts every whole count. Compare similar situations across games before treating a change as progress.</p>
        </div></details>
        <details><summary>PULSE bands and useful practice directions</summary><p>These are PULSE learning suggestions, not official skill certifications or a claim that every skill in a band is present. Your band uses the score before it rounds to one decimal for display.</p>
          <div className="skill-guide-bands">{LEVEL_BANDS.map(band => {
            const context = getLevelContext(band.min);
            return <article key={band.key}><h3>{band.label} <small>{Math.max(1.5, band.min)}{band.min < 4.5 ? ` to below ${band.max}` : ' · model ceiling'}</small></h3><p>{context.meaning}</p><p>{context.play}</p><p><strong>Try this next.</strong> {context.next}</p></article>;
          })}</div>
        </details>
      </section>

      <section id="fundamentals" className="skill-surface space-y-5"><div className="skill-section-head"><div><h2>Rules and fundamentals before technique</h2><small>Rules define legal play. Technique and strategy describe useful choices.</small></div></div>
        <div className="skill-guide-columns">{FUNDAMENTALS.map(f => <article key={f.id}><h3>{f.title}</h3><p>{f.text}</p><KnowledgeLinks sources={[f.source]} /></article>)}</div>
        <p>For exact procedures, exceptions and event formats, use the <a className="skill-quiet-link" href="https://usapickleball.org/rules/" target="_blank" rel="noopener noreferrer">current official rulebook</a>. These short explanations are not a referee certification.</p>
      </section>

      <section id="skills" className="skill-surface space-y-5"><div className="skill-section-head"><div><h2>The 16 skills in your fingerprint</h2><small>Definitions, purpose, observable evidence and common misunderstandings</small></div></div>
        <label className="skill-guide-search"><Search size={18} aria-hidden="true" /><span className="sr-only">Search pickleball skills</span><input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search a skill, shot or situation" /></label>
        <p role="status" className="skill-help">{count} skills found</p>
        {SUBSKILL_GROUPS.map(group => {
          const skills = group.subskills.filter(matches);
          return skills.length > 0 && <div key={group.key} className="skill-guide-group"><h3>{group.label}</h3>{skills.map(skill => {
            const guide = SKILL_KNOWLEDGE[skill];
            return <details id={`skill-${skill}`} key={skill} open={focusSkill === skill || query.trim().length > 0}>
              <summary>{SUBSKILL_LABELS[skill]}</summary><div className="space-y-3"><p>{guide.definition}</p><p><strong>Why it matters:</strong> {guide.purpose}</p><p><strong>Evidence to look for:</strong> {guide.lookFor}</p><p><strong>Common misunderstanding:</strong> {guide.misconception}</p><p><strong>Try observing:</strong> {guide.practice}</p><SkillExamples skill={skill} /><TechniqueLesson skill={skill} /><KnowledgeLinks sources={guide.sources} /></div>
            </details>;
          })}</div>;
        })}
        <p className="skill-guide-callout">Practice observations are suggestions, not pass/fail rating thresholds. Learn in drills, then answer the assessment from actual games. Record comparable opportunities across several games and partners; do not count only your best attempts.</p>
      </section>

      <section id="glossary" className="skill-surface space-y-5"><h2>Know the language</h2><dl className="skill-guide-glossary">{GLOSSARY.map(([term, definition]) => <div key={term}><dt>{term}</dt><dd>{definition}</dd></div>)}</dl><KnowledgeLinks sources={['terms', 'reset']} /></section>
      <section className="skill-surface space-y-4"><h2>What this assessment cannot establish</h2><p>Self-report does not directly observe technique, rules knowledge, physical capacity, sportsmanship or mental health. Pressure questions sample reported game behavior. Singles, wheelchair/adaptive play and advanced specialist shots need their own evaluation; this doubles model is not validated for those contexts.</p><p>Use the breakdown to choose a learning conversation. Ask a coach or experienced partner to observe the same situations over several sessions. Tournament placement should follow the organizer’s requirements.</p></section>
      <section id="sources" className="skill-surface space-y-4">
        <h2>What the assessment is based on</h2>
        <p>USA Pickleball’s <a className="skill-quiet-link underline" target="_blank" rel="noopener noreferrer" href={ASSESSMENT_REFERENCES.matrix.url}>skill matrix</a> describes how serves, returns, dinks, third shots, volleys and strategy develop. Its <a className="skill-quiet-link underline" target="_blank" rel="noopener noreferrer" href={ASSESSMENT_REFERENCES.observation.url}>3.5 assessment sheet</a> gives observers specific skills to watch. PULSE asks you about those kinds of plays using its own scale.</p>
        <p>Why count situations? <a className="skill-quiet-link underline" target="_blank" rel="noopener noreferrer" href={ASSESSMENT_REFERENCES.matchStudy.url}>Lozano and colleagues (2025)</a> analyzed 6,839 shots in eight professional men’s doubles matches. They found 60.5% of rallies lasted 3–10 shots. Looking at individual shots and sequences gives you more to learn from than the final point alone. That small professional sample cannot set a recreational player’s level.</p>
        <p>To check your estimate, open the on-court counter in a new report. Have a partner count the next 10 comparable chances, including misses. Repeat with different opponents. One set is a starting point. These counts stay separate from your score.</p>
        <p className="skill-guide-callout">The numerical anchors, weights, confidence limits and band interpretations are PULSE design choices. Real-player and independent-coach calibration remains necessary.</p>
        <h3>Teaching references</h3>
        <p>Teaching links checked {KNOWLEDGE_REVIEWED}. Explanations and practice prompts are written for PULSE. USA Pickleball does not endorse or certify the PULSE scoring model. Rules and source material can change.</p><KnowledgeLinks sources={Object.keys(KNOWLEDGE_SOURCES) as (keyof typeof KNOWLEDGE_SOURCES)[]} />
      </section>
      <div className="flex flex-wrap items-center justify-between gap-4"><Link className="inline-flex items-center gap-2 skill-quiet-link" to="/"><ArrowLeft size={16} /> Back to PULSE</Link>{isSkillAssessmentEnabled() && <Link className="skill-primary-button rounded-xl px-5 py-3 inline-flex items-center gap-2" to="/skill-assessment?source=guide">Go to my assessment <ArrowRight size={16} /></Link>}</div>
    </main>
  </div>;
}
