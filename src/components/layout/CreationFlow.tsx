import { useId, useLayoutEffect, useRef, type ReactNode } from "react";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { ArrowLeft, ArrowRight, Check, Loader2, Pencil, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DetailArtwork } from "./PlayerPageHeader";
import { cn } from "@/lib/utils";
import "@/styles/creation.css";

interface HeaderProps {
  title: string;
  step: number;
  steps: readonly string[];
  action?: ReactNode;
  dialog?: boolean;
}

/** The same step position is shown on the full-page builder and in creation dialogs. */
export function CreationHeader({ title, step, steps, action, dialog }: HeaderProps) {
  const Heading = dialog ? DialogTitle : "h1";
  const Caption = dialog ? DialogDescription : "p";
  const label = steps[step];
  return (
    <header className="setup-header player-detail-hero">
      <DetailArtwork />
      <div className="setup-heading">
        <div className="min-w-0">
          <Caption className="detail-kicker" aria-live="polite" aria-atomic="true">
            {steps.length > 1 && <>Step {step + 1} of {steps.length} <span aria-hidden>· </span></>}{label}
          </Caption>
          <Heading className="detail-title font-display" tabIndex={-1}>{title}</Heading>
        </div>
        {action}
      </div>
      {steps.length > 1 && (
        <div className="setup-progress" aria-hidden>
          {steps.map((name, index) => (
            <span key={name} data-filled={index <= step} />
          ))}
        </div>
      )}
    </header>
  );
}

interface DialogProps extends HeaderProps {
  open: boolean;
  onClose: () => void;
  onBack?: () => void;
  onContinue: () => void;
  primaryLabel?: string;
  busyLabel?: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function CreationDialog({
  open, onClose, onBack, onContinue, primaryLabel, busyLabel, hint, error, children,
  title, step, steps,
}: DialogProps) {
  const content = useRef<HTMLDivElement>(null);
  const previous = useRef(step);
  const hintId = useId();
  const busy = !!busyLabel;
  const focusHeader = () => content.current?.querySelector<HTMLElement>(".detail-title")?.focus({ preventScroll: true });

  useLayoutEffect(() => {
    if (!open) return;
    previous.current = step;
    focusHeader();
  }, [step, open, title]);

  return (
    <Dialog open={open} onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent
        ref={content}
        aria-busy={busy}
        onEscapeKeyDown={event => {
          if (busy || onBack) event.preventDefault();
          if (!busy) onBack?.();
        }}
        className="setup-dialog flex flex-col gap-0 overflow-hidden p-0"
        onOpenAutoFocus={event => { event.preventDefault(); focusHeader(); }}
      >
        <CreationHeader title={title} step={step} steps={steps} dialog />
        <div className="setup-scroll" key={steps[step]}>
          <fieldset
            disabled={busy}
            className="pulse-step min-w-0 space-y-4"
            data-direction={step < previous.current ? -1 : 1}
          >
            {children}
          </fieldset>
        </div>
        <footer className="setup-footer play-controls">
          {error && <p role="alert" className="setup-error">{error}</p>}
          {hint && <p role="status" id={hintId} className="setup-hint">{hint}</p>}
          <div className="flex gap-2">
            {onBack && (
              <Button type="button" variant="outline" onClick={onBack} disabled={busy}>
                <ArrowLeft aria-hidden />Back
              </Button>
            )}
            <Button
              type="button"
              className="play-action flex-1"
              onClick={onContinue}
              disabled={!!hint || busy}
              aria-describedby={hint ? hintId : undefined}
            >
              {busy ? <><Loader2 aria-hidden className="motion-safe:animate-spin" />{busyLabel}</> : (
                <>{primaryLabel ?? "Continue"}{step === steps.length - 1 && steps.length > 1
                  ? <Check aria-hidden /> : <ArrowRight aria-hidden />}</>
              )}
            </Button>
          </div>
        </footer>
      </DialogContent>
    </Dialog>
  );
}

interface Choice<T extends string> {
  value: T;
  label: string;
  icon: LucideIcon;
  description: string;
  tagline?: string;
}

export function CreationChoices<T extends string>({ legend, options, value, onChange, compact }: {
  legend: string;
  options: readonly Choice<T>[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
}) {
  const id = useId();
  return (
    <div>
      <h3 id={id} className="setup-question">{legend}</h3>
      <RadioGroup.Root aria-labelledby={id} className={cn("grid gap-2", compact && "setup-tiles")} value={value} onValueChange={next => onChange(next as T)}>
        {options.map(({ value: key, icon: Icon, label, description, tagline }) => (
          <RadioGroup.Item
            key={key} value={key}
            className="setup-choice"
            aria-describedby={`${id}-${key}`} aria-label={label}
          >
            <span className="setup-choice-icon"><Icon aria-hidden /></span>
            <span className="min-w-0">
              <span className="block text-sm font-bold">{label}</span>
              {tagline && <span className="setup-tagline">{tagline}</span>}
              <span id={`${id}-${key}`} className={compact ? "sr-only" : "setup-description"}>{description}</span>
            </span>
            <span className="setup-check">
              <RadioGroup.Indicator><Check aria-hidden size={13} strokeWidth={3} /></RadioGroup.Indicator>
            </span>
          </RadioGroup.Item>
        ))}
      </RadioGroup.Root>
      {compact && (
        <p aria-live="polite" className="setup-description">
          <span key={value} className="pulse-panel-in block">{options.find(option => option.value === value)?.description}</span>
        </p>
      )}
    </div>
  );
}

export function CreationRecap({ icon: Icon, label, value, onEdit }: {
  icon: LucideIcon; label: string; value: string; onEdit: () => void;
}) {
  return (
    <button type="button" className="setup-recap pulse-press" onClick={onEdit}>
      <Icon className="h-5 w-5 shrink-0" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span className="block text-sm font-semibold [overflow-wrap:anywhere]">{value}</span>
      </span>
      <span className="flex items-center gap-1 text-xs font-semibold"><Pencil size={13} aria-hidden />Edit</span>
    </button>
  );
}
