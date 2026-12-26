import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  QrCode,
  MessageCircle,
  UserMinus,
  Check,
  X,
  UserPlus,
  Users,
  AlertCircle,
  Compass,
  MoreHorizontal,
  User,
  Loader2,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PlayerTabList } from "@/components/layout/PlayerSegmentedControl";
import { Skeleton } from "@/components/ui/skeleton";
import { SearchField } from "@/components/ui/search-field";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useFriends } from "@/hooks/useFriends";
import { useFriendsPresence } from "@/hooks/useFriendsPresence";
import { useFriendSuggestions } from "@/hooks/useFriendSuggestions";
import { useDirectMessages } from "@/hooks/useDirectMessages";
import { ConnectSheet, type ConnectStart } from "@/components/community/ConnectSheet";
import { PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { SocialEmptyState, socialPrimaryAction } from "@/components/social/_shared";
import {
  friendName,
  matchesFriend,
  type FriendProfile,
} from "@/lib/social/friends";
import { cn } from "@/lib/utils";
import { returnContextState } from "@/lib/navigation/returnContext";

const VALID_TABS = ["friends", "requests", "suggestions"] as const;
type FriendsTab = (typeof VALID_TABS)[number];
const PAGE_SIZE = 24;
const grid = "grid min-w-0 grid-cols-1 divide-y divide-border/60 md:grid-cols-2 md:gap-3 md:divide-y-0 xl:grid-cols-3";
const card =
  "min-w-0 py-3 motion-safe:transition-colors focus-within:bg-muted/45 hover:bg-muted/45 md:rounded-2xl md:border md:border-border/65 md:bg-card md:p-4";

export default function Friends({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const back = useReturnNavigation('/player/social', 'Social');
  const [searchParams, setSearchParams] = useSearchParams();
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectStart, setConnectStart] = useState<ConnectStart>("search");
  const findButtonRef = useRef<HTMLButtonElement>(null);
  const codeButtonRef = useRef<HTMLButtonElement>(null);
  const openConnect = (source: ConnectStart) => {
    setConnectStart(source);
    setConnectOpen(true);
  };
  const friendQuery = searchParams.get("q") ?? "";
  const onlineOnly = searchParams.get("online") === "1";
  const requestedShown = Number(searchParams.get("shown"));
  const friendsShown = Number.isSafeInteger(requestedShown) && requestedShown >= PAGE_SIZE
    ? requestedShown
    : PAGE_SIZE;
  const [removeTarget, setRemoveTarget] = useState<{
    id: string;
    userId: string;
    name: string;
  } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const openingRef = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const tabParam = searchParams.get("tab") as FriendsTab | null;
  const activeTab =
    tabParam && VALID_TABS.includes(tabParam) ? tabParam : "friends";
  const setActiveTab = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === "friends") next.delete("tab");
    else next.set("tab", value);
    setSearchParams(next, { replace: true });
  };
  const setFriendFilters = (query: string, online: boolean) => {
    const next = new URLSearchParams(searchParams);
    if (query) next.set("q", query);
    else next.delete("q");
    if (online) next.set("online", "1");
    else next.delete("online");
    next.delete("shown");
    setSearchParams(next, { replace: true, state: { preserveScroll: true } });
  };
  const showMoreFriends = () => {
    const next = new URLSearchParams(searchParams);
    next.set("shown", String(friendsShown + PAGE_SIZE));
    setSearchParams(next, { replace: true, state: { preserveScroll: true } });
  };
  useEffect(() => {
    const connect = searchParams.get("connect");
    if (connect !== "1" && connect !== "recent") return;
    openConnect(connect === "recent" ? "recent" : "search");
    const next = new URLSearchParams(searchParams);
    next.delete("connect");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  const {
    friends,
    pendingRequests,
    sentRequests,
    loading,
    error,
    isPending,
    acceptRequest,
    declineRequest,
    cancelRequest,
    removeFriend,
    sendFriendRequest,
    getFriendshipStatus,
    refetch,
  } = useFriends();
  const {
    suggestions,
    loading: suggestionsLoading,
    error: suggestionsError,
    refetch: refetchSuggestions,
    dismissSuggestion,
  } = useFriendSuggestions(activeTab === "suggestions");
  const { startConversation } = useDirectMessages();
  const presenceIds = useMemo(
    () => friends.map((friend) => friend.profile.id),
    [friends]
  );
  const { onlineFriends, isConnected } = useFriendsPresence(presenceIds);
  // Names stay in a predictable order while presence changes in the background.
  const visibleFriends = useMemo(
    () =>
      friends.filter(
        (friend) =>
          matchesFriend(friend.profile, friendQuery) &&
          (!onlineOnly || onlineFriends.has(friend.profile.id))
      ),
    [friends, friendQuery, onlineOnly, onlineFriends]
  );
  const availableSuggestions = suggestions.filter(
    (person) => getFriendshipStatus(person.id) === "none"
  );
  const openDM = async (userId: string) => {
    if (openingRef.current) return;
    openingRef.current = true;
    setOpening(userId);
    try {
      const id = await startConversation(userId);
      if (id && mounted.current) {
        navigate(`/player/messages/${id}`, { state: returnContextState(location, "Friends") });
      }
    } finally {
      openingRef.current = false;
      if (mounted.current) setOpening(null);
    }
  };

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col",
        !embedded && "player-page min-h-[calc(100dvh-120px)]"
      )}
    >
      {!embedded && (
        <PlayerPageHeader
          icon={Users}
          title="Friends"
          action={
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 rounded-xl"
              onClick={back.goBack}
              aria-label={`Back to ${back.label}`}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
          }
        />
      )}
      <ConnectSheet
        key={connectStart}
        initialSource={connectStart}
        open={connectOpen}
        onOpenChange={setConnectOpen}
        returnFocusRef={connectStart === "code" ? codeButtonRef : findButtonRef}
      />
      <Tabs
        value={activeTab}
        onValueChange={setActiveTab}
        className="play-controls min-w-0"
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="sr-only font-display text-xl font-bold tracking-tight sm:not-sr-only">Your friends</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm font-medium text-muted-foreground">
              {loading ? "Loading friends…" : error && !friends.length ? "Friends unavailable" : `${friends.length} ${friends.length === 1 ? "friend" : "friends"}`}
              {isConnected && onlineFriends.size > 0 && (
                <span className="inline-flex items-center gap-1.5 text-emerald-800 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  {onlineFriends.size} online
                </span>
              )}
            </p>
          </div>
          <div className="flex w-full gap-2 sm:w-auto">
            <Button
              ref={findButtonRef}
              className="play-action min-h-11 min-w-0 flex-1 gap-2 whitespace-normal rounded-full px-3 text-sm"
              onClick={() => openConnect("search")}
            >
              <UserPlus className="h-4 w-4" aria-hidden />
              Find players
            </Button>
            <Button
              ref={codeButtonRef}
              variant="outline"
              className="min-h-11 gap-2 rounded-full bg-card px-4 text-sm"
              onClick={() => openConnect("code")}
            >
              <QrCode className="h-4 w-4" aria-hidden />
              My code
            </Button>
          </div>
        </div>
        <PlayerTabList
          ariaLabel="Friends and requests" value={activeTab} className="sm:max-w-lg"
          options={[
            { value: "friends", label: "All friends" },
            { value: "requests", label: "Requests", count: pendingRequests.length, accentCount: true },
            { value: "suggestions", label: "Discover" },
          ]}
        />
        {error && (
          <div className="pt-4">
            <LoadError message={error} retry={() => void refetch()} />
          </div>
        )}
        <TabsContent
          value="friends"
          className="pulse-panel-in m-0 space-y-4 py-4 sm:py-5"
        >
          {loading ? (
            <FriendsSkeleton />
          ) : error && !friends.length ? null : !friends.length ? (
            <EmptyState
              title="No friends yet"
              description="Use Find players to look up a name or handle and send a friend request."
            />
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="min-w-0 flex-1 basis-36 sm:max-w-lg">
                  <SearchField
                    value={friendQuery}
                    onValueChange={(query) => setFriendFilters(query, onlineOnly)}
                    placeholder="Search friends"
                    aria-label="Search your friends"
                    className="h-11 rounded-full border-transparent bg-muted/75 text-base shadow-none sm:text-sm"
                  />
                </div>
                <Button
                  variant={onlineOnly ? "secondary" : "outline"}
                  onClick={() => setFriendFilters(friendQuery, !onlineOnly)}
                  aria-pressed={onlineOnly}
                  className={cn("h-11 rounded-xl", onlineOnly && "border border-primary/40 bg-primary/15 text-foreground hover:bg-primary/25")}
                >
                  <span
                    className={cn(
                      "mr-2 h-2 w-2 rounded-full",
                      isConnected ? "bg-emerald-500" : "bg-muted-foreground"
                    )}
                  />
                  Online{isConnected ? ` (${onlineFriends.size})` : ""}
                </Button>
              </div>
              {onlineOnly && !isConnected ? (
                <EmptyState
                  title="Reconnecting to live status"
                  description="Your friends list is still available. Live status will return when your connection recovers."
                  action={
                    <Button
                      variant="outline"
                      className="h-11 rounded-xl"
                      onClick={() => setFriendFilters(friendQuery, false)}
                    >
                      Show all friends
                    </Button>
                  }
                />
              ) : !visibleFriends.length ? (
                <EmptyState
                  title={
                    friendQuery
                      ? "No matching friends"
                      : "No friends online right now"
                  }
                  description={
                    friendQuery
                      ? "Try another name or handle."
                      : "You can still send a message. They’ll see it when they return."
                  }
                  action={
                    <Button
                      variant="outline"
                      className="h-11 rounded-xl"
                    onClick={() => setFriendFilters("", false)}
                    >
                      Show all friends
                    </Button>
                  }
                />
              ) : (
                <>
                  <div className={grid}>
                    {visibleFriends.slice(0, friendsShown).map((friend) => {
                      const name = friendName(friend.profile);
                      const online = onlineFriends.has(friend.profile.id);
                      return (
                        <div
                          key={friend.id}
                          className={cn(card, "flex items-center gap-3")}
                        >
                          <PersonLink
                            profile={friend.profile}
                            online={online}
                            meta={
                              friend.profile.handle
                                ? `@${friend.profile.handle}`
                                : online
                                ? "Online now"
                                : friend.profile.current_rating != null
                                ? `${friend.profile.current_rating.toFixed(
                                    2
                                  )} rating`
                                : "View profile"
                            }
                          />
                          <Button
                            variant="outline"
                            className="h-11 w-11 shrink-0 gap-1.5 rounded-xl border-primary/30 bg-primary/10 p-0 hover:bg-primary/20 hover:text-foreground sm:w-auto sm:px-2.5"
                            disabled={!!opening || isPending(friend.profile.id)}
                            onClick={() => void openDM(friend.profile.id)}
                            aria-label={`Message ${name}`}
                          >
                            {opening === friend.profile.id ? (
                              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
                            ) : (
                              <MessageCircle className="h-4 w-4" aria-hidden />
                            )}
                            <span className="hidden text-xs sm:inline">Message</span>
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="-ml-2 h-11 w-11 shrink-0 rounded-xl text-muted-foreground"
                                aria-label={`More actions for ${name}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="w-48 rounded-xl p-1.5"
                            >
                              <DropdownMenuItem
                                className="min-h-11 rounded-lg"
                                onClick={() =>
                                  navigate(`/profile/${friend.profile.id}`)
                                }
                              >
                                <User className="mr-2 h-4 w-4" />
                                View profile
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="min-h-11 rounded-lg text-destructive focus:text-destructive"
                                disabled={isPending(friend.profile.id)}
                                onClick={() =>
                                  setRemoveTarget({
                                    id: friend.id,
                                    userId: friend.profile.id,
                                    name,
                                  })
                                }
                              >
                                <UserMinus className="mr-2 h-4 w-4" />
                                Remove friend
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      );
                    })}
                  </div>
                  {visibleFriends.length > friendsShown && (
                    <Button
                      variant="outline"
                      className="h-11 w-full rounded-xl"
                      onClick={showMoreFriends}
                    >
                      Show more · {visibleFriends.length - friendsShown}{" "}
                      remaining
                    </Button>
                  )}
                </>
              )}
            </>
          )}
        </TabsContent>
        <TabsContent
          value="requests"
          className="pulse-panel-in m-0 space-y-6 py-4 sm:py-5"
        >
          {loading ? (
            <FriendsSkeleton />
          ) : error &&
            !pendingRequests.length &&
            !sentRequests.length ? null : (
            <>
              <section className="space-y-3">
                <SectionTitle title="Received" count={pendingRequests.length} />
                {!pendingRequests.length ? (
                  <p className="rounded-xl bg-muted/30 px-4 py-5 text-sm text-muted-foreground">
                    No incoming requests.
                  </p>
                ) : (
                  <div className={grid}>
                    {pendingRequests.map((request) => (
                      <div key={request.id} className={card}>
                        <PersonLink
                          profile={request.profile}
                          meta={`Wants to connect · ${requestDate(
                            request.created_at
                          )}`}
                        />
                        <div className="mt-3 flex gap-2">
                          <Button
                            className={cn(socialPrimaryAction, "h-11 flex-1 rounded-xl")}
                            disabled={isPending(request.profile.id)}
                            aria-label={`Accept request from ${friendName(request.profile)}`}
                            onClick={() => void acceptRequest(request.id)}
                          >
                            <Check className="mr-1.5 h-4 w-4" />
                            Accept
                          </Button>
                          <Button
                            variant="outline"
                            className="h-11 flex-1 rounded-xl"
                            disabled={isPending(request.profile.id)}
                            aria-label={`Decline request from ${friendName(request.profile)}`}
                            onClick={() => void declineRequest(request.id)}
                          >
                            Decline
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <section className="space-y-3">
                <SectionTitle title="Sent" count={sentRequests.length} />
                {!sentRequests.length ? (
                  <p className="text-sm text-muted-foreground">
                    No requests waiting for a reply.
                  </p>
                ) : (
                  <div className={grid}>
                    {sentRequests.map((request) => (
                      <div
                        key={request.id}
                        className={cn(card, "flex items-center gap-3")}
                      >
                        <PersonLink
                          profile={request.profile}
                          meta={`Request sent · ${requestDate(
                            request.created_at
                          )}`}
                        />
                        <Button
                          variant="ghost"
                          className="h-11 shrink-0 rounded-xl text-muted-foreground"
                          aria-label={`Cancel request to ${friendName(request.profile)}`}
                          disabled={
                            isPending(request.profile.id) ||
                            request.id.startsWith("optimistic:")
                          }
                          onClick={() => void cancelRequest(request.id)}
                        >
                          {isPending(request.profile.id) ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            "Cancel"
                          )}
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </TabsContent>
        <TabsContent
          value="suggestions"
          className="pulse-panel-in m-0 space-y-4 py-4 sm:py-5"
        >
          <SectionTitle
            title="People you may know"
            description="Familiar faces from your matches, groups, and events."
          />
          {suggestionsLoading ? (
            <FriendsSkeleton />
          ) : suggestionsError ? (
            <LoadError
              message={suggestionsError}
              retry={() => void refetchSuggestions()}
            />
          ) : !availableSuggestions.length ? (
            <EmptyState
              icon={Compass}
              title="No suggestions yet"
              description="Players from your matches and groups will appear here. Use Find players to look up someone specific."
            />
          ) : (
            <div className={grid}>
              {availableSuggestions.map((person) => (
                <div key={person.id} className={card}>
                  <div className="flex items-center gap-2">
                    <PersonLink
                      profile={{ ...person, gender: null }}
                      meta={
                        person.reason ||
                        (person.handle
                          ? `@${person.handle}`
                          : "From your community")
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 rounded-xl text-muted-foreground"
                      disabled={isPending(person.id)}
                      onClick={() => dismissSuggestion(person.id)}
                      aria-label={`Hide suggestion for ${friendName(person)}`}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                  <Button
                    variant="outline"
                    className="mt-3 h-11 w-full rounded-xl border-primary/30 bg-primary/10 hover:bg-primary/20 hover:text-foreground"
                    disabled={isPending(person.id) || loading || !!error}
                    aria-label={`Add ${friendName(person)} as a friend`}
                    onClick={() =>
                      void sendFriendRequest(person.id, {
                        ...person,
                        gender: null,
                      })
                    }
                  >
                    <UserPlus className="mr-2 h-4 w-4" />
                    Add friend
                  </Button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
      <AlertDialog
        open={!!removeTarget}
        onOpenChange={(open) => {
          if (!open && !isPending(removeTarget?.userId ?? ""))
            setRemoveTarget(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removeTarget?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Your message history and shared groups stay. You’ll need to
              reconnect before sending new direct messages.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isPending(removeTarget?.userId ?? "")}>
              Keep friend
            </AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isPending(removeTarget?.userId ?? "")}
              onClick={async (event) => {
                event.preventDefault();
                if (removeTarget && (await removeFriend(removeTarget.id)))
                  setRemoveTarget(null);
              }}
            >
              {isPending(removeTarget?.userId ?? "")
                ? "Removing…"
                : "Remove friend"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function PersonLink({
  profile,
  meta,
  online = false,
}: {
  profile: FriendProfile;
  meta: string;
  online?: boolean;
}) {
  const navigate = useNavigate();
  const name = friendName(profile);
  return (
    <button
      className="group/person flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onClick={() => navigate(`/profile/${profile.id}`)}
      aria-label={`View ${name}'s profile`}
      aria-description={online ? "Online now" : undefined}
    >
      <span className="relative shrink-0">
        <Avatar className="h-11 w-11">
          <AvatarImage src={profile.avatar_url || undefined} />
          <AvatarFallback className="bg-primary/15 font-display text-xs font-semibold text-foreground">
            {name
              .split(/\s+/)
              .map((word) => word[0])
              .join("")
              .slice(0, 2)
              .toUpperCase()}
          </AvatarFallback>
        </Avatar>
        {online && (
          <span
            aria-hidden
            className="absolute bottom-0 right-0 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-background"
          />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold group-hover/person:underline">{name}</span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">{meta}</span>
      </span>
    </button>
  );
}
function SectionTitle({
  title,
  count,
  description,
}: {
  title: string;
  count?: number;
  description?: string;
}) {
  return (
    <div>
      <h3 className="text-sm font-semibold">
        {title}
        {count != null && (
          <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs tabular-nums text-muted-foreground">{count}</span>
        )}
      </h3>
      {description && (
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      )}
    </div>
  );
}
function EmptyState({
  icon = Users,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <SocialEmptyState icon={icon} title={title} description={description} action={action} />
  );
}
function FriendsSkeleton() {
  return (
    <div className={grid} aria-label="Loading connections">
      {[1, 2, 3, 4].map((id) => (
        <Skeleton key={id} className="h-20 rounded-2xl" />
      ))}
    </div>
  );
}
function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 p-3"
    >
      <AlertCircle className="h-4 w-4 shrink-0 text-destructive" />
      <p className="flex-1 text-sm">{message}</p>
      <Button
        variant="ghost"
        className="h-11 shrink-0 rounded-lg"
        onClick={retry}
      >
        Retry
      </Button>
    </div>
  );
}
function requestDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
