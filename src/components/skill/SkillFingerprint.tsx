import { Link } from 'react-router-dom';
import { useId, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Activity, ArrowUpRight, CheckCheck, ChevronDown, Info, Layers3, RotateCcw, Target, TrendingUp, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Logo } from '@/components/Logo';
import { DOMAIN_LABELS, SUBSKILL_LABELS, SUBSKILL_GROUPS, type Subskill } from '@/lib/skill/model';
import type { Responses, ScoringSnapshot } from '@/lib/skill/scoring';
import { explainScore } from '@/lib/skill/scoreExplanation';
import { MEASURE_LABELS } from '@/lib/skill/questionBankV2';
import { assessmentBank } from '@/lib/skill/banks';
import { PulseTrace } from './PulseTrace';
import './assessment-brand.css';
import { ScoreMeaning } from './SkillKnowledge';
import './skill-assessment.css';
import { CourtCheck } from './CourtCheck';
import { GUIDE_PATH, getLevelContext } from '@/lib/skill/knowledge';

const TONES = ['gold', 'teal', 'blue', 'violet'] as const;

export function SkillFingerprint({ snapshot, readAnswers, reportAction, completedAt, onRetake, canRetake, nextRetakeLabel, onShare }: {
  snapshot: ScoringSnapshot; readAnswers?: () => Promise<Responses>; reportAction?: ReactNode; completedAt?: string | null; onRetake?: () => void;
  canRetake?: boolean; nextRetakeLabel?: string | null; onShare?: () => void;
}) {
  const reduced = useReducedMotion();
  return <motion.div className="skill-studio skill-report-grid" initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .4 }}>
    <header className="skill-wide skill-report-toolbar">
      <div><h1>Skill Fingerprint</h1><p>{completedAt ? `Doubles · ${new Date(completedAt).toLocaleDateString()}` : 'Doubles self-assessment'}</p></div>
      {(reportAction || onShare) && <div className="skill-report-actions">
        {reportAction}
        {onShare && <Button onClick={onShare} className="skill-primary-button gap-2 min-h-11"><Share2 size={16} /> Share card</Button>}
      </div>}
    </header>
    <ScoreHero snapshot={snapshot} />
    <Tabs defaultValue="overview" className="skill-wide skill-report-tabs">
      <TabsList aria-label="Assessment results" className="grid grid-cols-3">
        <TabsTrigger value="overview">Overview</TabsTrigger>
        <TabsTrigger value="skills">Skills</TabsTrigger>
        <TabsTrigger value="scoring">Scoring</TabsTrigger>
      </TabsList>
      {/* Keep the comparison and private practice tally in place between tabs. */}
      <TabsContent value="overview" forceMount className="skill-report-grid">
        <ReportOverview snapshot={snapshot} readAnswers={readAnswers} />
      </TabsContent>
      <TabsContent value="skills" forceMount className="skill-report-grid">
        <SkillBreakdown snapshot={snapshot} />
      </TabsContent>
      <TabsContent value="scoring" forceMount className="skill-report-grid">
        <ScoreCalculation snapshot={snapshot} />
        <ScoreEvidence snapshot={snapshot} />
      </TabsContent>
    </Tabs>
    <footer className="skill-wide skill-assessment-details">
      <p className="skill-help">Scoring model v{snapshot.scoringModelVersion} · {snapshot.meta.answeredCount} answers · {snapshot.meta.scoredCount} scored · {snapshot.meta.notSureCount} unsure</p>
      {onRetake && <div><Button variant="outline" className="gap-2" onClick={onRetake} disabled={!canRetake}><RotateCcw size={14} /> Retake assessment</Button>{!canRetake && nextRetakeLabel && <p className="skill-help mt-2">{nextRetakeLabel}</p>}</div>}
      <p className="skill-help w-full">Retake after more games. Use match results or a coach’s observations to confirm progress.</p>
    </footer>
  </motion.div>;
}

