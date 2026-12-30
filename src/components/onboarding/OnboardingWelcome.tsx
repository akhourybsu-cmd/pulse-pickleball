import { ArrowRight, Ticket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourtArtwork } from '@/components/layout/CourtArtwork';
import { resumeStep, steps, usePlayerSetup } from './usePlayerSetup';
import { SetupError } from './OnboardingLayout';

export function OnboardingWelcome() {
  const { profile, busy, error, finish } = usePlayerSetup();
  if (!profile) return null;
  const resume = resumeStep(profile.id);
  const name = profile.first_name?.trim() || profile.display_name?.trim();
  return (
    <section className="play-controls player-page !pb-0" aria-label="Welcome to PULSE">
      <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-[#112135] to-[#164463] p-5 text-white [--inset:0px] sm:p-7 lg:p-9 max-sm:[&_.player-court]:w-44 lg:[&_.player-court]:w-[52%]">
        <CourtArtwork />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-[#122439] via-[#122439]/[0.75] to-transparent md:via-[#122439]/30" />
        <div className="max-w-lg">
          <p className="text-xs font-bold uppercase tracking-[.12em] text-[#ffd36a]">
            Quick start · {resume ? resume.label : '3 steps'}
          </p>
          <h1 className="mt-3 break-words text-3xl font-extrabold tracking-tight md:text-4xl">
            {name ? 'Welcome, ' + name + '!' : 'Welcome to PULSE'}
          </h1>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-white/85 sm:text-base">
            Check your player profile, learn how ratings work and choose your first game.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link
              to={resume?.to ?? steps[0].to}
              className="play-action flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-5 sm:w-auto"
            >
              {resume ? 'Continue setup' : 'Review my profile'}
              <ArrowRight aria-hidden size={18} />
            </Link>
            <Link
              to="/players#invite"
              className="flex min-h-11 items-center gap-1.5 text-sm font-semibold hover:underline"
            >
              <Ticket size={17} aria-hidden />
              Use an invite
            </Link>
            <button
              type="button"
              className="min-h-11 text-sm font-medium text-white/85 hover:underline"
              disabled={busy}
              onClick={() => void finish('')}
            >
              {busy ? 'Saving…' : 'Skip setup'}
            </button>
          </div>
          <SetupError message={error} />
        </div>
      </div>
    </section>
  );
}
