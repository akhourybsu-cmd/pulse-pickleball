import { useState } from 'react';
import { Check } from 'lucide-react';
import { placementStatus } from '@/lib/rating/placementStatus';
import { OnboardingLayout, SetupError, SetupSubmit } from '@/components/onboarding/OnboardingLayout';
import { steps, usePlayerSetup } from '@/components/onboarding/usePlayerSetup';

const levels = [
  [2.5, 'I’m learning to serve and return.'],
  [3, 'I can keep a short rally going.'],
  [3.5, 'I mix drives, drops and dinks.'],
  [4, 'I reset fast shots and build a point.'],
  [4.5, 'I control pace and placement under pressure.'],
] as const;

export default function RatingReveal() {
  const { profile, busy, error, save } = usePlayerSetup();
  const [selected, setSelected] = useState<number | null>(null);
  if (!profile) return null;
  const placement = placementStatus(profile.total_matches);
  const rating = profile.current_rating?.toFixed(2);
  const canChoose =
    !!rating &&
    profile.tutorial_completed === false &&
    profile.initial_self_rating === null &&
    profile.total_matches === 0;
  const seed = canChoose ? selected : null;
  return (
    <OnboardingLayout
      profile={profile}
      step={1}
      busy={busy}
      dirty={seed != null}
      title="Your PULSE rating"
      detail="Your PULSE rating changes with confirmed matches that count toward it. Your doubles skill assessment is a separate estimate."
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(
            steps[2].to,
            seed === null ? {} : { initial_self_rating: seed, current_rating: seed, week_start_rating: seed }
          );
        }}
      >
        <div className="flex items-center gap-4">
          <strong className="text-[2.65rem] leading-none tracking-tighter tabular-nums">
            {rating ?? '—'}
          </strong>
          <div>
            <h2 className="font-bold">
              {placement.isPreliminary
                ? 'Preliminary rating'
                : placement.state === 'provisional'
                ? 'Provisional rating'
                : 'Match rating'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {placement.isPreliminary
                ? placement.played + ' of ' + placement.total + ' placement matches'
                : placement.played + ' eligible matches'}
            </p>
          </div>
        </div>
        {placement.isPreliminary && (
          <div className="mt-4 flex gap-1.5" aria-hidden>
            {Array.from({ length: placement.total }, (_, i) => (
              <span
                key={i}
                className={'h-1.5 flex-1 rounded-full ' + (i < placement.played ? 'bg-primary' : 'bg-muted')}
              />
            ))}
          </div>
        )}
        {canChoose ? (
          <fieldset className="mt-6" disabled={busy}>
            <legend className="text-lg font-bold">Where’s your game today?</legend>
            <p className="mb-3 mt-1 text-sm text-muted-foreground">
              Optional. Choose a starting estimate once, or keep {rating} if you’re unsure.
            </p>
            {levels.map(([value, description]) => (
              <button
                key={value}
                type="button"
                aria-pressed={selected === value}
                onClick={() => setSelected(selected === value ? null : value)}
                className="flex min-h-12 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-muted aria-pressed:bg-primary/15 aria-pressed:ring-1 aria-pressed:ring-primary"
              >
                <strong className="text-base tabular-nums">{value.toFixed(1)}</strong>
                <span className="flex-1">{description}</span>
                {selected === value && <Check aria-hidden size={18} />}
              </button>
            ))}
          </fieldset>
        ) : (
          <p className="mt-6 text-sm leading-relaxed text-muted-foreground">
            You can follow your progress in Profile. Reopening quick start leaves your rating and match
            history intact.
          </p>
        )}
        <SetupError message={error} />
        <SetupSubmit
          busy={busy}
          label={
            seed != null
              ? 'Use ' + seed.toFixed(2) + ' and continue'
              : canChoose
              ? 'Keep ' + rating + ' and continue'
              : 'Continue'
          }
        />
      </form>
    </OnboardingLayout>
  );
}
