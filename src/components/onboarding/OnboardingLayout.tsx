import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { CourtArtwork } from '@/components/layout/CourtArtwork';
import { useBackAction } from '@/hooks/useBackAction';
import type { AuthProfile } from '@/hooks/useAuthState';
import { rememberStep, steps, useSetupNavigation } from './usePlayerSetup';

interface LayoutProps {
  profile: AuthProfile;
  step: 0 | 1 | 2;
  title: string;
  detail: string;
  busy: boolean;
  dirty?: boolean;
  children: ReactNode;
}

export function OnboardingLayout({ profile, step, title, detail, dirty, busy, children }: LayoutProps) {
  const { go, exit } = useSetupNavigation();
  const [discardTo, setDiscardTo] = useState('');
  useEffect(() => {
    if (!dirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!profile.tutorial_completed) rememberStep(profile.id, steps[step]);
  }, [profile.id, profile.tutorial_completed, step]);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [step]);

  function leave(to: string) {
    if (busy) return;
    if (dirty) setDiscardTo(to);
    else go(to);
  }
  const back = () => leave(steps[step - 1]?.to ?? exit);
  useBackAction(back);

  return (
    <main className="play-controls min-h-[100dvh] bg-background text-foreground md:grid md:place-items-center md:px-8 md:py-12">
      <div className="mx-auto grid w-full max-w-[34rem] overflow-hidden bg-card md:max-w-5xl md:grid-cols-[2fr_3fr] md:rounded-[2rem] md:border md:shadow-xl">
        <header className="relative isolate overflow-hidden bg-gradient-to-br from-[#112135] to-[#164463] px-5 pb-6 pt-[max(0.6rem,env(safe-area-inset-top))] text-white md:px-8 md:py-8 lg:px-10">
          <div className="mb-3 flex items-center justify-between gap-3 md:mb-16">
            {step > 0 ? (
              <button
                type="button"
                className="flex min-h-11 items-center gap-1 font-semibold"
                disabled={busy}
                onClick={back}
              >
                <ArrowLeft size={18} />
                Back
              </button>
            ) : (
              <Logo compact className="h-9 w-auto" />
            )}
            {step > 0 && <Logo compact className="h-7 w-auto md:hidden lg:block" />}
            <button
              type="button"
              className="flex min-h-11 items-center gap-1 text-sm font-semibold text-white/90 hover:text-white"
              disabled={busy}
              onClick={() => leave(exit)}
            >
              Exit setup
              <X size={17} />
            </button>
          </div>
          <ol aria-label="Quick start progress" className="grid grid-cols-3 gap-2 text-xs font-semibold">
            {steps.map(({ label }, i) => (
              <li
                key={label}
                aria-current={i === step ? 'step' : undefined}
                className={i <= step ? 'text-[#ffd36a]' : 'text-white/75'}
              >
                <span
                  className={'mb-2 block h-1 rounded-full ' + (i <= step ? 'bg-[#ffd36a]' : 'bg-white/25')}
                />
                {i < step ? <Check aria-hidden className="mr-1 inline" size={13} /> : i + 1 + ' '}
                {label}
              </li>
            ))}
          </ol>
          <h1
            tabIndex={-1}
            ref={heading}
            className="mb-2 mt-5 text-[1.75rem] font-extrabold leading-[1.08] tracking-tight outline-none md:mt-10 md:text-4xl lg:text-[2.75rem]"
          >
            {title}
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-white/85 md:pb-28 md:text-base">{detail}</p>
          <div className="absolute inset-x-0 bottom-0 -z-10 hidden h-32 [--inset:0px] [&_.player-court]:w-full md:block">
            <CourtArtwork />
          </div>
        </header>
        <div className="min-w-0 self-center px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-300 sm:p-8 lg:p-12">
          {children}
          {step === 0 && (
            <button
              type="button"
              className="mt-1 min-h-11 w-full text-sm font-medium text-muted-foreground hover:text-foreground"
              disabled={busy}
              onClick={() => leave(steps[1].to)}
            >
              Continue without changes
            </button>
          )}
        </div>
      </div>
      <AlertDialog
        open={!!discardTo}
        onOpenChange={(open) => {
          if (!open) setDiscardTo('');
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard your changes?</AlertDialogTitle>
            <AlertDialogDescription>
              Only the changes on this step will be lost. Anything you already saved will stay in your
              profile.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction onClick={() => go(discardTo)}>Discard changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

export function SetupError({ message }: { message: string }) {
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) alert.current?.focus();
  }, [message]);
  return message ? (
    <p
      ref={alert}
      tabIndex={-1}
      role="alert"
      className="my-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-900 dark:bg-red-950 dark:text-red-100"
    >
      {message}
    </p>
  ) : null;
}

export function SetupSubmit({ busy, label }: { busy: boolean; label: string }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="play-action mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl px-3 py-2 disabled:opacity-60"
    >
      {busy ? 'Saving…' : label}
      <ArrowRight size={18} aria-hidden />
    </button>
  );
}