function ReportOverview({ snapshot, readAnswers }: { snapshot: ScoringSnapshot; readAnswers?: () => Promise<Responses> }) {
  const practiceFocus = snapshot.developmentPriorities.length ? snapshot.developmentPriorities.slice(0, 3)
    : snapshot.subskills.filter(s => !s.insufficientEvidence).sort((a, b) => a.rawLevel - b.rawLevel).slice(0, 3);
  return <>
    <ScoreMeaning snapshot={snapshot} />
    <section className="skill-surface" data-tone="teal" aria-labelledby="skill-strengths-title">
      <SectionHeading id="skill-strengths-title" icon={<TrendingUp />} title="Where your game shines" subtitle="Relative strengths from your answers" />
      {snapshot.strengths.length ? <ul className="skill-insight-list">{snapshot.strengths.map(s => {
        const count = snapshot.subskills.find(skill => skill.subskill === s.subskill)?.evidenceCount;
        return <li key={s.subskill}>
          <span className="skill-insight-number">{s.displayLevel.toFixed(1)}</span>
          <div><h3>{SUBSKILL_LABELS[s.subskill]}</h3><p className="skill-help">
            {snapshot.scoringModelVersion >= 2 && count ? `${count} supporting ${count === 1 ? 'answer' : 'answers'}` : s.reason}
          </p></div>
        </li>;
      })}</ul> : <p className="skill-help">No clear relative strength stands out yet. Open Skills to see where more game experience would help.</p>}
      {snapshot.primaryStyle && <p className="skill-help mt-4">Playing style: <strong className="text-foreground">{snapshot.primaryStyle.label}</strong> · {snapshot.primaryStyle.stage}{snapshot.secondaryStyle ? ` / ${snapshot.secondaryStyle.label}` : ''}</p>}
    </section>
    <section className="skill-surface" aria-labelledby="skill-priorities-title">
      <SectionHeading id="skill-priorities-title" icon={<Target />} title="Your next-game focus" subtitle="Pick one target for your next few games" />
      {!snapshot.developmentPriorities.length && <p className="skill-help">No clear relative weakness stood out. Start with one of these skills.</p>}
      {practiceFocus.map((priority, index) => {
        const candidates = snapshot.scoringModelVersion >= 2 ? assessmentBank(snapshot.scoringModelVersion).filter(i => i.subskill === priority.subskill) : [];
        const scenario = candidates.find(i => i.dimension === (priority.displayLevel < 3 ? 'execution' : 'consistency')) ?? candidates[0];
        return <details className="skill-practice-card" key={priority.subskill} open={index === 0}>
          <summary>{SUBSKILL_LABELS[priority.subskill]}<ChevronDown size={16} aria-hidden /></summary>
          {scenario ? <><p>{scenario.situation}</p><p><strong>Count a success when:</strong> {scenario.success}</p>{scenario.observation && <p className="skill-help">{scenario.observation.note}</p>}</> : <p>Observe this skill during games and discuss it with a coach or experienced partner.</p>}
        </details>;
      })}
    </section>
    {snapshot.scoringModelVersion === 4 && readAnswers && <CourtCheck readAnswers={readAnswers} focus={practiceFocus[0]?.subskill} />}
  </>;
}

