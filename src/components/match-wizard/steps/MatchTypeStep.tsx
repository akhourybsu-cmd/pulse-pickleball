import { ArrowRight, User, Users } from "lucide-react";

export function MatchTypeStep({ onSelectDoubles }: { onSelectDoubles: () => void }) {
  return (
    <section aria-labelledby="match-type-heading" className="space-y-3">
      <h2 id="match-type-heading" tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
        What type of match?
      </h2>
      <button
        type="button"
        onClick={onSelectDoubles}
        className="group flex min-h-24 w-full items-center gap-4 rounded-2xl border border-primary/50 bg-primary/10 p-4 text-left shadow-sm hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-safe:transition motion-safe:active:scale-[0.99]"
      >
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-slate-950">
          <Users aria-hidden="true" className="h-6 w-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold">Doubles</span>
          <span className="block text-sm text-muted-foreground">Two players per team</span>
        </span>
        <ArrowRight aria-hidden="true" className="h-5 w-5 shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
      </button>
      <div aria-disabled="true" className="flex items-center gap-4 rounded-2xl border border-border bg-card p-4 text-muted-foreground">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-muted">
          <User aria-hidden="true" className="h-6 w-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Singles</p>
          <p className="text-sm">Coming soon</p>
        </div>
      </div>
    </section>
  );
}
