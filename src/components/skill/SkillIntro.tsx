import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from "framer-motion";
import { Gauge, Clock, ShieldCheck, PlayCircle, ListChecks } from "lucide-react";
import { Button } from "@/components/ui/button";
import { staggerContainer, staggerItem } from "@/lib/motion";
import { SkillCourt } from './SkillCourt';
import './assessment-brand.css';
import { GUIDE_PATH } from '@/lib/skill/knowledge';

/**
 * Assessment introduction. Sets expectations before the player starts:
 * what it estimates, that it is SEPARATE from the match-based rating, how
 * to answer honestly, length, save-and-resume, and privacy. Premium, mobile
 * first, with a reduced-motion-safe staggered entrance.
 */
export function SkillIntro({
  onStart,
  starting,
  hasDraft,
  minItems,
  maxItems,
  guest = false,
}: {
  onStart: () => void;
  starting?: boolean;
  hasDraft?: boolean;
  minItems: number;
  maxItems: number;
  guest?: boolean;
}) {
  const reduced = useReducedMotion();
  const container = reduced ? {} : { variants: staggerContainer, initial: "hidden" as const, animate: "show" as const };
  const item = reduced ? {} : { variants: staggerItem };

  return (
    <motion.div className="skill-studio space-y-5" {...container}>
      <motion.header {...item} className="skill-intro-hero">
        <div>
          <div className="skill-overline">Skill assessment</div>
          <h1>Know your game.</h1>
        </div>
        <SkillCourt />
        <p>Picture your last few doubles games. See where you’re consistent and which shots to practice next.</p>
      </motion.header>

      <motion.div {...item} className="skill-intro-start">
        <Button onClick={onStart} disabled={starting} className="skill-primary-button min-h-12 h-auto w-full gap-2 whitespace-normal rounded-full py-3 text-[15px]">
          <PlayCircle aria-hidden className="h-5 w-5" />
          {starting ? "Starting…" : hasDraft ? "Resume assessment" : "Start assessment"}
        </Button>
        <p className="mt-2 text-center text-xs leading-relaxed text-muted-foreground">
          {minItems}–{maxItems} questions · {guest ? 'Full results before signup' : 'Answers save as you go'}
        </p>
      </motion.div>

      <motion.section {...item} aria-label="About the assessment" className="skill-intro-grid">
        <Point icon={<ListChecks className="h-4 w-4" />}>
          Use your <strong>last 10 games</strong> against similar players. Estimate how often you succeed out of 10 chances. A rough count is fine.
        </Point>
        <Point icon={<Clock className="h-4 w-4" />}>
          <strong>Watch the shot</strong> and check what counts as a success. Tap a number or use the slider. You can review your answers before finishing.
        </Point>
        <Point icon={<ShieldCheck className="h-4 w-4" />}>
          <strong>Haven’t tried it in games?</strong> Choose “Not enough game experience”. This leaves the shot unscored.
        </Point>
        <Point icon={<Gauge className="h-4 w-4" />}>
          Your <strong>self-assessed level</strong> is an estimate. It’s separate from your match-based PULSE rating and DUPR.
        </Point>
      </motion.section>
      <p className="text-center text-xs leading-relaxed text-muted-foreground">{guest ? 'Keep your full analysis with a free account. Guest answers stay in this browser for up to 7 days.' : 'Manage who can see your skill profile in profile settings.'} Verify your estimated level through games or a coach.</p>
      <p className="text-center text-sm"><Link className="skill-quiet-link inline-flex min-h-11 items-center" to={GUIDE_PATH}>Pickleball terms & fundamentals</Link></p>
    </motion.div>
  );
}

function Point({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="skill-intro-point flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        {icon}
      </span>
      <p className="text-sm leading-relaxed text-muted-foreground">{children}</p>
    </div>
  );
}
