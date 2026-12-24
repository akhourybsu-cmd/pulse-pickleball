import { useRef, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { isVenueCommunitiesEnabled } from "@/lib/venues/featureFlag";
import { Clock3, Users, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { GroupCard } from "@/components/community/GroupCard";
import { ReorderableGroupList } from "@/components/community/ReorderableGroupList";
import { CreateGroupDialog } from "@/components/community/CreateGroupDialog";
import { JoinGroupDialog } from "@/components/community/JoinGroupDialog";
import { VenueCommunityPrompt } from "@/components/community/VenueCommunityPrompt";
import { CommunitySearchControls } from "@/components/community/CommunitySearchControls";
import { SocialEmptyState } from "@/components/social/_shared";
import { JoinCreateActions, PlayerPageHeader } from "@/components/layout/PlayerPageHeader";
import { PlayerSegmentedControl } from "@/components/layout/PlayerSegmentedControl";
import { useGroups } from "@/hooks/useGroups";
import { useAuthState } from "@/hooks/useAuthState";
import { useCommunityDiscovery } from "@/hooks/useCommunityDiscovery";
import { useDebounce } from "@/hooks/useDebounce";
import { communityPath } from "@/lib/communityShare";
import { returnContextState } from "@/lib/navigation/returnContext";
import type { CommunityJoinRequest } from "@/lib/community/membership";
import {
  matchesCommunity,
  nearbyCommunities,
  type CommunityArea,
} from "@/lib/community/discovery";
export default function Community() {
  const {
    myGroups,
    loading,
    error,
    refetch,
    createGroup,
    joinGroupByCode,
    joinPublicGroup,
    joinRequests = [],
    joinRequestsError,
    refetchJoinRequests,
    withdrawJoinRequest,
  } = useGroups({ includePublic: false, includeRequests: true });
  const { user, profile } = useAuthState();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "explore" ? "explore" : "mine";
  const returnState = returnContextState(location, view === "explore" ? "Discover" : "My communities");
  const search = params.get("q") || "";
  const debounced = useDebounce(search, 250);
  const page = Math.max(
    0,
    Math.min(416, Math.floor(Number(params.get("page"))) || 0),
  );
  const savedArea = { city: profile?.town || "", state: profile?.state || "" };
  const area = params.has("area")
    ? { city: params.get("city") || "", state: params.get("state") || "" }
    : savedArea;
  const discovery = useCommunityDiscovery(
    debounced,
    page,
    area,
    view === "explore",
  );
  const [createOpen, setCreateOpen] = useState(false),
    [joinOpen, setJoinOpen] = useState(false),
    [joining, setJoining] = useState<string | null>(null),
    [withdrawing, setWithdrawing] = useState<string | null>(null);
  const joinLock = useRef(false);
  const change = (values: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    setParams(next, { replace: true, state: { preserveScroll: true } });
  };
  const changeArea = (value: CommunityArea | null) =>
    change({
      area: value ? "custom" : null,
      city: value?.city || null,
      state: value?.state || null,
      page: null,
    });
  const mine = nearbyCommunities(
    myGroups.filter((group) => matchesCommunity(group, search)),
    area,
  );
  const busy = search !== debounced || discovery.isFetching;
  const join = async (id: string) => {
    if (joinLock.current) return;
    joinLock.current = true;
    setJoining(id);
    try {
      await joinPublicGroup(id);
    } finally {
      joinLock.current = false;
      setJoining(null);
    }
  };
  const open = (id: string) => navigate(communityPath(id), {
    state: returnContextState(location, view === "explore" ? "Discover" : "My communities"),
  });
  const withdraw = async (request: CommunityJoinRequest) => {
    setWithdrawing(request.id);
    try {
      await withdrawJoinRequest(request);
    } finally {
      setWithdrawing(null);
    }
  };
  return (
    <div className="player-page min-h-[calc(100dvh-120px)]">
      <PlayerPageHeader
        title="Communities"
        icon={Users}
        action={
          <JoinCreateActions
            onJoin={() => setJoinOpen(true)}
            onCreate={() => setCreateOpen(true)}
            createLabel="Create community"
          />
        }
      />
      <PlayerSegmentedControl
        value={view}
        onValueChange={(value) => change({ view: value === "mine" ? null : value, page: null })}
        options={[
          { value: "mine", label: "Joined", icon: Users, count: myGroups.length },
          { value: "explore", label: "Discover", icon: Compass },
        ]}
        ariaLabel="Community views"
        className="sm:max-w-sm"
      >
        {view === "mine" && (joinRequests.length > 0 || joinRequestsError) && (
          <section aria-labelledby="community-requests-title" className="mb-4 overflow-hidden rounded-2xl border border-border/75 bg-card">
            <h2 id="community-requests-title" className="flex items-center gap-2 bg-[#477c53]/10 px-3.5 py-2.5 text-sm font-semibold sm:px-4">
              <Clock3 className="h-4 w-4 text-emerald-800 dark:text-emerald-300" aria-hidden />
              Join requests
            </h2>
            {joinRequestsError ? (
              <div role="alert" className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                <p>Couldn’t load your join requests.</p>
                <Button variant="outline" onClick={() => void refetchJoinRequests()}>Try again</Button>
              </div>
            ) : (
              <ul className="divide-y divide-border/70">
                {joinRequests.map((request) => (
                  <li key={request.id} className="flex items-center justify-between gap-2.5 px-3.5 py-2 sm:px-4">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold [overflow-wrap:anywhere]">{request.name}</p>
                      <p className="text-xs text-muted-foreground">Waiting for organizer approval</p>
                    </div>
                    <Button type="button" variant="ghost" aria-label={`Withdraw request for ${request.name}`}
                      className="min-h-11 shrink-0 px-2.5" onClick={() => void withdraw(request)} disabled={!!withdrawing}>
                      {withdrawing === request.id ? "Withdrawing…" : "Withdraw"}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
        <CommunitySearchControls
          search={search}
          onSearch={(value) => change({ q: value, page: null })}
          area={area}
          onArea={changeArea}
          savedArea={savedArea}
        />
        {view === "mine" ? (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold tracking-tight">Your communities</h2>
              {search && (
                <Button
                  variant="link"
                  onClick={() => change({ view: "explore", page: null })}
                >
                  Search all communities →
                </Button>
              )}
            </div>
            {loading ? (
              <CommunitySkeleton />
            ) : error ? (
              <LoadError onRetry={() => void refetch()} />
            ) : mine.length ? (
              <ReorderableGroupList groups={mine} returnState={returnState} />
            ) : (
              <SocialEmptyState
                icon={Users}
                title={
                  search ? "No joined communities match" : "Find your community"
                }
                description={
                  search
                    ? "Try another name or search all public communities."
                    : "Discover a player community or join one with an invite code."
                }
                action={
                  <Button
                    onClick={() => change({ view: "explore", page: null })}
                  >
                    Explore communities
                  </Button>
                }
              />
            )}
          </>
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold tracking-tight">
                {search ? "Search results" : "Discover communities"}
              </h2>
              <p className="text-xs text-muted-foreground" role="status">
                {busy
                  ? "Finding communities…"
                  : area.state
                    ? "Your town and state first"
                    : "All areas"}
              </p>
            </div>
            {discovery.isLoading || search !== debounced ? (
              <CommunitySkeleton />
            ) : discovery.isError ? (
              <LoadError onRetry={() => void discovery.refetch()} />
            ) : discovery.data?.items.length ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {discovery.data.items.map((group) => {
                  const member = myGroups.find((item) => item.id === group.id);
                  const requestPending = joinRequests.some((request) => request.group_id === group.id);
                  return (
                    <GroupCard
                      key={group.id}
                      group={{
                        ...group,
                        membership: member?.membership,
                        unread_count: member?.unread_count ?? 0,
                      }}
                      showJoinButton={!member}
                      requestPending={requestPending}
                      onJoin={join}
                      isJoining={joining === group.id}
                      joinDisabled={!!joining}
                      returnState={returnState}
                    />
                  );
                })}
              </div>
            ) : (
              <SocialEmptyState
                icon={Compass}
                title="No communities found"
                description="Try another name, town, or state."
                action={
                  search ? (
                    <Button
                      variant="outline"
                      onClick={() => change({ q: null, page: null })}
                    >
                      Clear search
                    </Button>
                  ) : undefined
                }
              />
            )}
            {!discovery.isError && (page > 0 || discovery.data?.has_more) && (
              <nav
                aria-label="Community result pages"
                className="mt-5 flex items-center justify-between gap-3"
              >
                <Button
                  variant="outline"
                  disabled={page === 0 || busy}
                  onClick={() =>
                    change({ page: page === 1 ? null : String(page - 1) })
                  }
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {page + 1}
                </span>
                <Button
                  variant="outline"
                  disabled={!discovery.data?.has_more || busy}
                  onClick={() => change({ page: String(page + 1) })}
                >
                  Next
                </Button>
              </nav>
            )}
          </>
        )}
        {isVenueCommunitiesEnabled() && user && (
          <VenueCommunityPrompt key={user.id} userId={user.id} />
        )}
      </PlayerSegmentedControl>
      <CreateGroupDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={createGroup}
        onCreated={(group) => open(group.id)}
        onRequestVenue={() => navigate("/player/venue-requests?new=1")}
      />
      <JoinGroupDialog
        open={joinOpen}
        onOpenChange={setJoinOpen}
        onJoin={joinGroupByCode}
        onJoined={(result) => {
          if (result.status === "pending") change({ view: null, page: null });
          else open(result.group_id);
        }}
      />
    </div>
  );
}
function CommunitySkeleton() {
  return (
    <div
      className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"
      aria-label="Loading communities"
    >
      {[1, 2, 3, 4, 5, 6].map((n) => (
        <Skeleton key={n} className="h-40 rounded-2xl" />
      ))}
    </div>
  );
}
function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3 rounded-2xl border p-6">
      <p>Communities couldn’t load. Please try again.</p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
