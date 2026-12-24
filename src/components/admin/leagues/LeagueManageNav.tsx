import { useState } from "react";
import { Check, ChevronsUpDown, ClipboardList, X } from "lucide-react";
import {
  Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle, DrawerTrigger,
} from "@/components/ui/drawer";
import { cn } from "@/lib/utils";
import { type ManageTab, type TabDef, MANAGE_TABS, GROUPS } from "./leagueManageTabs";

export type { ManageTab };

/** One ordered, type-filtered navigation model for the desktop rail and mobile drawer. */
export function LeagueManageNav({
  active, onChange, tabs = MANAGE_TABS, actionCount,
}: {
  active: ManageTab;
  onChange: (tab: ManageTab) => void;
  tabs?: TabDef[];
  actionCount?: number;
}) {
  if (!tabs.length) return null;
  return (
    <>
      <aside className="sticky top-[calc(var(--player-shell-header-height,65px)_+_0.75rem)] hidden w-56 shrink-0 self-start lg:block xl:w-60">
        <nav aria-label="League management" className="lg-scroll-area max-h-[calc(100dvh_-_var(--player-shell-header-height,65px)_-_1.5rem)] space-y-3 overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-2.5">
          {GROUPS.map(group => {
            const items = tabs.filter(tab => tab.group === group);
            if (!items.length) return null;
            return (
              <div key={group} className="space-y-1">
                <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{group}</p>
                {items.map(tab => <SectionButton key={tab.key} tab={tab} active={active === tab.key} compact count={tab.key === 'actions' ? actionCount : undefined} onSelect={() => onChange(tab.key)} />)}
              </div>
            );
          })}
        </nav>
      </aside>
      <MobileSectionPicker active={active} onChange={onChange} tabs={tabs} actionCount={actionCount} />
    </>
  );
}

function SectionButton({ tab, active, onSelect, compact = false, count }: { tab: TabDef; active: boolean; onSelect: () => void; compact?: boolean; count?: number }) {
  const Icon = tab.icon;
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      title={tab.hint}
      onClick={onSelect}
      className={cn(
        "pulse-press flex min-h-11 w-full items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        active ? "border-primary/40 bg-primary/10 text-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]" : "border-transparent text-foreground hover:border-border hover:bg-muted/60 active:bg-muted",
      )}
    >
      <Icon className={cn("h-[18px] w-[18px] shrink-0", active ? "text-[color:var(--lg-accent-gold)]" : "text-muted-foreground")} aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold leading-snug">{tab.label}</span>
        <span className={cn(compact && !active ? 'sr-only' : 'mt-1 block text-xs font-normal leading-relaxed text-muted-foreground')}>{tab.hint}</span>
      </span>
      {count != null && count > 0 ? <span aria-label={`${count} pending items`} className="lg-count shrink-0">{count > 99 ? '99+' : count}</span> : active && <Check className="h-4 w-4 shrink-0 text-[color:var(--lg-accent-gold)]" aria-hidden />}
    </button>
  );
}

function MobileSectionPicker({ active, onChange, tabs, actionCount }: {
  active: ManageTab;
  onChange: (tab: ManageTab) => void;
  tabs: TabDef[];
  actionCount?: number;
}) {
  const [open, setOpen] = useState(false);
  const activeDef = tabs.find(tab => tab.key === active) ?? tabs[0];
  if (!activeDef) return null;
  const ActiveIcon = activeDef.icon;
  const showActions = active !== 'actions' && tabs.some(tab => tab.key === 'actions');
  const pending = actionCount != null && actionCount > 0 ? actionCount : null;
  return (
    <nav aria-label="League management" className="sticky top-[var(--player-shell-header-height,65px)] z-20 flex min-w-0 items-stretch gap-2 self-start bg-background py-1.5 lg:hidden">
      <Drawer open={open} onOpenChange={setOpen} shouldScaleBackground={false}>
        <DrawerTrigger asChild>
          <button
            type="button"
            aria-label={`League sections: ${activeDef.label}`}
            className="pulse-press flex min-h-[3.25rem] min-w-0 flex-1 items-center gap-2 rounded-xl border border-border bg-card px-2.5 py-1.5 text-left transition-colors hover:bg-muted/50 active:bg-muted sm:gap-3 sm:px-3"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-[color:var(--lg-accent-gold)]">
              <ActiveIcon className="h-[17px] w-[17px]" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.6875rem] leading-tight text-muted-foreground">League sections</span>
              <span className="mt-0.5 block text-sm font-semibold leading-tight">{activeDef.label}</span>
            </span>
            <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        </DrawerTrigger>
        <DrawerContent className="league-menu mx-auto w-full max-w-xl rounded-t-3xl p-0 overflow-hidden">
          <DrawerHeader className="shrink-0 border-b border-border px-4 py-3 pr-16 text-left sm:px-5">
            <DrawerTitle className="text-lg font-semibold leading-snug">League sections</DrawerTitle>
            <DrawerDescription className="sr-only">Choose a section of league management.</DrawerDescription>
          </DrawerHeader>
          <DrawerClose className="absolute right-3 top-6 flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted" aria-label="Close league sections">
            <X className="h-5 w-5" aria-hidden />
          </DrawerClose>
          <nav aria-label="League management sections" className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-4">
            {GROUPS.map(group => {
              const items = tabs.filter(tab => tab.group === group);
              if (!items.length) return null;
              return (
                <div key={group} className="space-y-1">
                  <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">{group}</p>
                  {items.map(tab => (
                    <SectionButton key={tab.key} tab={tab} active={active === tab.key} count={tab.key === 'actions' ? actionCount : undefined} onSelect={() => { setOpen(false); onChange(tab.key); }} />
                  ))}
                </div>
              );
            })}
          </nav>
        </DrawerContent>
      </Drawer>
      {showActions && (
        <button type="button" onClick={() => onChange('actions')}
          aria-label={pending ? `Actions, ${pending} pending ${pending === 1 ? 'item' : 'items'}` : undefined}
          className={cn('pulse-press inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border bg-card px-2.5 text-sm font-semibold transition-colors hover:bg-muted/50 active:bg-muted', pending ? 'border-primary/40 bg-primary/10' : 'border-border')}>
          <ClipboardList className="hidden h-4 w-4 shrink-0 text-[color:var(--lg-accent-gold)] min-[375px]:block" aria-hidden />
          Actions
          {pending && <span className="lg-count" aria-hidden>{pending > 99 ? '99+' : pending}</span>}
        </button>
      )}
    </nav>
  );
}
