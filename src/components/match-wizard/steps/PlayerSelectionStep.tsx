import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  UserPlus,
  X,
  ChevronRight,
  Users,
  Star,
  Sparkles,
  UserCheck,
  Swords,
} from "lucide-react";
import { SearchField } from "@/components/ui/search-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useFriends } from "@/hooks/useFriends";
import { useFriendSuggestions } from "@/hooks/useFriendSuggestions";
import { useRecentCoPlayers } from "@/hooks/useRecentCoPlayers";
import { useDebounce } from "@/hooks/useDebounce";
import { useAuthState } from "@/hooks/useAuthState";
import { guestNameKey, recentMatchGuestsQueryKey, type MatchFieldUpdater, type MatchWizardFormData, type PlayerSlot } from "../hooks/useMatchWizardSteps";

interface PlayerSelectionStepProps {
  formData: MatchWizardFormData;
  updateFormData: MatchFieldUpdater;
}

interface Player {
  id: string;
  display_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  current_rating: number | null;
  town?: string | null;
  state?: string | null;
}

type Relationship = "friend" | "recent" | "community" | "suggested" | "self" | null;

interface RowPlayer extends Player {
  relationship: Relationship;
}


type SlotTarget = { team: "team1" | "team2"; index: number };
type TabKey = "suggested" | "friends";

const TEAM_LABEL: Record<"team1" | "team2", string> = {
  team1: "Team 1",
  team2: "Team 2",
};

function playerName(p: Player) {
  return (p.display_name || p.full_name || "").trim() || "Player";
}

