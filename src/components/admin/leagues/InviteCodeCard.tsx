import { leagueInviteUrl } from "@/lib/leagues/playerNavigation";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { KeyRound, Copy, Trash2, Check, Share2, QrCode, Link2, Printer } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import type { League } from "@/lib/leagues/types";
import { logLeagueAction } from "@/lib/leagues/audit";

/**
 * Invite-code panel for the admin League Overview tab.
 *
 * Custom string, admin-controlled. Distributes out-of-band (SMS,
 * flyer, community post). Case-insensitively unique across the whole
 * league table. Format: A-Z 0-9 _ - only, 4–32 chars.
 *
 * Setting a code on an admin_only league is technically allowed by the
 * DB, but there's no player-facing lookup path — the join RPC skips
 * admin_only. So we surface a subtle warning here to prevent confusion.
 */
export function InviteCodeCard({
  league, onMutated,
}: {
  league: League;
  onMutated: () => void;
}) {
  const [draft, setDraft] = useState(league.invite_code ?? "");
  const [saving, setSaving] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  // Leagues live in one public portal — the poster always lives under
  // /player/leagues.
  const posterHref = `/player/leagues/${league.id}/poster`;

  const currentCode = league.invite_code ?? null;
  const isAdminOnly = league.visibility === "admin_only";
  const trimmed = draft.trim();
  const dirty = trimmed !== (currentCode ?? "");
  const format = /^[A-Za-z0-9_-]{4,32}$/;
  const validForSave = trimmed === "" || format.test(trimmed);

  const save = async () => {
    if (saving) return;
    if (!validForSave) {
      toast.error("Code must be 4–32 letters, numbers, hyphens or underscores");
      return;
    }
    // Setting a code on an admin_only league is a footgun — the join
    // RPCs skip admin_only, so the code would silently do nothing.
    // Block save entirely (clearing the code is still allowed).
    if (isAdminOnly && trimmed !== "") {
      toast.error(
        "Change visibility to Private or Public before setting a code — " +
        "invite codes don't work on admin-only leagues."
      );
      return;
    }
    setSaving(true);
    const nextValue: string | null = trimmed === "" ? null : trimmed;
    const { data, error } = await supabase
      .from("leagues" as never)
      .update({ invite_code: nextValue } as never)
      .eq("id", league.id).eq("updated_at", league.updated_at).select('id').maybeSingle();
    if (error || !data) {
      // Uniqueness violations bubble up as 23505. Give the admin a real
      // hint rather than the raw Postgres message.
      const msg = error?.code === "23505"
        ? "That code is already in use by another league. Pick a different one."
        : error?.message ?? 'The invite code was not saved. Please refresh.';
      toast.error(msg);
      setSaving(false);
      return;
    }
    await logLeagueAction({
      leagueId: league.id,
      action: nextValue ? "league.invite_code_set" : "league.invite_code_cleared",
      entityType: "league",
      entityId: league.id,
      oldValue: { invite_code: currentCode },
      newValue: { invite_code: nextValue },
    });
    toast.success(nextValue ? "Invite code updated" : "Invite code cleared");
    setSaving(false);
    onMutated();
  };

  const copy = async () => {
    if (!currentCode) return;
    try {
      await navigator.clipboard.writeText(currentCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
    } catch {
      toast.error("Couldn't copy to clipboard");
    }
  };

  // The share link deep-links into the dedicated join page, which
  // previews the league (even for logged-out recipients) and then joins.
  // Always use the public PULSE host, including from venue custom domains.
  const shareUrl = currentCode && !isAdminOnly && league.status === "active"
    ? leagueInviteUrl(currentCode)
    : null;

  const copyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1500);
      toast.success("Share link copied");
    } catch {
      toast.error("Couldn't copy link");
    }
  };

  const nativeShare = async () => {
    if (!shareUrl || !currentCode) return;
    // Prefer the OS share sheet on mobile; fall back to copy on desktop.
    const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({
          title: `Join ${league.name}`,
          text: `Join ${league.name} on PULSE (code: ${currentCode})`,
          url: shareUrl,
        });
      } catch (error) {
        if (!(error instanceof Error && error.name === "AbortError")) await copyLink();
      }
    } else {
      void copyLink();
    }
  };

  return (
    <div className="rounded-xl border border-border/70 bg-card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <KeyRound className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-semibold">Invite code</h3>
      </div>

      <p className="text-xs text-muted-foreground">
        Pick a memorable code (e.g. <code className="text-xs font-mono px-1 rounded bg-muted">SPRING26</code>).
        Players enter it on the Join screen while registration is open. Capitalization doesn’t matter.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-36 flex-1">
          <Input
            aria-label="Invite code" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="e.g. SPRING26"
            className="font-mono uppercase h-11 tracking-wider"
            maxLength={32}
          />
        </div>
        {shareUrl && !dirty && (
          <Button variant="outline" size="sm" onClick={copy} className="h-11 shrink-0">
            {copiedCode ? (
              <><Check className="w-4 h-4 mr-1.5 text-emerald-500" />Copied</>
            ) : (
              <><Copy className="w-4 h-4 mr-1.5" />Copy</>
            )}
          </Button>
        )}
        {(!shareUrl || dirty) && <Button
          size="sm"
          onClick={save}
          disabled={saving || !dirty || !validForSave}
          className="h-11 shrink-0"
        >
          {saving ? "Saving…" : dirty && !trimmed ? "Clear" : "Save"}
        </Button>}
      </div>

      {/* Format guidance shown only when the user has typed something
          invalid. Silence otherwise. */}
      {trimmed !== "" && !validForSave && (
        <p className="text-xs text-destructive">
          Codes must be 4–32 characters, letters/numbers/hyphens/underscores only.
        </p>
      )}

      {(isAdminOnly || league.status !== "active") && (
        <div className="rounded-xl bg-muted p-3 text-sm text-muted-foreground">
          {isAdminOnly
            ? "Choose Private or Public in League settings to enable invite codes."
            : "Activate the league to share an invite link or QR code. Players also need an open season to join."}
        </div>
      )}

      {/* Share row — appears once the code is saved (not while editing). */}
      {currentCode && !dirty && shareUrl && (
        <div className="space-y-2 pt-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              onClick={nativeShare}
              className="h-11 shadow-[0_2px_8px_-2px_hsl(var(--primary)/0.4)] active:scale-[0.98] transition-transform"
            >
              <Share2 className="w-4 h-4 mr-1.5" />
              Share invite
            </Button>
            <Button
              variant="outline" size="sm"
              onClick={copyLink} className="h-11"
            >
              {copiedLink ? (
                <><Check className="w-4 h-4 mr-1.5 text-emerald-500" />Link copied</>
              ) : (
                <><Link2 className="w-4 h-4 mr-1.5" />Copy link</>
              )}
            </Button>
            <Button
              variant={qrOpen ? "default" : "outline"}
              size="sm"
              onClick={() => setQrOpen((v) => !v)}
              className="h-11"
            >
              <QrCode className="w-4 h-4 mr-1.5" />
              {qrOpen ? "Hide QR" : "Show QR"}
            </Button>
            {/* Print poster — new-tab so the print flow doesn't lose
                the admin's place in the League Overview tab. */}
            <Button asChild variant="outline" size="sm" className="h-11">
              <Link
                to={posterHref}
                target="_blank"
                rel="noopener"
              >
                <Printer className="w-4 h-4 mr-1.5" />
                Print poster
              </Link>
            </Button>
          </div>

          {/* Truncated preview of the link so admin knows what they're sharing */}
          <div className="text-xs font-mono text-muted-foreground truncate">
            {shareUrl}
          </div>

          {qrOpen && (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-border/60 bg-white p-4 mt-1">
              <QRCodeSVG
                value={shareUrl}
                size={180}
                level="Q"
                marginSize={2}
                bgColor="#ffffff"
                fgColor="#0B171F"
              />
              <div className="text-xs text-slate-600 font-medium">
                Scan to open the join screen
              </div>
              <div className="text-xs font-mono uppercase tracking-widest text-slate-500">
                {currentCode}
              </div>
            </div>
          )}
        </div>
      )}

      {currentCode && !dirty && (
        <div className="rounded-md bg-muted/40 p-2.5 text-xs text-muted-foreground flex items-start gap-2">
          <Trash2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            To disable joins, clear the field and press Save. Existing
            members stay put.
          </span>
        </div>
      )}
    </div>
  );
}
