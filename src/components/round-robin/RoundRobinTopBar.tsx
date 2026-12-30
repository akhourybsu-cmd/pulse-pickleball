import { Link } from "react-router-dom";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ReactNode } from "react";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { ChevronLeft, Share2 } from "lucide-react";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Logo } from "@/components/Logo";
import { cn } from "@/lib/utils";
import "./event.css";

interface RoundRobinTopBarProps {
  /** Where to go when the back button is pressed. Defaults to in-app history. */
  backHref?: string;
  /** Share callback. When omitted, the share button is hidden. */
  onShare?: () => void;
  /** Overflow menu slot — typically a <DropdownMenu> with host controls.
   *  Hidden when undefined (e.g. for non-organizer viewers). */
  overflow?: ReactNode;
  className?: string;
}

export function RoundRobinTopBar({
  backHref,
  onShare,
  overflow,
  className,
}: RoundRobinTopBarProps) {
  const publicEntry = backHref === "/players#invite";
  const back = useReturnNavigation(backHref ?? "/player/round-robins", backHref?.endsWith("/competitions") ? "Venue competitions" : publicEntry ? "Players" : "Round robins");

  return (
    <nav aria-label="Round robin navigation"
      className={cn(
        "rr-event-topbar sticky top-0 z-40 bg-[var(--pulse-ink)] text-white",
        className,
      )}
    >
      <div className="rr-event-width rr-event-topbar-inner flex items-center gap-1.5 relative">
        {/* Back button — left */}
        <Button
          variant="ghost"
          size="icon"
          onClick={back.goBack}
          aria-label={`Back to ${back.label}`}
          className="h-11 w-11 rounded-full text-secondary-foreground hover:bg-secondary-foreground/10 flex-shrink-0"
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>

        <div className="flex flex-1 min-w-0 items-center">
          <Link aria-label="PULSE home" to={publicEntry ? "/" : "/player/dashboard"} state={{ startAtTop: true }} className="inline-flex min-h-11 min-w-0 items-center rounded-lg">
            <Logo className="h-auto w-full max-w-[116px] text-white" />
          </Link>
        </div>

        {/* Right actions */}
        {onShare && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onShare}
            aria-label="Share event"
            className="h-11 w-11 text-secondary-foreground hover:bg-secondary-foreground/10 flex-shrink-0"
          >
            <Share2 className="h-[18px] w-[18px]" />
          </Button>
        )}

        <ThemeToggle />
        {overflow}
      </div>
    </nav>
  );
}
