import { ChevronRight, Gauge, Ticket, Swords, Users, CalendarDays } from 'lucide-react';
import { OnboardingLayout, SetupError } from '@/components/onboarding/OnboardingLayout';
import { home, usePlayerSetup } from '@/components/onboarding/usePlayerSetup';
import { isSkillAssessmentEnabled } from '@/lib/skill/featureFlag';

const actions = [
  { to: '/players#invite', icon: Ticket, label: 'Use an invite', detail: 'Join with a link or code' },
  {
    to: '/player/play',
    icon: CalendarDays,
    label: 'Find a game',
    detail: 'Explore play and upcoming events',
  },
  { to: '/player/friends', icon: Users, label: 'Find players', detail: 'Add friends and build your circle' },
  { to: '/player/matches/new', icon: Swords, label: 'Record a match', detail: 'Add the players and score' },
];
if (isSkillAssessmentEnabled())
  actions.push({
    to: '/skill-assessment',
    icon: Gauge,
    label: 'Assess my skills',
    detail: 'Get a doubles estimate and practice tips',
  });

export default function Complete() {
  const { profile, busy, error, finish } = usePlayerSetup();
  if (!profile) return null;
  return (
    <OnboardingLayout
      profile={profile}
      step={2}
      busy={busy}
      title="Ready to play?"
      detail="Pick your first move. You can always come back to quick start from Profile."
    >
      <h2 className="mb-2 text-lg font-bold">What would you like to do?</h2>
      <div className="divide-y divide-border">
        {actions.map(({ to, icon: Icon, label, detail }) => (
          <button
            key={to}
            type="button"
            disabled={busy}
            onClick={() => void finish(to)}
            className="group flex w-full items-center gap-3 py-4 text-left hover:bg-muted/50 disabled:opacity-60"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary/15">
              <Icon aria-hidden size={20} />
            </span>
            <span className="flex-1">
              <strong className="block">{label}</strong>
              <span className="block text-sm text-muted-foreground">{detail}</span>
            </span>
            <ChevronRight
              className="text-muted-foreground motion-safe:transition-transform motion-safe:group-hover:translate-x-1"
              size={18}
              aria-hidden
            />
          </button>
        ))}
      </div>
      <SetupError message={error} />
      <button
        type="button"
        className="play-action mt-5 min-h-12 w-full rounded-2xl px-4"
        disabled={busy}
        onClick={() => void finish(home)}
      >
        {busy ? 'Saving…' : 'Go to dashboard'}
      </button>
    </OnboardingLayout>
  );
}