function initials(p: { display_name?: string | null; full_name?: string | null }) {
  const raw = (p.display_name || p.full_name || "?").trim();
  return raw
    .split(/\s+/)
    .map((s) => s[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function relationshipMeta(rel: Relationship) {
  switch (rel) {
    case "friend":
      return {
        label: "Friend",
        icon: UserCheck,
        className:
          "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20",
      };
    case "recent":
      return {
        label: "Recent Opponent",
        icon: Swords,
        className:
          "bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/20",
      };
    case "community":
      return {
        label: "Same Community",
        icon: Users,
        className:
          "bg-violet-500/10 text-violet-700 dark:text-violet-300 ring-1 ring-violet-500/20",
      };
    case "suggested":
      return {
        label: "Suggested",
        icon: Sparkles,
        className:
          "bg-amber-500/10 text-amber-700 dark:text-amber-300 ring-1 ring-amber-500/20",
      };
    case "self":
      return {
        label: "You",
        icon: UserCheck,
        className:
          "bg-primary/15 text-primary ring-1 ring-primary/30",
      };
    default:
      return null;
  }
}


type SavedGuest = { id: string; display_name: string; note: string };
type GuestDraft = { name: string; notes: string; guestId?: string; noteEdited: boolean };
const teamKeys = ["team1", "team2"] as const;

export function PlayerSelectionStep({ formData, updateFormData }: PlayerSelectionStepProps) {
  const { user, profile } = useAuthState();
  const currentUserId = user?.id ?? null;
  const currentUserProfile: Player | null = profile && currentUserId ? { ...profile, id: currentUserId } : null;
  // Keep the original label and excluded players stable until the closing
  // sheet has finished. Replacing a player shouldn't flip "Add" to "Edit".
  const [activeSlot, setActiveSlot] = useState<(SlotTarget & { original: PlayerSlot }) | null>(null);
  const [confirmedSlot, setConfirmedSlot] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showGuestModal, setShowGuestModal] = useState(false);
  const [draft, setDraft] = useState<GuestDraft>({ name: "", notes: "", noteEdited: false });
  const [profileCache, setProfileCache] = useState<Record<string, Player>>({});
  const slotButtons = useRef(new Map<string, HTMLButtonElement>());
  const guestTitle = useRef<HTMLHeadingElement>(null);
  const selectedIds = useMemo(() => [...new Set(
    [...formData.team1, ...formData.team2].flatMap((slot) => slot.playerId ? [slot.playerId] : []),
  )], [formData.team1, formData.team2]);
  const { data: recentGuests = [] } = useQuery<SavedGuest[]>({
    queryKey: recentMatchGuestsQueryKey(currentUserId),
    enabled: !!currentUserId,
    queryFn: async () => {
      const { data: guests, error } = await supabase.from("guest_players").select("id, display_name")
        .eq("created_by", currentUserId!)
        .is("archived_at", null)
        .is("linked_user_id", null)
        .order("created_at", { ascending: false })
        .limit(10);
      if (error) throw error;
      if (!guests?.length) return [];
      const { data: notes } = await supabase.from("guest_player_notes").select("guest_player_id, note")
        .in("guest_player_id", guests.map((guest) => guest.id));
      return guests.map((guest) => ({
        ...guest,
        note: notes?.find((note) => note.guest_player_id === guest.id)?.note ?? "",
      }));
    },
  });

  useEffect(() => {
    const missing = selectedIds.filter((id) => !profileCache[id] && id !== currentUserId);
    if (!missing.length) return;
    let cancelled = false;
    void supabase.from("profiles_public").select("id, display_name, full_name, avatar_url, current_rating")
      .in("id", missing).then(({ data }) => {
        if (cancelled || !data?.some((player) => player.id)) return;
        setProfileCache((previous) => {
          const next = { ...previous };
          for (const player of data) if (player.id) next[player.id] = { ...player, id: player.id };
          return next;
        });
      });
    return () => { cancelled = true; };
  }, [selectedIds, currentUserId, profileCache]);

  const emptySlot = teamKeys.flatMap((team) => formData[team].map((slot, index) => ({ team, index, slot })))
    .find(({ slot }) => !slot.playerId && !slot.isGuest);
  const currentSlot = activeSlot?.original;
  const otherSlots = teamKeys.flatMap((team) => formData[team].filter((_, index) =>
    team !== activeSlot?.team || index !== activeSlot?.index,
  ));
  const occupiedGuestNames = new Set(otherSlots.flatMap((slot) =>
    slot.isGuest && slot.guestName ? [guestNameKey(slot.guestName)] : [],
  ));
  const duplicateGuest = occupiedGuestNames.has(guestNameKey(draft.name));

  function restoreSlotFocus(event: Event) {
    event.preventDefault();
    const previousSlot = activeSlot;
    if (!previousSlot) return;
    requestAnimationFrame(() => {
      if (!document.querySelector('[role="dialog"][data-state="open"]')) {
        setActiveSlot(null);
        slotButtons.current.get(previousSlot.team + ":" + previousSlot.index)?.focus({ preventScroll: true });
      }
    });
  }

  function openPicker(target: SlotTarget) {
    setConfirmedSlot(null);
    setActiveSlot({ ...target, original: formData[target.team][target.index] });
    setSheetOpen(true);
  }

  function openGuestEditor(target: SlotTarget) {
    const slot = formData[target.team][target.index];
    const name = slot.guestName ?? "";
    const saved = recentGuests.find((guest) => guest.id === slot.guestPlayerId ||
      guestNameKey(guest.display_name) === guestNameKey(name));
    setConfirmedSlot(null);
    setActiveSlot({ ...target, original: slot });
    setDraft({
      name,
      notes: slot.guestNotes ?? saved?.note ?? "",
      guestId: slot.guestPlayerId ?? saved?.id,
      noteEdited: slot.guestNotes !== undefined,
    });
    setSheetOpen(false);
    setShowGuestModal(true);
  }

  function setSlot(target: SlotTarget, player: PlayerSlot) {
    const slots = [...formData[target.team]];
    slots[target.index] = player;
    setConfirmedSlot(player.playerId || player.isGuest ? target.team + ":" + target.index : null);
    updateFormData(target.team, slots);
  }

  function pickPlayer(player: Player) {
    if (!sheetOpen || !activeSlot || otherSlots.some((slot) => slot.playerId === player.id)) return;
    setProfileCache((previous) => ({ ...previous, [player.id]: player }));
    setSlot(activeSlot, { playerId: player.id, isGuest: false });
    setSheetOpen(false);
  }

  function pickGuest() {
    const name = draft.name.trim();
    if (!activeSlot || !name || duplicateGuest) return;
    setSlot(activeSlot, {
      playerId: null,
      isGuest: true,
      guestName: name,
      guestPlayerId: draft.guestId,
      guestNotes: draft.noteEdited ? draft.notes.trim() : undefined,
    });
    setShowGuestModal(false);
  }

  return (
    <section aria-labelledby="match-players-heading" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="match-players-heading" tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">Who played?</h2>
        <Button
          variant="outline"
          size="sm"
          className="h-11 rounded-full px-3"
          disabled={!emptySlot}
          aria-describedby={emptySlot ? undefined : "guest-replace-hint"}
          onClick={() => emptySlot && openGuestEditor(emptySlot)}
        >
          <UserPlus aria-hidden="true" className="h-4 w-4" />
          Add Guest
        </Button>
      </div>
      {!emptySlot && (
        <p id="guest-replace-hint" role="status" className="text-sm text-muted-foreground">
          {selectedIds.length
            ? "Both teams are full. Select a player to replace them."
            : "Someone needs to confirm the score. Select a guest and replace them with a PULSE player."}
        </p>
      )}
      <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
        {teamKeys.map((team) => (
          <div key={team} className="group/team min-w-0 space-y-2" data-team={team}>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <span aria-hidden className={cn("h-2.5 w-2.5 rounded-full", team === "team1" ? "bg-amber-400" : "bg-teal-500 dark:bg-teal-200")} />
              {TEAM_LABEL[team]}
              <span className="ml-auto text-xs font-normal tabular-nums text-muted-foreground">
                {formData[team].filter((slot) => slot.playerId || slot.isGuest).length} / 2
              </span>
            </h3>
            {formData[team].map((slot, index) => {
              const id = team + ":" + index;
              return (
                <SlotButton
                  key={id}
                  confirmed={confirmedSlot === id}
                  slot={slot}
                  label={TEAM_LABEL[team] + ", player " + (index + 1)}
                  isSelf={!!currentUserId && slot.playerId === currentUserId}
                  player={slot.playerId === currentUserId ? currentUserProfile ?? undefined : profileCache[slot.playerId ?? ""]}
                  setButton={(node) => {
                    if (node) slotButtons.current.set(id, node);
                    else slotButtons.current.delete(id);
                  }}
                  onOpen={() => openPicker({ team, index })}
                  onRemove={() => setSlot({ team, index }, { playerId: null, isGuest: false })}
                />
              );
            })}
          </div>
        ))}
      </div>
      <AddPlayerSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onCloseAutoFocus={restoreSlotFocus}
        target={activeSlot ? TEAM_LABEL[activeSlot.team] + " · Player " + (activeSlot.index + 1) : undefined}
        replacing={!!(currentSlot?.playerId || currentSlot?.isGuest)}
        editingGuest={!!currentSlot?.isGuest}
        excludeIds={new Set(otherSlots.flatMap((slot) => slot.playerId ? [slot.playerId] : []))}
        currentUserProfile={currentUserProfile}
        onPick={pickPlayer}
        onPickGuest={() => activeSlot && openGuestEditor(activeSlot)}
      />
      <Dialog open={showGuestModal} onOpenChange={setShowGuestModal}>
        <DialogContent
          className="max-h-[85svh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl"
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            guestTitle.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={restoreSlotFocus}
        >
          <DialogHeader>
            <DialogTitle ref={guestTitle} tabIndex={-1} className="outline-none">
              {currentSlot?.isGuest ? "Edit Guest Player" : "Add Guest Player"}
            </DialogTitle>
            <DialogDescription>
              {activeSlot ? TEAM_LABEL[activeSlot.team] + " · Player " + (activeSlot.index + 1) : "Add a guest to this match."}
            </DialogDescription>
          </DialogHeader>
          {recentGuests.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Recent guests</p>
              <div className="flex flex-wrap gap-1.5">
                {recentGuests.map((guest) => (
                  <Button
                    key={guest.id}
                    type="button"
                    variant={draft.guestId === guest.id ? "default" : "outline"}
                    size="sm"
                    className="min-h-9 h-auto max-w-full whitespace-normal rounded-full text-left"
                    disabled={occupiedGuestNames.has(guestNameKey(guest.display_name))}
                    onClick={() => setDraft({
                      name: guest.display_name,
                      notes: guest.id === draft.guestId ? draft.notes : guest.note,
                      guestId: guest.id,
                      noteEdited: guest.id === draft.guestId && draft.noteEdited,
                    })}
                  >
                    {guest.display_name}
                  </Button>
                ))}
              </div>
            </div>
          )}
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); pickGuest(); }}>
            <div className="space-y-2">
              <Label htmlFor="guest-name">Display name</Label>
              <Input
                id="guest-name"
                placeholder="Guest’s name"
                maxLength={80}
                value={draft.name}
                aria-invalid={duplicateGuest || undefined}
                aria-describedby={duplicateGuest ? "duplicate-match-guest" : undefined}
                onChange={(event) => {
                  const name = event.target.value;
                  const saved = recentGuests.find((guest) => guestNameKey(guest.display_name) === guestNameKey(name));
                  setDraft({
                    name,
                    guestId: saved?.id,
                    notes: draft.noteEdited ? draft.notes : saved?.note ?? "",
                    noteEdited: draft.noteEdited,
                  });
                }}
              />
              {duplicateGuest && (
                <p id="duplicate-match-guest" role="alert" className="text-sm text-destructive">
                  This guest is already on a team.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="guest-notes">Private note (optional)</Label>
              <Textarea
                id="guest-notes"
                placeholder="e.g. Visiting friend"
                rows={2}
                maxLength={300}
                value={draft.notes}
                aria-describedby="guest-notes-help"
                onChange={(event) => setDraft({ ...draft, notes: event.target.value, noteEdited: true })}
              />
              <p id="guest-notes-help" className="text-xs text-muted-foreground">Saved with the guest. Only you can see it.</p>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowGuestModal(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={!draft.name.trim() || duplicateGuest}>
                {currentSlot?.isGuest ? "Update Guest" : "Add Guest"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function SlotButton({ slot, label, confirmed, isSelf, player, setButton, onOpen, onRemove }: {
  confirmed: boolean;
  slot: PlayerSlot;
  label: string;
  isSelf: boolean;
  player?: Player;
  setButton: (node: HTMLButtonElement | null) => void;
  onOpen: () => void;
  onRemove: () => void;
}) {
  const name = slot.isGuest ? slot.guestName || "Guest" : isSelf ? "You" : player ? playerName(player) : "Player";
  if (!slot.playerId && !slot.isGuest) {
    return (
      <button
        ref={setButton}
        type="button"
        aria-label={"Add player to " + label}
        onClick={onOpen}
        className="flex min-h-[3.5rem] w-full items-center gap-2.5 rounded-xl bg-muted/70 px-3 text-left text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-safe:transition-colors"
      >
        <span className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-full",
          "bg-amber-100 text-amber-900 dark:bg-amber-300/15 dark:text-amber-200",
          "group-data-[team=team2]/team:bg-teal-100 group-data-[team=team2]/team:text-teal-900",
          "dark:group-data-[team=team2]/team:bg-teal-300/15 dark:group-data-[team=team2]/team:text-teal-200",
        )}>
          <UserPlus aria-hidden="true" className="h-4 w-4" />
        </span>
        <span className="flex-1">Add player</span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    );
  }
  return (
    <div
      className={cn(confirmed && "pulse-lineup-confirm", "flex min-h-[3.5rem] min-w-0 items-center gap-1 rounded-xl border bg-card p-1.5",
        slot.isGuest ? "border-dashed border-primary/50" : "border-border")}
    >
      <button
        ref={setButton}
        type="button"
        onClick={onOpen}
        aria-label={"Replace " + name + " on " + label}
        className="flex min-h-10 min-w-0 flex-1 items-center gap-2 rounded-lg p-1 text-left hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <Avatar className={cn("h-8 w-8 shrink-0", confirmed && "pulse-choice-in")}>
          <AvatarImage src={player?.avatar_url || undefined} />
          <AvatarFallback className="text-[10px]">
            {slot.isGuest ? name[0].toUpperCase() : player ? initials(player) : "?"}
          </AvatarFallback>
        </Avatar>
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{name}</span>
          {slot.isGuest ? (
            <span className="block text-xs text-muted-foreground">Guest</span>
          ) : player?.current_rating != null && (
            <span className="block text-xs tabular-nums text-muted-foreground">PULSE {player.current_rating.toFixed(2)}</span>
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={isSelf ? "Remove yourself from the match" : "Remove " + name}
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <X aria-hidden="true" className="h-4 w-4" />
      </button>
    </div>
  );
}

/* =========================== Add player sheet =========================== */

interface AddPlayerSheetProps {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onCloseAutoFocus: (event: Event) => void;
  target?: string;
  replacing: boolean;
  editingGuest: boolean;
  excludeIds: Set<string>;
  currentUserProfile: Player | null;
  onPick: (player: Player) => void;
  onPickGuest: () => void;
}

function AddPlayerSheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
  target,
  replacing,
  editingGuest,
  excludeIds,
  currentUserProfile,
  onPick,
  onPickGuest,
}: AddPlayerSheetProps) {

  const [tab, setTab] = useState<TabKey>("suggested");
  const [search, setSearch] = useState("");
  const pickerTitle = useRef<HTMLHeadingElement>(null);
  const debounced = useDebounce(search, 250);

  const { friends, loading: friendsLoading } = useFriends();
  const { suggestions, loading: suggestionsLoading } = useFriendSuggestions();
  const { data: recent = [] } = useRecentCoPlayers();

  // Cancel the previous lookup and never offer a result from an earlier name.
  const query = debounced.trim();
  const isSearching = search.trim().length >= 2;
  const lookup = useQuery({
    queryKey: ["match-player-search", currentUserProfile?.id, query],
    enabled: open && isSearching && query === search.trim(),
    gcTime: 0,
    retry: 1,
    queryFn: async ({ signal }) => {
      const pattern = `"%${query.replace(/["\\]/g, "\\$&")}%"`;
      const { data, error } = await supabase
        .from("profiles_public")
        .select("id, display_name, full_name, avatar_url, current_rating")
        .or(`display_name.ilike.${pattern},full_name.ilike.${pattern}`)
        .limit(15)
        .abortSignal(signal);
      if (error) throw error;
      return (data ?? []) as Player[];
    },
  });

  // Allow the signed-in user to pick themselves — only exclude already-selected slots.
  const filterOut = useCallback(
    (p: { id: string }) => !excludeIds.has(p.id),
    [excludeIds],
  );


  // Build relationship-tagged lists
  const friendIdSet = useMemo(
    () => new Set(friends.map((f) => f.profile.id)),
    [friends],
  );
  const recentIdSet = useMemo(() => new Set(recent.map((r) => r.id)), [recent]);

  const suggestedList: RowPlayer[] = useMemo(() => {
    // Hierarchy: self → friends → recent → community → suggested
    const seen = new Set<string>();
    const out: RowPlayer[] = [];

    const push = (p: Player, rel: Relationship) => {
      if (!p?.id || seen.has(p.id)) return;
      if (!filterOut({ id: p.id })) return;
      seen.add(p.id);
      out.push({ ...p, relationship: rel });
    };

    if (currentUserProfile) push(currentUserProfile, "self");

    for (const f of friends) {
      push(
        {
          id: f.profile.id,
          display_name: f.profile.display_name,
          full_name: f.profile.full_name,
          avatar_url: f.profile.avatar_url,
          current_rating: f.profile.current_rating,
        },
        "friend",
      );
    }
    for (const r of recent) {
      push(
        {
          id: r.id,
          display_name: r.display_name,
          full_name: r.full_name,
          avatar_url: r.avatar_url,
          current_rating: r.current_rating,
        },
        friendIdSet.has(r.id) ? "friend" : "recent",
      );
    }
    for (const s of suggestions) {
      const rel: Relationship = friendIdSet.has(s.id)
        ? "friend"
        : recentIdSet.has(s.id)
          ? "recent"
          : s.reason === "same_group" || s.reason === "shared_community"
            ? "community"
            : "suggested";
      push(
        {
          id: s.id,
          display_name: s.display_name,
          full_name: s.full_name,
          avatar_url: s.avatar_url,
          current_rating: s.current_rating,
        },
        rel,
      );
    }
    return out.slice(0, 30);
  }, [friends, recent, suggestions, friendIdSet, recentIdSet, filterOut, currentUserProfile]);

  const friendsList: RowPlayer[] = useMemo(
    () =>
      friends
        .map((f) => ({
          id: f.profile.id,
          display_name: f.profile.display_name,
          full_name: f.profile.full_name,
          avatar_url: f.profile.avatar_url,
          current_rating: f.profile.current_rating,
          relationship: "friend" as Relationship,
        }))
        .filter(filterOut),
    [friends, filterOut],
  );

  const searchList: RowPlayer[] = useMemo(
    () =>
      (lookup.data ?? []).filter(filterOut).map((p) => ({
        ...p,
        relationship: friendIdSet.has(p.id)
          ? ("friend" as Relationship)
          : recentIdSet.has(p.id)
            ? ("recent" as Relationship)
            : null,
      })),
    [lookup.data, filterOut, friendIdSet, recentIdSet],
  );

  // Reset only when the sheet opens — avoids a flash on close.
  useEffect(() => {
    if (open) {
      setTab("suggested");
      setSearch("");
    }
  }, [open]);


  // Pin the current user as a dedicated "You" row at the top of Suggested,
  // and remove them from the rest of the list so they only appear once.
  const selfRow: RowPlayer | null =
    !isSearching && currentUserProfile && filterOut({ id: currentUserProfile.id })
      ? { ...currentUserProfile, relationship: "self" }
      : null;
  const suggestedWithoutSelf = selfRow
    ? suggestedList.filter((p) => p.id !== selfRow.id)
    : suggestedList;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          pickerTitle.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={onCloseAutoFocus}
        className="play-controls mx-auto flex h-[85svh] max-w-lg flex-col gap-0 rounded-t-3xl border-t border-border/70 p-0"
      >
        <SheetHeader className="relative pl-[4.5rem] pr-16 pt-5 pb-2 text-left">
          <span aria-hidden className="absolute left-5 top-5 grid h-10 w-10 place-items-center rounded-2xl bg-primary/15 text-amber-800 dark:text-amber-300">
            <UserPlus className="h-5 w-5" />
          </span>
          <SheetTitle ref={pickerTitle} tabIndex={-1} className="text-xl tracking-tight outline-none">
            {replacing ? "Replace Player" : "Add Player"}
          </SheetTitle>
          <SheetDescription>{target ?? "Choose a player for this match."}</SheetDescription>
        </SheetHeader>

        {/* Search */}
        <div className="px-5 pt-2">
          <SearchField
            aria-label="Search players by name"
            placeholder="Search by name"
            value={search}
            onValueChange={setSearch}
            className="h-12 rounded-xl border-border/60 bg-muted/40 text-base"
          />
        </div>

        {/* Pill tabs — hidden while searching so the active tab doesn't jump */}
        {!isSearching && (
          <div className="px-5 pt-3 pb-1">
            <div className="flex gap-2 overflow-x-auto scrollbar-none">
              {(
                [
                  { key: "suggested", label: "Suggested", icon: Star },
                  { key: "friends", label: "Friends", icon: Users },
                ] as { key: TabKey; label: string; icon: typeof Star }[]
              ).map((p) => {
                const Icon = p.icon;
                const isActive = tab === p.key;
                return (
                  <button
                    key={p.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setTab(p.key)}
                    className={cn(
                      "shrink-0 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 min-h-11 min-w-[88px] text-sm font-medium border transition-colors",
                      isActive
                        ? "bg-primary/15 text-amber-900 dark:text-amber-300 border-primary/30"
                        : "bg-background text-muted-foreground border-border/70 hover:text-foreground",
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {p.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* List */}
        <ScrollArea className="flex-1 min-h-0">
          <div key={isSearching ? "search" : tab} className="pulse-panel-in px-4 py-3 space-y-2 pb-[calc(env(safe-area-inset-bottom)+16px)]">
            {isSearching ? (
              query !== search.trim() || lookup.isPending ? (
                <EmptyHint text="Searching…" />
              ) : lookup.isError ? (
                <Button type="button" variant="outline" className="h-11 w-full" onClick={() => void lookup.refetch()}>
                  Search failed · Try again
                </Button>
              ) : searchList.length === 0 ? (
                <EmptyHint text="No players match that name." />
              ) : (
                searchList.map((p) => (
                  <ResultRow key={p.id} player={p} onAdd={() => onPick(p)} />
                ))
              )
            ) : tab === "suggested" ? (
              suggestionsLoading && suggestedWithoutSelf.length === 0 && !selfRow ? (
                <EmptyHint text="Finding players you know…" />
              ) : suggestedWithoutSelf.length === 0 && !selfRow ? (
                <EmptyHint text="No suggestions yet — try Friends or Search." />
              ) : (
                <>
                  {selfRow && (
                    <>
                      <ResultRow player={selfRow} onAdd={() => onPick(selfRow)} />
                      {suggestedWithoutSelf.length > 0 && (
                        <div className="px-2 py-1 text-[10px] uppercase tracking-wider text-muted-foreground/70 font-semibold">
                          Suggested
                        </div>
                      )}
                    </>
                  )}
                  {suggestedWithoutSelf.map((p) => (
                    <ResultRow key={p.id} player={p} onAdd={() => onPick(p)} />
                  ))}
                </>
              )
            ) : (
              friendsLoading ? (
                <EmptyHint text="Loading friends…" />
              ) : friendsList.length === 0 ? (
                <EmptyHint text="You haven't added any friends yet." />
              ) : (
                friendsList.map((p) => (
                  <ResultRow key={p.id} player={p} onAdd={() => onPick(p)} />
                ))
              )
            )}
          </div>
        </ScrollArea>
        <div className="border-t border-border/70 px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))]">
          <Button type="button" variant="outline" className="h-11 w-full rounded-xl" onClick={onPickGuest}>
            <UserPlus aria-hidden="true" className="h-4 w-4" />
            {editingGuest ? "Edit guest details" : "Add a guest"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}


function EmptyHint({ text }: { text: string }) {
  return (
    <div className="py-10 text-center text-sm text-muted-foreground">
      {text}
    </div>
  );
}

function ResultRow({
  player,
  onAdd,
}: {
  player: RowPlayer;
  onAdd: () => void;
}) {
  const rel = relationshipMeta(player.relationship);
  const RelIcon = rel?.icon;
  const isSelf = player.relationship === "self";
  return (
    <button
      type="button"
      onClick={onAdd}
      aria-label={isSelf ? "Add me" : "Add " + playerName(player)}
      className={cn(
        "pulse-press flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left hover:border-primary hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
        isSelf
          ? "border-primary/40 bg-primary/[0.06]"
          : "border-border/60 bg-card",
      )}
    >
      <Avatar className="h-11 w-11">
        <AvatarImage src={player.avatar_url || undefined} />
        <AvatarFallback>{initials(player)}</AvatarFallback>
      </Avatar>
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-semibold leading-tight [overflow-wrap:anywhere]">
          {isSelf ? "You" : playerName(player)}
        </span>
        {rel && RelIcon && (
          <span className={cn("mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium", rel.className)}>
            <RelIcon className="h-3 w-3 shrink-0" />
            {rel.label}
          </span>
        )}
      </span>
      {player.current_rating != null && (
        <span className="text-right">
          <span className="block text-[9px] uppercase tracking-wider text-muted-foreground">Pulse</span>
          <span className="block text-sm font-bold tabular-nums">{player.current_rating.toFixed(2)}</span>
        </span>
      )}
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/15 text-amber-800 dark:text-amber-300">
        <UserPlus aria-hidden className="h-4 w-4" />
      </span>
    </button>
  );
}