function SkillBreakdown({ snapshot }: { snapshot: ScoringSnapshot }) {
  const evidence = snapshot.meta.evidence;
  return <>
    <section className="skill-surface skill-wide" aria-labelledby="skill-domains-title">
      <SectionHeading id="skill-domains-title" icon={<Layers3 />} title="Your game, skill by skill" subtitle="Skill areas on the same scale as your level" />
      <div className="skill-domain-grid">{snapshot.domains.map((d, i) => <SkillBar key={d.domain} label={DOMAIN_LABELS[d.domain]} level={d.displayLevel}
        insufficient={d.insufficientEvidence || snapshot.subskills.some(s => s.domain === d.domain && s.insufficientEvidence)} evidenceCount={d.evidenceCount} version={snapshot.scoringModelVersion} tone={TONES[i % 4]} />)}</div>
      {snapshot.domains.some(d => d.insufficientEvidence) || snapshot.subskills.some(s => s.insufficientEvidence)
        ? <p className="skill-help mt-5">“Not enough information” means a skill needs more answers. It does not mean a low level.</p> : null}
    </section>
    <section className="skill-surface skill-wide" aria-labelledby="skill-detail-title">
      <SectionHeading id="skill-detail-title" icon={<Layers3 />} title="Explore all 16 skills" subtitle="Open a group to see individual scores and answer counts" />
      {SUBSKILL_GROUPS.map(group => <SubskillGroup key={group.key} title={group.label} subskills={group.subskills} snapshot={snapshot} />)}
    </section>
    {evidence && <section className="skill-surface skill-wide" aria-labelledby="skill-measures-title">
      <SectionHeading id="skill-measures-title" icon={<Activity />} title="Four views of your game" subtitle="Your reported success in the situations you answered" />
      <div className="skill-dimension-grid">
        {evidence.dimensions.map((d, i) => <article className="skill-dimension" data-tone={TONES[i]} key={d.dimension}>
          <h3>{MEASURE_LABELS[d.dimension]}</h3>
          <div className="skill-dimension-value">{d.successRate === null ? '—' : `${Math.round(d.successRate * 100)}%`}<small>{d.successRate === null ? 'unmeasured' : 'reported success'}</small></div>
          <Track value={(d.successRate ?? 0) * 100} label={`${MEASURE_LABELS[d.dimension]}: ${d.successRate === null ? 'not enough evidence' : `${Math.round(d.successRate * 100)} percent reported success`}`} />
          <p>{d.scored} supporting answers{d.answered > d.scored ? ` · ${d.answered - d.scored} unsure` : ''}</p>
        </article>)}
      </div>
      <div className="skill-evidence-note"><Info size={14} /><p className="skill-help">These percentages summarize your own answers, not your percentile among players. Question difficulty and the number of answers vary, so compare the situations as well as the percentages.</p></div>
    </section>}
  </>;
}

function ScoreEvidence({ snapshot }: { snapshot: ScoringSnapshot }) {
  const evidence = snapshot.meta.evidence;
  return <section className="skill-surface skill-wide" aria-labelledby="skill-evidence-title">
    <SectionHeading id="skill-evidence-title" icon={<CheckCheck />} title="How much supports this?" subtitle="Evidence confidence, separate from your skill level" />
    <div className="skill-confidence-label"><span>{snapshot.confidence.label}</span><strong>{snapshot.confidence.total}<small className="text-muted-foreground text-xs"> / 100</small></strong></div>
    <Track value={snapshot.confidence.total} label={`Evidence confidence ${snapshot.confidence.total} of 100`} tone="teal" />
    {snapshot.scoringModelVersion >= 2 && <div className="space-y-4 mt-5">
      <EvidenceRow title="Answer coverage" value={snapshot.confidence.completionCoverage} max={40} />
      <EvidenceRow title="Agreement across answers" value={snapshot.confidence.internalConsistency} max={20} />
      <div className="skill-calculation"><p className="skill-help">Independent coach / match evidence<br /><span className="text-foreground">Not included in this assessment</span></p><span className="skill-tag">Self-report only</span></div>
      <p className="skill-help">Self-report can contribute at most 60 of 100 confidence points. Confidence reflects coverage and agreement, not the probability that your level is correct. The guide range is not a validated confidence interval.</p>
    </div>}
    {evidence?.limitations.map(note => <p key={note} className="skill-help mt-3">{note}</p>)}
    {snapshot.contradictions.length > 0 && <p className="skill-help mt-3">{snapshot.contradictions.length} answer pattern(s) need a closer look: success was reported more often in a harder situation than in a foundation situation. This reduces evidence confidence.</p>}
  </section>;
}

