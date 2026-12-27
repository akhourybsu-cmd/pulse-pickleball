import { useState, useMemo, useRef, useEffect, type RefObject } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { useToast } from "@/hooks/use-toast";
import { Input } from "@/components/ui/input";
import { Check, ChevronRight, MessageCircle, Loader2, Search, UserPlus, MessagesSquare, QrCode, X } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { SearchField } from "@/components/ui/search-field";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useFriends } from "@/hooks/useFriends";
import { useDirectMessages } from "@/hooks/useDirectMessages";
import { Button } from "@/components/ui/button";
import { friendName, matchesFriend } from "@/lib/social/friends";
import { returnContextState } from "@/lib/navigation/returnContext";
import { SocialEmptyState, socialPrimaryAction, socialSheetClassName } from "@/components/social/_shared";
import { cn } from "@/lib/utils";

interface Props {
  mode?: "direct" | "circle";
  circle?: { id: string; memberIds: string[] };
  open: boolean;
  onOpenChange: (v: boolean) => void;
  returnFocusRef: RefObject<HTMLButtonElement>;
}

const initials = (n: string | null) =>
  (n || "U")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

export function MessageFriendPickerSheet({ open, onOpenChange, returnFocusRef, mode = "direct", circle }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const cache = useQueryClient();
  const { toast } = useToast();
  const { friends, loading, error, refetch, currentUserId } = useFriends({ enabled: open });
  const { startConversation } = useDirectMessages();
  const [multi, setMulti] = useState(false);
  const [name, setName] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const isCircle = !!circle || multi || mode === "circle";
  const inviteAfterCreate = !circle && selected.length < 2;
  const capacity = 32 - (circle?.memberIds.length ?? 1);
  const [query, setQuery] = useState("");
  const [opening, setOpening] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const busy = useRef(false);
  const active = useRef(open);
  active.current = open;
  const requestVersion = useRef(0);
  useEffect(() => {
    if (!open) {
      requestVersion.current++;
    } else {
      setMulti(false);
      setName("");
      setQuery("");
      setSelected([]);
      setFailure("");
    }
  }, [open, currentUserId]);
  useEffect(
    () => () => {
      active.current = false;
      requestVersion.current++;
    },
    []
  );

  const available = useMemo(() => friends.filter(f => !circle?.memberIds.includes(f.profile.id)), [friends, circle]);
  const filtered = useMemo(() => available.filter(f => matchesFriend(f.profile, query)), [available, query]);
  const chosen = available.filter(f => selected.includes(f.profile.id));
  const valid = chosen.length === selected.length && chosen.length <= capacity &&
    (circle ? chosen.length > 0 : !!name.trim()) && (!chosen.length || (!loading && !error));
  const toggle = (id: string) => {
    if (busy.current) return;
    setFailure("");
    setSelected(ids => ids.includes(id) ? ids.filter(value => value !== id)
      : ids.length < capacity ? [...ids, id] : ids);
  };

  const saveCircle = async () => {
    if (!valid || !currentUserId || busy.current) return;
    busy.current = true;
    setSaving(true);
    setFailure("");
    const version = ++requestVersion.current;
    const ids = chosen.map(f => f.profile.id);
    try {
      let id = circle?.id;
      if (circle) {
        const result = await withAuthDeadline(signal => supabase.rpc("add_circle_friends", {
          p_group_id: circle.id, p_friend_ids: ids,
        }).abortSignal(signal));
        if (result.error) throw result.error;
      } else {
        const result = await withAuthDeadline(signal => supabase.rpc("create_friend_circle", {
          p_name: name.trim(), p_friend_ids: ids,
        }).abortSignal(signal));
        if (result.error || !result.data) throw result.error;
        id = result.data;
      }
      void cache.invalidateQueries({ queryKey: ["group-members", id] });
      void cache.invalidateQueries({ queryKey: ["group-detail", id] });
      if (!active.current || version !== requestVersion.current) return;
      onOpenChange(false);
      if (circle) toast({ title: ids.length === 1 ? "Friend added" : "Friends added" });
      else navigate(`/player/messages/circle/${id}`, {
        state: {
          ...returnContextState(location, location.pathname.startsWith("/player/friends") ? "Friends" : "Chats"),
          inviteOnArrival: inviteAfterCreate,
        },
      });
    } catch (cause) {
      if (!active.current || version !== requestVersion.current) return;
      setFailure(cause && typeof cause === "object" && "code" in cause && cause.code === "42501"
        ? "Some players can’t join this chat. Check your selection and try again."
        : "Couldn’t confirm this change. Check your circles before trying again.");
    } finally {
      busy.current = false;
      setSaving(false);
      void cache.invalidateQueries({ queryKey: ["group-inbox", currentUserId] });
    }
  };

  const handleSelect = async (userId: string) => {
    if (isCircle) return toggle(userId);
    if (busy.current) return;
    busy.current = true;
    const version = ++requestVersion.current;
    setOpening(userId);
    try {
      const convoId = await startConversation(userId);
      if (convoId && active.current && version === requestVersion.current) {
        onOpenChange(false);
        navigate(`/player/messages/${convoId}`, { state: returnContextState(location, "Chats") });
      }
    } finally {
      busy.current = false;
      setOpening(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={next => { if (!saving) onOpenChange(next); }}>
      <SheetContent
        side="bottom"
        hideCloseButton={saving}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          headingRef.current?.focus({ preventScroll: true });
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (!active.current) {
            setQuery("");
            returnFocusRef.current?.focus({ preventScroll: true });
          }
        }}
        className={cn(socialSheetClassName, "h-[85dvh]")}
      >
        <div className="max-h-[min(50dvh,23rem)] shrink-0 overflow-y-auto overscroll-contain border-b border-border/60 bg-[linear-gradient(135deg,hsl(var(--primary)/0.13),transparent_64%)]">
          <SheetHeader className="space-y-1 px-4 pb-4 pr-16 pt-5 text-left sm:px-5">
            <SheetTitle ref={headingRef} tabIndex={-1} className="font-display text-2xl font-semibold tracking-tight focus:outline-none">{circle ? "Add friends" : isCircle ? "New circle" : "New message"}</SheetTitle>
            <SheetDescription>{circle ? "New players can see earlier messages." : isCircle
              ? "Name your group chat. Pick friends now or invite anyone with a link or QR code." : "Choose a friend to open your conversation."}</SheetDescription>
          </SheetHeader>
          <div className="space-y-2 px-4 pb-3 sm:px-5">
            {!isCircle && <Button variant="outline" className="min-h-11 w-full justify-start gap-2 rounded-xl"
              disabled={!!opening} onClick={() => { setMulti(true); setQuery(""); }}>
              <MessagesSquare className="h-4 w-4" aria-hidden />New group chat
            </Button>}
            {isCircle && !circle && <label className="block space-y-1 text-sm font-semibold">
              <span>Circle name</span>
              <Input value={name} onChange={e => setName(e.target.value)} disabled={saving}
                className="h-11 rounded-xl bg-background/70 text-base font-normal" autoComplete="off" maxLength={50} placeholder="Friday doubles" />
            </label>}
            {isCircle && !!chosen.length && <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain" aria-label="Selected friends">
              {chosen.map(({ profile }) => (
                <button type="button" key={profile.id} onClick={() => toggle(profile.id)} disabled={saving}
                  aria-label={`Deselect ${friendName(profile)}`}
                  className="pulse-press inline-flex min-h-11 max-w-40 shrink-0 items-center gap-1 rounded-full bg-primary/20 px-3 text-sm font-medium">
                  <span className="truncate">{friendName(profile)}</span><X className="h-3.5 w-3.5 shrink-0" aria-hidden />
                </button>
              ))}
            </div>}
            {(!isCircle || circle || available.length > 0 || query) && <SearchField
              placeholder={isCircle ? "Search friends" : "Name or @handle"}
              value={query}
              onValueChange={setQuery}
              className="h-12 rounded-xl border-border/70 bg-background/60 text-base shadow-none"
              aria-label="Search your friends"
            />}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4">
          {loading ? (
            <div role="status" aria-label="Loading friends" className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />
            </div>
          ) : error ? (
            <div role="alert" className="space-y-3 p-4 text-center text-sm">
              <p>{error}</p>
              <Button variant="outline" onClick={() => void refetch()}>
                Retry
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            isCircle && !circle && !available.length ? (
              <SocialEmptyState icon={QrCode} title="Bring your crew together"
                description="Create your circle and share the invite. Players can join even if you’re not friends yet." />
            ) : <SocialEmptyState
              icon={available.length === 0 ? MessageCircle : Search}
              title={available.length === 0 ? (circle ? "No more friends to add" : "No friends yet") : "No matching friends"}
              description={available.length === 0 ? "Find players to add to your friends." : "Try a different name or handle."}
              action={available.length === 0 ? (
                <Button
                  className={cn(socialPrimaryAction, "h-11 gap-2 rounded-xl")}
                  onClick={() => {
                    onOpenChange(false);
                    navigate("/player/friends?connect=1");
                  }}
                >
                  <UserPlus className="h-4 w-4" aria-hidden />
                  Find players
                </Button>
              ) : <Button variant="outline" className="h-11 rounded-xl" onClick={() => setQuery("")}>Show all friends</Button>}
            />
          ) : (
            <ul className="space-y-0.5">
              {filtered.map((f) => {
                const name = friendName(f.profile);
                const checked = chosen.includes(f);
                return (
                  <li key={f.id}>
                    <button
                      onClick={() => handleSelect(f.profile.id)}
                      disabled={!!opening || saving || (isCircle && !checked && chosen.length >= capacity)}
                      aria-label={isCircle ? name : `Message ${name}`}
                      aria-pressed={isCircle ? checked : undefined}
                      data-chat={isCircle ? "circle" : "direct"}
                      className="pulse-press flex min-h-16 w-full items-center gap-3 rounded-2xl border border-transparent px-3 py-2.5 text-left hover:border-border/60 hover:bg-background/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60"
                    >
                      <Avatar className="h-10 w-10 ring-1 ring-border/60">
                        <AvatarImage src={f.profile.avatar_url || undefined} />
                        <AvatarFallback className="bg-primary/15 font-display text-xs font-semibold text-foreground">{initials(name)}</AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <p className="truncate text-sm font-semibold tracking-tight">
                          {name}
                        </p>
                        {(f.profile.handle || f.profile.current_rating != null) && (
                          <p className="truncate text-xs text-muted-foreground">
                            {f.profile.handle ? `@${f.profile.handle}` : `${Number(f.profile.current_rating).toFixed(2)} rating`}
                          </p>
                        )}
                      </div>
                      {isCircle ? (
                        <span aria-hidden className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full border border-muted-foreground/50",
                          checked && "border-transparent bg-primary text-primary-foreground")}>
                          {checked && <Check className="h-4 w-4 motion-safe:animate-in motion-safe:zoom-in-50" />}
                        </span>
                      ) : opening === f.profile.id ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground motion-reduce:animate-none" aria-hidden />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        {isCircle && <div className="max-h-[28dvh] shrink-0 space-y-2 overflow-y-auto border-t bg-card px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <Button disabled={!valid || saving || !currentUserId} onClick={() => void saveCircle()} className="play-action min-h-12 w-full gap-2 rounded-full">
            {saving ? <Loader2 aria-hidden className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : inviteAfterCreate ? <QrCode aria-hidden className="h-4 w-4" /> : <MessagesSquare aria-hidden className="h-4 w-4" />}
            {circle ? "Add friends" : inviteAfterCreate ? "Create & invite" : "Start group chat"}
            {chosen.length > 0 && <span className="rounded-full bg-black/10 px-2 py-0.5 text-xs tabular-nums">{chosen.length}/{capacity}</span>}
          </Button>
        </div>}
      </SheetContent>
    </Sheet>
  );
}
