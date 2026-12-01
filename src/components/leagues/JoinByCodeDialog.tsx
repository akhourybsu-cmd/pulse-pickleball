import { LEAGUE_TYPE_META } from "@/lib/leagues/typeMeta";
import { LeagueScope } from "./_leagueScope";
import { LeagueBrandMark } from "./LeagueIdentity";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  lookupLeagueInvitation,
  joinLeagueInvitation,
  leagueInvitationError,
} from "@/lib/leagues/invitations";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { KeyRound, Info, CalendarClock, XCircle } from "lucide-react";
import type { LeagueTeaser } from "@/lib/leagues/types";
import "./playerLeague.css";

/**
 * Two-step flow:
 *   1. Player types a code → we call find_league_by_invite_code() to
 *      show a teaser (name / description / location / type).
 *   2. Player confirms → we call join_league_by_code() which creates
 *      an active membership for the open season and returns the league id.
 *
 * Separating lookup + join gives the player a "yes this is the right
 * league" moment before they're joined. It also lets us surface a
 * clear error when the code doesn't match anything.
 */
export function JoinByCodeDialog({
  open,
  onOpenChange,
  onJoined,
  initialCode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the league id after a successful join, so the caller can navigate. */
  onJoined?: (leagueId: string) => void;
  /**
   * Optional code to prefill on open. When provided, the dialog auto-runs
   * the lookup so the teaser appears immediately — used by the ?join=CODE
   * deep-link flow.
   */
  initialCode?: string;
}) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [code, setCode] = useState("");
  const [teaser, setTeaser] = useState<LeagueTeaser | null>(null);
  const [looking, setLooking] = useState(false);
  const [joining, setJoining] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const previewCode = useRef("");
  const generation = useRef(0);
  const busy = useRef(false);
  const autoLookupRef = useRef<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  const reset = useCallback(() => {
    generation.current++;
    busy.current = false;
    previewCode.current = "";
    setErrorMsg("");
    setCode("");
    setTeaser(null);
    setLooking(false);
    setJoining(false);
    autoLookupRef.current = null;
  }, []);

  const handleOpenChange = (o: boolean) => {
    if (!o) reset();
    onOpenChange(o);
  };

  const lookup = useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      toast.error("Enter a code");
      return;
    }
    if (busy.current) return;
    busy.current = true;
    const request = ++generation.current;
    setLooking(true);
    setErrorMsg("");
    setTeaser(null);
    try {
      const result = await lookupLeagueInvitation(trimmed);
      if (request !== generation.current) return;
      previewCode.current = trimmed;
      setTeaser(result);
    } catch (error) {
      if (request === generation.current)
        setErrorMsg(leagueInvitationError(error));
    } finally {
      if (request === generation.current) {
        busy.current = false;
        setLooking(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open) reset();
  }, [open, reset]);
  useEffect(
    () => () => {
      generation.current++;
      busy.current = false;
      autoLookupRef.current = null;
    },
    []
  );

  // Deep-link + share-link flow: when opened with a prefilled code,
  // seed the input AND auto-run the lookup so the teaser shows up
  // right away. Guarded so we don't re-run if the parent re-renders.
  useEffect(() => {
    if (!open || !initialCode) return;
    if (autoLookupRef.current === initialCode) return;
    autoLookupRef.current = initialCode;
    generation.current++;
    busy.current = false;
    setJoining(false);
    setCode(initialCode);
    void lookup(initialCode);
  }, [open, initialCode, lookup]);

  const join = async () => {
    if (!teaser || busy.current || !previewCode.current) return;
    busy.current = true;
    const request = ++generation.current;
    setJoining(true);
    setErrorMsg("");
    try {
      const leagueId = await joinLeagueInvitation(
        previewCode.current,
        teaser.id
      );
      void client.invalidateQueries({ queryKey: ["my-leagues"] });
      void client.invalidateQueries({ queryKey: ["player-league-detail"] });
      void client.invalidateQueries({ queryKey: ["browseable-leagues"] });
      if (request !== generation.current) return;
      toast.success(teaser.registration_open ? `Joined ${teaser.name}` : "Membership confirmed");
      handleOpenChange(false);
      if (onJoined) onJoined(leagueId);
      else navigate(`/player/leagues/${leagueId}`);
    } catch (error) {
      if (request === generation.current)
        setErrorMsg(leagueInvitationError(error));
    } finally {
      if (request === generation.current) {
        busy.current = false;
        setJoining(false);
      }
    }
  };

  return (
    <LeagueScope brand={teaser?.branding} className="!min-h-0">
      <Dialog open={open} onOpenChange={(next) => { if (!joining) handleOpenChange(next); }}>
        <DialogContent
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            titleRef.current?.focus({ preventScroll: true });
          }}
          className="league-menu w-[calc(100%-1.5rem)] max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))] gap-3 overflow-y-auto overscroll-contain rounded-2xl p-4 sm:max-w-md sm:gap-4 sm:p-6"
        >
          <DialogHeader className="pr-7 text-left">
            <DialogTitle ref={titleRef} tabIndex={-1} className="flex items-center gap-2 focus:outline-none">
              <KeyRound className="h-4 w-4 shrink-0" aria-hidden />
              Join a league
            </DialogTitle>
            <DialogDescription>
              Enter your invitation and preview the league before joining.
            </DialogDescription>
          </DialogHeader>

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {errorMsg}
            </p>
          )}
          {!teaser ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="join-code">Invite code</Label>
                <Input
                  id="join-code"
                  value={code}
                  disabled={looking}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={100}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="e.g. SPRING26"
                  className="h-11 font-mono text-base uppercase tracking-wider"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.nativeEvent.isComposing && !looking) {
                      e.preventDefault();
                      void lookup(code);
                    }
                  }}
                />
                <p className="text-[11px] text-muted-foreground flex items-start gap-1.5 pt-1">
                  <Info className="w-3 h-3 mt-0.5 shrink-0" />
                  Ask your league organizer for the code. Case-insensitive.
                </p>
              </div>
              <DialogFooter>
                <Button
                  onClick={() => void lookup(code)}
                  disabled={looking || !code.trim()}
                  className="w-full h-12"
                >
                  {looking ? "Looking up…" : "Find league"}
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Teaser preview — confirm before commit */}
              <div
                className={`flex items-start gap-3 rounded-xl border p-3 ${
                  teaser.registration_open
                    ? "border-primary/30 bg-primary/5"
                    : "border-muted bg-muted/40 opacity-90"
                }`}
              >
                <LeagueBrandMark
                  name={teaser.name}
                  branding={teaser.branding}
                  className="h-11 w-11 shrink-0 text-[44px] sm:h-12 sm:w-12 sm:text-[48px]"
                />
                <div className="min-w-0">
                  <div
                    className={`text-[10px] uppercase tracking-wider font-bold ${
                      teaser.registration_open
                        ? "text-[color:var(--lg-accent-gold)]"
                        : "text-muted-foreground"
                    }`}
                  >
                    {LEAGUE_TYPE_META[teaser.league_type]?.label || "League"}
                  </div>
                  <div className="mt-1 text-base font-bold [overflow-wrap:anywhere] sm:text-lg">{teaser.name}</div>
                  {teaser.description && (
                    <p className="text-sm text-muted-foreground mt-1 line-clamp-3">
                      {teaser.description}
                    </p>
                  )}
                  {teaser.location && (
                    <p className="mt-1 break-words text-xs text-muted-foreground">
                      {teaser.location}
                    </p>
                  )}
                </div>
              </div>

              {teaser.registration_open ? (
                <>
                  {teaser.registration_closes_at && (
                    <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5" />
                      {(() => {
                        // Parse "YYYY-MM-DD" as a LOCAL date. `new Date(str)`
                        // treats a bare date string as UTC-midnight, which
                        // shifts the day backwards for anyone west of UTC.
                        const [y, m, d] = teaser.registration_closes_at
                          .split("-")
                          .map(Number);
                        const local = new Date(y, (m ?? 1) - 1, d ?? 1);
                        return `Registration closes ${local.toLocaleDateString(
                          undefined,
                          {
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          }
                        )}`;
                      })()}
                    </p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    You'll join as an active member. The organizer can update
                    your team or role later.
                  </p>
                </>
              ) : (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive flex items-start gap-2">
                  <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <div>
                    <div className="font-semibold">Registration isn't open</div>
                    <div className="text-xs mt-0.5 opacity-90">
                      Existing members can still open the league.
                    </div>
                  </div>
                </div>
              )}

              <DialogFooter className="flex-row gap-2 sm:gap-2">
                <Button
                  variant="ghost"
                  onClick={() => {
                    setTeaser(null);
                    setErrorMsg("");
                    previewCode.current = "";
                  }}
                  disabled={joining}
                  className="min-h-11 flex-1 px-2"
                >
                  {teaser.registration_open ? "Not this one" : "Back"}
                </Button>
                <Button
                  onClick={join}
                  disabled={joining}
                  className="h-auto min-h-11 flex-1 whitespace-normal px-2 py-2 font-semibold shadow-none motion-safe:transition-transform motion-safe:active:scale-[0.98]"
                >
                  {joining ? "Checking…" : teaser.registration_open ? "Join league" : "Check my membership"}
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </LeagueScope>
  );
}
