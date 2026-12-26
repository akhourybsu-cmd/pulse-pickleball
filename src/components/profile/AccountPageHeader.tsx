import { CourtArtwork } from "@/components/layout/CourtArtwork";
import type { ReactNode } from "react";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { ArrowLeft, type LucideIcon } from "lucide-react";

export function AccountPageHeader({
  title,
  subtitle,
  icon: Icon,
  action,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  action?: ReactNode;
}) {
  const back = useReturnNavigation("/player/profile", "Profile & account");
  return (
    <header className="account-settings-header pulse-band text-white">
      <div className="account-court"><CourtArtwork /></div>
      <div className={action ? "mx-auto max-w-6xl pb-5 sm:pb-6" : "mx-auto max-w-3xl px-4 pb-5 sm:px-6 sm:pb-6"}>
        <div className="flex flex-wrap items-center justify-between gap-x-2 pb-3">
          <button type="button"
            onClick={back.goBack}
            className="pulse-press -ml-2 inline-flex min-h-11 items-center gap-2 rounded-full px-2 text-sm font-medium text-white/90 hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden /> {back.to === "/player/profile" ? "Profile & account" : `Back to ${back.label}`}
          </button>
          {action}
        </div>
        <div className="flex items-start gap-3">
          <Icon className="mt-1 h-6 w-6 shrink-0 text-amber-300" strokeWidth={1.75} aria-hidden />
          <div className="min-w-0">
            <h1 className="break-words font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-white/80">{subtitle}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
