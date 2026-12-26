/**
 * Shared primitives used across the League Management tabs.
 * Extract so every tab looks and behaves the same.
 */
import { Children, ReactNode, useId, useRef, isValidElement, cloneElement } from "react";
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CalendarDays, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DUR, INDICATOR_SPRING, PRESSABLE, PRESSABLE_CARD } from "@/lib/leagues/motion";
import {
  DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { League } from "@/lib/leagues/types";
import type { ManageTab } from "./leagueManageTabs";
import { nextChoiceIndex } from '@/lib/leagues/choiceNavigation';

/* ------------------------------------------------------------------ */
/*  LEAGUE-ADMIN VISUAL PRIMITIVES                                     */
/*  Scoped to the `.league-admin` container in AdminLeagueDetail.      */
/*  Use these on tab bodies so every panel shares the same shell.      */
/* ------------------------------------------------------------------ */

/**
 * Section header row that sits above every tab's workspace panel.
 * PULSE heading, readable hint and wrapping action cluster.
 */
export function SectionHeader({
  eyebrow, title, hint, actions, caption,
}: {
  eyebrow?: string;
  title: string;
  hint?: string;
  caption?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          {eyebrow && (
            <div className="text-xs font-semibold text-[color:var(--lg-accent-gold)] mb-1">
              {eyebrow}
            </div>
          )}
          <h2 className="font-display break-words text-xl sm:text-2xl leading-tight text-[color:var(--lg-text)]">
            {title}
          </h2>
          {hint && (
            <p className="text-sm text-[color:var(--lg-text-dim)] mt-2 leading-relaxed max-w-2xl">
              {hint}
            </p>
          )}
        </div>
        {actions && (
          <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {caption && (
        <div className="mt-2 text-[11px] text-[color:var(--lg-text-dim)] font-medium">
          {caption}
        </div>
      )}
      <div className="mt-3 h-px bg-gradient-to-r from-[color:var(--lg-gold)]/40 via-[color:var(--lg-border)] to-transparent" />
    </div>
  );
}

/**
 * "Scoreboard" numeric tile used in the hero KPI strip.
 * Tabular PULSE numerals with a clear label above.
 */
export function ScoreboardTile({
  icon, label, value, accent,
}: {
  icon?: ReactNode;
  label: string;
  value: ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={cn(
      "flex flex-col items-start px-4 py-3 relative",
      accent && "before:absolute before:left-0 before:right-0 before:bottom-0 before:h-0.5 before:bg-[color:var(--lg-gold)]"
    )}>
      <div className="flex items-center gap-1.5 text-[color:var(--lg-gold)]/80">
        {icon}
        <span className="text-xs font-semibold text-[color:var(--lg-text-dim)]">{label}</span>
      </div>
      <div className="lg-num text-2xl sm:text-3xl mt-2 leading-tight text-[color:var(--lg-text)]">
        {value}
      </div>
    </div>
  );
}

/**
 * Table shell — wraps a native <table> with the league admin's
 * emerald surface, sticky header, and zebra rows.
 */
export function TableShell({
  head, children, empty,
}: {
  head: ReactNode;
  empty?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="lg-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-[color:var(--lg-surface-2)] text-xs font-semibold text-[color:var(--lg-text-dim)]">
            <tr>{head}</tr>
          </thead>
          <tbody className="[&>tr]:border-t [&>tr]:border-[color:var(--lg-border)]/60 [&>tr:hover]:bg-[color:var(--lg-surface-2)]/60">
            {children}
          </tbody>
        </table>
      </div>
      {empty}
    </div>
  );
}

export function Th({ children, className, right }: { children: ReactNode; className?: string; right?: boolean }) {
  return (
    <th className={cn("px-3 py-2.5 text-left font-bold", right && "text-right", className)}>
      {children}
    </th>
  );
}
export function Td({ children, className, right, mono }: { children: ReactNode; className?: string; right?: boolean; mono?: boolean }) {
  return (
    <td className={cn(
      "px-3 py-2.5 align-middle text-[color:var(--lg-text)]",
      right && "text-right",
      mono && "lg-num text-base",
      className,
    )}>
      {children}
    </td>
  );
}

/**
 * Uniform status/role chip. Tone drives fill + hairline.
 */
export type ChipTone = "emerald" | "gold" | "slate" | "danger" | "muted";
const CHIP_TONES: Record<ChipTone, string> = {
  emerald: "bg-[color:var(--lg-emerald)]/20 text-[color:var(--lg-emerald)] ring-1 ring-[color:var(--lg-emerald)]/40",
  gold:    "bg-[color:var(--lg-gold)]/15 text-[color:var(--lg-accent-gold)] ring-1 ring-[color:var(--lg-gold)]/40",
  slate:   "bg-[color:var(--lg-surface-2)] text-[color:var(--lg-text-dim)] ring-1 ring-[color:var(--lg-border)]",
  danger:  "bg-[color:var(--lg-danger)]/15 text-[color:var(--lg-danger)] ring-1 ring-[color:var(--lg-danger)]/40",
  muted:   "bg-[color:var(--lg-surface-2)]/60 text-[color:var(--lg-text-dim)]/80 ring-1 ring-[color:var(--lg-border)]/60",
};
export function StatusChip({
  tone = "slate", children, icon,
}: {
  tone?: ChipTone;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold",
      CHIP_TONES[tone],
    )}>
      {icon}
      {children}
    </span>
  );
}

/**
 * Primary + secondary CTA in the league admin token scope.
 * Not a full shadcn variant — deliberately minimal so it can live
 * inside the scoped surface without fighting the app-wide primary.
 */
export function LgButton({
  variant = "primary", size = "md", className, children,
  loading, success, disabled, ...rest
}: {
  variant?: "primary" | "outline" | "ghost";
  size?: "sm" | "md";
  /** Shows a centered spinner + blocks interaction; width stays stable. */
  loading?: boolean;
  /** Brief checkmark confirmation. */
  success?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const reduced = useReducedMotion();
  const base = cn(
    "relative inline-flex items-center justify-center gap-2 rounded-xl font-semibold",
    "transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--lg-gold)]/60 focus-visible:ring-offset-1 focus-visible:ring-offset-[color:var(--lg-surface)]",
    "disabled:opacity-40 disabled:cursor-not-allowed",
    PRESSABLE,
  );
  const sizes = { sm: "min-h-11 px-3 py-2 text-sm", md: "min-h-11 px-4 py-2 text-sm" };
  const variants = {
    primary: "bg-[color:var(--lg-gold)] text-primary-foreground hover:brightness-105 shadow-[0_2px_10px_-2px_hsl(var(--primary)/0.4)]",
    outline: "bg-transparent text-[color:var(--lg-accent-gold)] ring-1 ring-[color:var(--lg-gold)]/50 hover:bg-[color:var(--lg-gold)]/10",
    ghost:   "bg-transparent text-[color:var(--lg-text-dim)] hover:text-[color:var(--lg-text)] hover:bg-muted",
  };
  const showSuccess = success && !loading;
  return (
    <button
      type="button"
      className={cn(base, sizes[size], variants[variant], className)}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      {...rest}
    >
      <span className={cn(
        "inline-flex items-center gap-1.5 motion-safe:transition-opacity",
        (loading || showSuccess) && "opacity-0",
      )}>
        {children}
      </span>
      <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
        {loading && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden />}
        <AnimatePresence>
          {showSuccess && (
            <motion.span
              key="ok"
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
              animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: DUR.hover, ease: "easeOut" }}
              className="inline-flex"
            >
              <Check className="w-3.5 h-3.5" aria-hidden />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </button>
  );
}


/**
 * Sporty season picker used at the top of every management tab. Reads
 * like a "SEASON ·  Fall 2026" control with a calendar chip instead of a
 * bare dropdown, so the tab tops feel like a league app, not a form.
 */
export function SeasonSelect({
  seasons, value, onChange, className,
}: {
  seasons: Array<{ id: string; name: string }>;
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label="Season" title={seasons.find(s => s.id === value)?.name} className={cn("lg-field h-auto min-h-12 min-w-0 rounded-xl bg-card py-1.5", className)}>
        <span className="!flex items-center gap-2 min-w-0 flex-1 text-left">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-[color:var(--lg-accent-gold)] shrink-0">
            <CalendarDays className="w-3.5 h-3.5" />
          </span>
          <span className="hidden sm:inline text-xs font-medium text-muted-foreground shrink-0">
            Season
          </span>
          <span className="hidden sm:inline text-border shrink-0">·</span>
          <span className="line-clamp-3 min-w-0 whitespace-normal text-sm font-semibold leading-tight [overflow-wrap:anywhere]"><SelectValue /></span>
        </span>
      </SelectTrigger>
      <SelectContent className="league-menu max-w-[calc(100vw-2rem)] rounded-xl">
        {seasons.map((s) => (
          <SelectItem key={s.id} value={s.id} className="min-h-11 pr-4 [overflow-wrap:anywhere]">{s.name}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/**
 * Props every league tab receives from AdminLeagueDetail. The tab MUST:
 *   • include `dataVersion` in the dependency array of any reload effect
 *     so it re-fetches when sibling tabs mutate.
 *   • call `onMutated()` after any successful mutation so sibling tabs
 *     + hero counts refresh.
 */
export interface LeagueTabProps {
  league: League;
  dataVersion: number;
  onMutated: () => void;
  /** Jump to another manage tab — used for in-context cross-links. */
  onNavigate?: (tab: ManageTab, sessionId?: string, review?: "needs_review") => void;
}

export function EmptyState({
  icon, title, desc, action,
}: {
  icon?: ReactNode;
  title: string;
  desc?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="rounded-2xl border border-dashed border-border/80 bg-muted/20 px-5 py-8 text-center sm:p-10">
      {icon && (
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/15 to-primary/5 text-primary ring-1 ring-primary/15">
          {icon}
        </div>
      )}
      <p className="text-sm font-semibold">{title}</p>
      {desc && <p className="text-sm text-muted-foreground mt-2 max-w-sm mx-auto break-words leading-relaxed">{desc}</p>}
      {action && (
        <Button
          size="sm"
          onClick={action.onClick}
          className="mt-5 min-h-11 h-auto max-w-full whitespace-normal rounded-xl"
        >
          {action.label}
        </Button>
      )}
    </div>
  );
}

/** Cheap skeleton for tab loading — no shadcn Skeleton dep needed. */
export function TabSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div role="status" className="space-y-3">
      <span className="sr-only">Loading league section…</span>
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} aria-hidden className="h-20 rounded-xl bg-muted/50 motion-safe:animate-pulse" />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Form-shell primitives — shared visual language across every league
 *  editor dialog. Give every menu the same "official" feel: colored
 *  icon chip in the header, subtle top accent stripe, sensible field
 *  grouping, tall (h-11) inputs, sticky-feeling footer.
 *  Tone controls the accent color so each entity type has its own
 *  visual signature (season = primary, division = blue, team = amber,
 *  session = violet, league = gold).
 */
/* ------------------------------------------------------------------ */

export type FormTone = "primary" | "blue" | "amber" | "violet" | "gold" | "emerald";

/**
 * Per-entity accent. `chip`/`kicker` render on the DARK banner header,
 * so they use lighter tints; `glow` is the blurred bloom behind the
 * icon. Season = primary, division = blue, team = amber, session =
 * violet, league = gold, subs = emerald.
 */
const TONE_STYLES: Record<FormTone, { bar: string; chip: string; kicker: string; glow: string }> = {
  primary: { bar: "bg-primary",     chip: "bg-primary/15 text-primary",       kicker: "text-primary",       glow: "bg-primary/25" },
  blue:    { bar: "bg-blue-500",    chip: "bg-blue-500/15 text-blue-300",     kicker: "text-blue-300",      glow: "bg-blue-500/25" },
  amber:   { bar: "bg-amber-500",   chip: "bg-amber-500/15 text-amber-300",   kicker: "text-amber-300",     glow: "bg-amber-500/25" },
  violet:  { bar: "bg-violet-500",  chip: "bg-violet-500/15 text-violet-300", kicker: "text-violet-300",    glow: "bg-violet-500/25" },
  gold:    { bar: "bg-[color:var(--lg-gold)]",   chip: "bg-[color:var(--lg-hero-gold)]/15 text-[color:var(--lg-hero-gold)]",    kicker: "text-[color:var(--lg-hero-gold)]",     glow: "bg-[color:var(--lg-hero-gold)]/25" },
  emerald: { bar: "bg-emerald-500", chip: "bg-emerald-500/15 text-emerald-300", kicker: "text-emerald-300", glow: "bg-emerald-500/25" },
};

/**
 * Full dialog shell for a league editor form. Renders inside an outer
 * <Dialog> so the caller controls open state and outer trigger.
 *
 * Composition:
 *   ┌──────────────────────┐
 *   │ ▬▬▬ (2-color accent) │  ← top stripe, entity-tinted
 *   │ ● Icon  Title        │  ← colored icon chip + big title
 *   │        Subtitle      │
 *   ├──────────────────────┤
 *   │  children (fields)   │
 *   ├──────────────────────┤
 *   │  [ primary CTA ]     │  ← h-12, shadowed
 *   └──────────────────────┘
 */
export function FormShell({
  icon, kicker, title, subtitle, tone = "primary", size = "md",
  primaryLabel, primaryDisabled, primaryLoading, onPrimary, error,
  secondary,
  children,
}: {
  icon: ReactNode;
  /** Small uppercase eyebrow above the title, e.g. "SEASON" or "MATCHUP". */
  kicker?: string;
  title: string;
  subtitle?: string;
  tone?: FormTone;
  size?: "md" | "lg";
  primaryLabel: string;
  primaryDisabled?: boolean;
  error?: string;
  primaryLoading?: boolean;
  onPrimary: () => void | Promise<void>;
  /** Optional secondary action (e.g. Cancel/Delete) rendered left of the primary. */
  secondary?: ReactNode;
  children: ReactNode;
}) {
  const t = TONE_STYLES[tone];
  const titleRef = useRef<HTMLHeadingElement>(null);
  return (
    <DialogContent
      onOpenAutoFocus={event => { event.preventDefault(); titleRef.current?.focus({ preventScroll: true }); }}
      onEscapeKeyDown={event => { if (primaryLoading) event.preventDefault(); }}
      onInteractOutside={event => { if (primaryLoading) event.preventDefault(); }}
      className={cn(
        "league-menu p-0 overflow-hidden gap-0 flex flex-col max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] rounded-2xl",
        size === "lg" ? "sm:max-w-lg" : "sm:max-w-md",
      )}
    >
      {/* Quiet ink header with one gold accent; fields carry the hierarchy. */}
      <div className="relative shrink-0 overflow-hidden lg-hero-gradient">
        <div className={cn("absolute top-0 bottom-0 left-0 w-1.5", t.bar)} aria-hidden />
        <DialogHeader className="relative space-y-0 px-4 py-3.5 pr-14 text-left sm:px-5 sm:pb-4 sm:pr-14 sm:pt-5 [@media(max-height:450px)]:py-3">
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "hidden min-[400px]:flex h-11 w-11 rounded-xl items-center justify-center shrink-0 ring-1 ring-white/10",
                t.chip,
              )}
              aria-hidden
            >
              {icon}
            </div>
            <div className="min-w-0 flex-1 pt-0.5">
              {kicker && (
                <div className="text-xs font-semibold mb-1 text-[color:var(--lg-hero-gold)]">
                  {kicker}
                </div>
              )}
              <DialogTitle ref={titleRef} tabIndex={-1} className="break-words outline-none text-xl font-semibold leading-snug text-[color:var(--lg-hero-text)]">
                {title}
              </DialogTitle>
              {subtitle && (
                <DialogDescription className="mt-2 line-clamp-2 text-sm leading-relaxed text-[color:var(--lg-hero-text-dim)] [overflow-wrap:anywhere]">
                  {subtitle}
                </DialogDescription>
              )}
              {!subtitle && <DialogDescription className="sr-only">Review the fields, then choose {primaryLabel}.</DialogDescription>}
            </div>
          </div>
        </DialogHeader>
      </div>

      <div className="lg-scroll-area min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:space-y-5 sm:p-5">
        {children}
      </div>

      {error && <p role="alert" className="max-h-[18dvh] shrink-0 overflow-y-auto bg-destructive/10 px-4 py-2 text-sm font-medium text-destructive [overflow-wrap:anywhere]">{error}</p>}
      <DialogFooter className="shrink-0 gap-2 border-t border-border/60 bg-muted/20 p-3 sm:p-4 sm:pt-3 [@media(max-height:450px)]:flex-row [@media(max-height:450px)]:py-2">
        {secondary}
        <Button
          type="button"
          onClick={() => void onPrimary()}
          aria-busy={primaryLoading || undefined}
          disabled={primaryDisabled || primaryLoading}
          className={cn(
            "relative h-auto min-h-12 min-w-0 shrink-0 whitespace-normal rounded-xl font-semibold text-sm shadow-sm",
            "motion-safe:active:scale-[0.98] transition-colors",
            secondary ? "flex-1" : "w-full",
          )}
        >
          <span className={cn(primaryLoading && 'opacity-0')}>{primaryLabel}</span>
          {primaryLoading && <span aria-hidden className="absolute inset-0 flex items-center justify-center gap-2"><Loader2 className="h-4 w-4 motion-safe:animate-spin" />Saving…</span>}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

/**
 * Section within a FormShell — group related fields under a small
 * sentence-case heading with a divider hairline. Makes long forms
 * scannable instead of a flat wall of inputs.
 */
export function FormSection({
  label, hint, children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <div className="border-b border-border/70 pb-2.5">
        <h3 className="text-sm font-semibold text-foreground">
          {label}
        </h3>
        {hint && (
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground font-normal">
            {hint}
          </p>
        )}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/**
 * Single labeled field row. Handles the label + help-text stacking so
 * editors don't repeat the same 4-line pattern for every input.
 * Pass `required` to add a subtle gold star to the label.
 */
export function FormRow({
  label, htmlFor, hint, required, children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  const generatedId = useId();
  const fieldId = htmlFor ?? (isValidElement<{ id?: string }>(children) ? children.props.id : undefined) ?? generatedId;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const describedBy = (existing?: string) => [existing, hintId].filter(Boolean).join(' ') || undefined;
  let labeledChild = isValidElement<{ id?: string; 'aria-describedby'?: string }>(children)
    && (children.type === Input || children.type === Textarea)
    ? cloneElement(children, { id: children.props.id ?? fieldId, 'aria-describedby': describedBy(children.props['aria-describedby']) }) : children;
  if (isValidElement<{ children?: ReactNode }>(children) && children.type === Select) {
    labeledChild = cloneElement(children, { children: Children.map(children.props.children, child =>
      isValidElement<{ id?: string; 'aria-labelledby'?: string; 'aria-describedby'?: string }>(child) && child.type === SelectTrigger
        ? cloneElement(child, { id: fieldId, 'aria-labelledby': `${fieldId}-label`, 'aria-describedby': describedBy(child.props['aria-describedby']) }) : child,
    ) });
  }
  if (isValidElement<{ ariaLabel?: string }>(children) && children.type === SegmentedControl) {
    labeledChild = cloneElement(children, { ariaLabel: children.props.ariaLabel ?? label });
  }
  return (
    <div className="min-w-0 space-y-1.5">
      <Label
        id={`${fieldId}-label`}
        htmlFor={fieldId}
        className="text-sm font-medium text-foreground"
      >
        {label}
        {required && (
          <span className="text-[color:var(--lg-accent-gold)] ml-0.5" aria-label="required">*</span>
        )}
      </Label>
      {labeledChild}
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground leading-relaxed">
          {hint}
        </p>
      )}
    </div>
  );
}

/**
 * Standard input height class used by every FormRow input/select for
 * a consistent touch-target on mobile. Import + apply to `<Input>`,
 * `<SelectTrigger>`, `<Textarea>`.
 */
export const FIELD_H = "lg-field h-11 min-w-0 max-w-full rounded-xl text-base sm:text-sm";

/* ------------------------------------------------------------------ */
/*  Sporty choice controls — replace plain dropdowns for small enum
 *  sets so league menus read like "pick a game mode", not a form.
 * ------------------------------------------------------------------ */

interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  /** Optional one-liner shown under the label in ChoiceGrid. */
  desc?: string;
  icon?: ReactNode;
}

/**
 * Segmented toggle for 2-3 mutually exclusive options. The active
 * segment slides via a shared layout animation. Great for on/off-style
 * choices (Active / Inactive, Player / Captain / Manager).
 */
export function SegmentedControl<T extends string>({
  value, onChange, options, ariaLabel,
}: {
  value: T;
  onChange: (v: T) => void;
  options: ChoiceOption<T>[];
  ariaLabel?: string;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={event => {
        const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="radio"]'));
        const index = buttons.indexOf(event.target as HTMLButtonElement);
        if (index < 0) return;
        const next = nextChoiceIndex(event.key, index, options.length);
        if (next === null) return;
        event.preventDefault();
        onChange(options[next].value);
        buttons[next]?.focus();
      }}
      className="flex w-full rounded-xl bg-muted/60 p-1 gap-1 ring-1 ring-inset ring-border/50"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active || (!options.some(option => option.value === value) && o === options[0]) ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative min-h-11 min-w-0 flex-1 rounded-lg px-2 py-2 text-sm font-semibold transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
              PRESSABLE,
              active ? "text-primary-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-${id}`}
                className="absolute inset-0 rounded-lg bg-primary shadow-[0_2px_8px_-2px_hsl(var(--primary)/0.5)]"
                transition={reduced ? { duration: 0 } : INDICATOR_SPRING}
                aria-hidden
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
              {o.icon}{o.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Tap-to-select tile grid for enum choices that benefit from a short
 * description (session status, member role). Feels like choosing a
 * mode on a sports app rather than opening a dropdown.
 */
export function ChoiceGrid<T extends string>({
  value, onChange, options, columns = 2,
}: {
  value: T;
  onChange: (v: T) => void;
  options: ChoiceOption<T>[];
  columns?: 2 | 3;
}) {
  const reduced = useReducedMotion();
  return (
    <div className={cn("grid gap-2", columns === 3 ? "grid-cols-1 min-[400px]:grid-cols-3" : "grid-cols-2")}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "relative min-h-11 rounded-xl border p-2.5 pr-7 text-left transition-colors",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
              PRESSABLE_CARD,
              active
                ? "border-primary/50 bg-primary/10 ring-1 ring-primary/25 shadow-[0_2px_10px_-4px_hsl(var(--primary)/0.35)]"
                : "border-border/60 bg-card hover:border-border hover:bg-muted/40",
            )}
          >
            {/* Selection tick — absolutely placed so selecting never
                changes the tile's size or nudges neighbours. */}
            <AnimatePresence>
              {active && (
                <motion.span
                  key="tick"
                  aria-hidden
                  initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.4 }}
                  animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={reduced ? { duration: 0 } : INDICATOR_SPRING}
                  className="absolute top-2 right-2 inline-flex h-4 w-4 items-center justify-center rounded-full bg-primary text-primary-foreground"
                >
                  <Check className="h-3 w-3" strokeWidth={3} />
                </motion.span>
              )}
            </AnimatePresence>
            <div className="flex items-center gap-2">
              {o.icon && (
                <span className={cn("shrink-0", active ? "text-primary" : "text-muted-foreground")}>
                  {o.icon}
                </span>
              )}
              <span className={cn(
                "text-sm font-semibold leading-snug",
                active ? "text-primary" : "text-foreground",
              )}>
                {o.label}
              </span>
            </div>
            {o.desc && (
              <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
                {o.desc}
              </p>
            )}
          </button>
        );
      })}
    </div>
  );
}
