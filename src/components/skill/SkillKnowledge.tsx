import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GUIDE_PATH, KNOWLEDGE_SOURCES, SKILL_KNOWLEDGE, TECHNIQUE_LESSONS, getLevelContext, type KnowledgeSource } from '@/lib/skill/knowledge';
import { LEVEL_BANDS, SUBSKILL_LABELS, type Subskill } from '@/lib/skill/model';
import type { ScoringSnapshot } from '@/lib/skill/scoring';

export function KnowledgeLinks({ sources }: { sources: KnowledgeSource[] }) {
  return <ul className="skill-source-links">{sources.map(key => <li key={key}><a href={KNOWLEDGE_SOURCES[key].url} target="_blank" rel="noopener noreferrer">{KNOWLEDGE_SOURCES[key].label}</a></li>)}</ul>;
}

export function TechniqueLesson({ skill }: { skill: Subskill }) {
  const lesson = TECHNIQUE_LESSONS[skill];
  if (!lesson) return null;
  return <div className="rounded-xl border border-primary/20 bg-primary/5 p-3 space-y-2"><p className="text-sm font-semibold">See real technique · {lesson.topic}</p><p className="text-xs text-muted-foreground">Optional video lessons on the publisher’s site. Use the question’s success criteria to answer; the diagram illustrates placement and timing.</p><KnowledgeLinks sources={[lesson.source]} /></div>;
}

export function QuestionSkillHelp({ skill }: { skill: Subskill }) {
  const guide = SKILL_KNOWLEDGE[skill];
  return <details className="skill-question-help"><summary><BookOpen size={15} aria-hidden="true" /> About {SUBSKILL_LABELS[skill].toLowerCase()}</summary><div className="space-y-3"><p>{guide.definition}</p><p>{guide.misconception}</p><TechniqueLesson skill={skill} /><KnowledgeLinks sources={guide.sources} /><Link to={`${GUIDE_PATH}#skill-${skill}`} className="skill-quiet-link">Read the skill guide</Link></div></details>;
}

export function ScoreMeaning({ snapshot }: { snapshot: ScoringSnapshot }) {
  const current = getLevelContext(snapshot.estimatedLevelRaw);
  const [band, setBand] = useState(current.key);
  if (snapshot.scoringModelVersion < 2) return null;
  const roundedUp = snapshot.estimatedLevelDisplay >= current.max;
  const selected = LEVEL_BANDS.find(b => b.key === band) ?? current;
  const context = getLevelContext(selected.min);
  return <section className="skill-surface skill-wide skill-band-guide" aria-labelledby="skill-context-title">
    <div className="skill-section-head">
      <h2 id="skill-context-title">What this means on court</h2>
      <label>Explore levels
        <select value={band} onChange={e => setBand(e.target.value)}>
          {LEVEL_BANDS.map(b => <option key={b.key} value={b.key}>{b.label}{b.key === current.key ? ' · You' : ''}</option>)}
        </select>
      </label>
    </div>
    <div aria-live="polite" aria-atomic="true">
      <p className="skill-overline">{context.label} · {Math.max(1.5, selected.min)}{selected.min < 4.5 ? ' to below ' + selected.max : ' ceiling'}</p>
      {band !== current.key && <p className="skill-help">{context.meaning}</p>}
      <div className="skill-play-tips">
        <p><b>Where to play</b>{context.play}</p>
        <p><b>What to try</b>{context.next}</p>
      </div>
    </div>
    <p className="skill-help">Your band uses the score before rounding. {roundedUp && <>Your estimate is just below {current.max.toFixed(1)}, so it displays as {snapshot.estimatedLevelDisplay.toFixed(1)} while your band stays {current.label}. </>}A league organizer may use your summary to suggest a group. Your score doesn’t guarantee entry or change your PULSE Performance Rating or DUPR.</p>
    <Link to={GUIDE_PATH + '#score-meaning'} className="skill-quiet-link text-sm inline-flex items-center gap-2"><BookOpen size={15} /> How scoring works and what it’s based on</Link>
  </section>;
}
