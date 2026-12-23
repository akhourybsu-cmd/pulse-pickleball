import { useState, useMemo, useRef, useEffect, type RefObject } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronRight, MessageCircle, Loader2, Search, UserPlus } from "lucide-react";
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

export function MessageFriendPickerSheet({ open, onOpenChange, returnFocusRef }: Props) {
  const navigate = useNavigate();
  const location = useLocation();
  const { friends, loading, error, refetch } = useFriends({ enabled: open });
  const { startConversation } = useDirectMessages();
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
    }
  }, [open]);
  useEffect(
    () => () => {
      active.current = false;
      requestVersion.current++;
    },
    []
  );

  const filtered = useMemo(() => {
    return friends.filter((f) => matchesFriend(f.profile, query));
  }, [friends, query]);

  const handleSelect = async (userId: string) => {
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
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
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
        <div className="shrink-0 border-b border-border/60 bg-[linear-gradient(135deg,hsl(var(--primary)/0.13),transparent_64%)]">
          <SheetHeader className="space-y-1 px-4 pb-4 pr-16 pt-5 text-left sm:px-5">
            <SheetTitle ref={headingRef} tabIndex={-1} className="font-display text-2xl font-semibold tracking-tight focus:outline-none">New message</SheetTitle>
            <SheetDescription>Choose a friend to open your conversation.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-3 sm:px-5">
            <SearchField
              placeholder="Name or @handle"
              value={query}
              onValueChange={setQuery}
              className="h-12 rounded-xl border-border/70 bg-background/60 text-base shadow-none"
              aria-label="Search your friends"
            />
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
            <SocialEmptyState
              icon={friends.length === 0 ? MessageCircle : Search}
              title={friends.length === 0 ? "No friends yet" : "No matching friends"}
              description={friends.length === 0 ? "Add a friend to start a conversation." : "Try a different name or handle."}
              action={friends.length === 0 ? (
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
                return (
                  <li key={f.id}>
                    <button
                      onClick={() => handleSelect(f.profile.id)}
                      disabled={!!opening}
                      aria-label={`Message ${name}`}
                      data-chat="direct"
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
                      {opening === f.profile.id ? (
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
      </SheetContent>
    </Sheet>
  );
}