function ScoreHero({ snapshot }: { snapshot: ScoringSnapshot }) {
  const evidence = snapshot.meta.evidence;
  return <section className="skill-surface skill-report-hero skill-wide" aria-labelledby="skill-level-title">
    <div className="skill-hero-top"><Logo compact className="skill-report-logo" /><span className="skill-tag"><span className="skill-status-dot" /> Provisional</span></div>
    <div className="skill-hero-body">
      <LevelGauge snapshot={snapshot} />
      <div className="skill-hero-copy"><h2 id="skill-level-title">{snapshot.displayBand}</h2>
        <p>{snapshot.scoringModelVersion >= 2 ? getLevelContext(snapshot.estimatedLevelRaw).meaning : 'Use your answers to identify strengths and choose what to practice next.'}</p>
        <div className="skill-hero-range"><strong>{snapshot.lowerBound.toFixed(1)}–{snapshot.upperBound.toFixed(1)}</strong><span>Approximate range</span></div>
      </div>
    </div>
    <PulseTrace className="skill-hero-pulse" />
    <div className="skill-hero-stats"><div><strong>{snapshot.meta.scoredCount}</strong><span>Scored answers</span></div>
      <div><strong>{evidence ? `${evidence.skillsCovered}/16` : snapshot.subskills.filter(s => !s.insufficientEvidence).length}</strong><span>Skills covered</span></div>
      <div><strong>{evidence ? `${evidence.essentialSkillsCovered}/6` : snapshot.meta.notSureCount}</strong><span>{evidence ? 'Essentials' : 'Unsure answers'}</span></div>
    </div>
  </section>;
}

function LevelGauge({ snapshot }: { snapshot: ScoringSnapshot }) {
  const gradient = `skill-gauge-${useId().replace(/:/g, '')}`;
  const min = snapshot.scoringModelVersion >= 2 ? 1.5 : 1;
  const max = snapshot.scoringModelVersion >= 2 ? 4.5 : 4.7;
  const percent = Math.max(0, Math.min(100, (snapshot.estimatedLevelDisplay - min) / (max - min) * 100));
  const level = snapshot.estimatedLevelDisplay.toFixed(1);
  const scale = `${min.toFixed(1)}–${max.toFixed(1)}`;
  return <div className="skill-gauge" role="img" aria-label={`Self-assessed level ${level}. Assessment scale ${scale}`}>
    <svg viewBox="0 0 240 240" className="skill-gauge-svg" aria-hidden="true">
      <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#fff0b6" /><stop offset=".55" stopColor="#ffd16a" /><stop offset="1" stopColor="#ca902e" /></linearGradient></defs>
      <circle className="skill-gauge-halo" cx="120" cy="120" r="111" stroke="#ffd16a" strokeWidth="1" fill="none" opacity=".16" />
      <circle cx="120" cy="120" r="108" stroke="#ffd16a35" strokeWidth="2" strokeDasharray="1 9" fill="none" />
      <circle cx="120" cy="120" r="95" fill="#121b24" stroke="#f3d89212" strokeWidth="9" />
      <circle className="skill-gauge-signal" cx="120" cy="120" r="95" fill="none" stroke={`url(#${gradient})`} strokeWidth="9" strokeLinecap="round" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - percent} transform="rotate(-90 120 120)" />
      <circle cx="120" cy="120" r="82" stroke="#ffffff09" strokeWidth="1" fill="none" />
    </svg>
    <div className="skill-gauge-value"><strong>{level}</strong><span>Self-assessed</span><small>Scale {scale}</small></div>
  </div>;
}

function ScoreCalculation({ snapshot }: { snapshot: ScoringSnapshot }) {
  const explanation = explainScore(snapshot);
  if (!explanation) return null;
  return <section className="skill-surface skill-wide" aria-labelledby="skill-calculation-title">
    <SectionHeading id="skill-calculation-title" icon={<Layers3 />} title="How your level comes together" subtitle="Skill estimates are blended, then checked against your essential doubles foundation" />
    <div className="skill-factor-list">{explanation.factors.map(f => <article className="skill-factor" data-tone={f.tone} key={f.label}>
      <div className="skill-factor-number"><strong>{f.weight}%</strong><span>{f.level.toFixed(2)} × {(f.weight / 100).toFixed(2)}</span></div><h3>{f.label}</h3><p>{f.detail}</p>
    </article>)}</div>
    <div className="skill-calculation"><div><p className="skill-help">Blended estimate <span className="text-foreground">{explanation.blended.toFixed(2)}</span> · Foundation ceiling <span className="text-foreground">{explanation.ceiling.toFixed(2)}</span></p>
      <p className="skill-help">{explanation.foundationLimitApplied ? 'The foundation check limits this estimate.' : 'The blend is within the foundation ceiling.'} Rounded to one decimal for display.</p></div><strong className="inline-flex items-center gap-2"><ArrowUpRight size={20} aria-hidden="true" /> {snapshot.estimatedLevelDisplay.toFixed(1)} final level</strong></div>
    <details className="skill-method-details"><summary>What shapes the individual skill estimates?</summary><div className="skill-help">
      <p>Your success frequencies are interpreted against the difficulty of the situations you answered. More demanding scenarios provide different evidence from routine ones. Each skill uses execution, repeatability, decisions and pressure where answers are available.</p>
      <p>The final level cannot exceed the lowest essential skill estimate by more than 0.5. The assessment range is 1.5–4.5. Extra follow-up questions improve evidence but do not give that skill more weight in the overall average.</p>
      <p>Unsure answers are excluded from success scoring. The formula still needs validation against observed play. Calculation values here are rounded for readability.</p>
    </div></details>
  </section>;
}

function SectionHeading({ id, title, subtitle, icon }: { id: string; title: string; subtitle: string; icon: ReactNode }) {
  return <div className="skill-section-head"><div><h2 id={id}>{title}</h2><small>{subtitle}</small></div><span className="skill-section-icon" aria-hidden="true">{icon}</span></div>;
}
function Track({ value, label, tone }: { value: number; label: string; tone?: string }) {
  return <div className="skill-track" data-tone={tone} role="img" aria-label={label}><span style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}
function EvidenceRow({ title, value, max }: { title: string; value: number; max: number }) {
  return <div><div className="skill-confidence-label"><span>{title}</span><span className="tabular-nums">{value.toFixed(1)} / {max}</span></div><Track value={value / max * 100} label={`${title}: ${value.toFixed(1)} of ${max}`} tone="blue" /></div>;
}
function SkillBar({ label, level, insufficient, evidenceCount, version, tone = 'gold' }: { label: string; level: number; insufficient?: boolean; evidenceCount: number; version: number; tone?: string }) {
  const min = version >= 2 ? 1.5 : 1, max = version >= 2 ? 4.5 : 4.7;
  return <div className="skill-skill-row" data-tone={tone}>
    <div className="skill-skill-row-head"><span>{label}</span>{insufficient ? <small>Not enough information</small> : <strong>{level.toFixed(1)}</strong>}</div>
    <Track value={insufficient ? 0 : (level - min) / (max - min) * 100} label={`${label}: ${insufficient ? 'not enough information' : level.toFixed(1)}`} />
    <p className="skill-skill-evidence">{evidenceCount} supporting {evidenceCount === 1 ? 'answer' : 'answers'}</p>
  </div>;
}
function SubskillGroup({ title, subskills, snapshot }: { title: string; subskills: Subskill[]; snapshot: ScoringSnapshot }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rows = subskills.flatMap(key => snapshot.subskills.filter(s => s.subskill === key));
  const supported = rows.filter(s => !s.insufficientEvidence).length;
  return <div className="skill-group"><button type="button" className="skill-group-toggle" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-controls={id}>
    <strong>{title}</strong><span className="flex items-center gap-3"><small>{supported}/{rows.length} supported</small><ChevronDown size={15} style={{ transform: open ? 'rotate(180deg)' : undefined }} /></span>
  </button><div id={id} hidden={!open} className="skill-group-rows">{open && rows.map(s => <div key={s.subskill} className="skill-group-skill"><SkillBar label={SUBSKILL_LABELS[s.subskill]} level={s.displayLevel} insufficient={s.insufficientEvidence} evidenceCount={s.evidenceCount} version={snapshot.scoringModelVersion} tone="teal" /><Link className="skill-quiet-link text-xs inline-block mt-2" to={`${GUIDE_PATH}#skill-${s.subskill}`}>Understand {SUBSKILL_LABELS[s.subskill].toLowerCase()}</Link></div>)}</div></div>;
}
