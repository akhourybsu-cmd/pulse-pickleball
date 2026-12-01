import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Archive, CalendarDays, ChevronRight, Compass, KeyRound, MapPin, Plus, Search, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { JoinByCodeDialog } from "@/components/leagues/JoinByCodeDialog";
import { CreateLeagueDialog } from "@/components/leagues/CreateLeagueDialog";
import { LeagueBrandMark } from "@/components/leagues/LeagueIdentity";
import { LeaguesExplainer } from "@/components/leagues/LeaguesExplainer";
import { LeagueScope, LeagueTypeChip } from "@/components/leagues/_leagueScope";
import "@/components/leagues/playerLeague.css";
import { SocialEmptyState } from "@/components/social/_shared";
import { VenueCoverImage } from "@/components/venue/VenueCoverImage";
import { useMyLeagues } from "@/hooks/useMyLeagues";
import { useBrowseableLeagues } from "@/hooks/useBrowseableLeagues";
import { useIsMobile } from "@/hooks/use-mobile";
import { supabase } from "@/integrations/supabase/client";
import { leagueBrandStyle } from "@/lib/leagues/branding";
import { leagueInvitePath, playerLeaguePath } from "@/lib/leagues/playerNavigation";
import type { League, LeagueSeason } from "@/lib/leagues/types";
import { returnContextState } from "@/lib/navigation/returnContext";
import { cn } from "@/lib/utils";

type LeagueCard = Pick<League, "name" | "league_type" | "branding" | "location" | "description">;

export default function PlayerLeagues() {
  const navigate = useNavigate();
  const location = useLocation();
  const singleColumn = useIsMobile(1024);
  const [params, setParams] = useSearchParams();
  const latestParams = useRef(params);
  latestParams.current = params;
  const tab = params.get("view") === "discover" ? "discover" : "mine";
  const query = params.get("q") ?? "";
  const term = query.trim().toLocaleLowerCase();
  const showArchived = params.get("archived") === "1";
  const { rows, archivedRows, loading, error, retry } = useMyLeagues();
  const discover = useBrowseableLeagues(tab === "discover");
  const [joinOpen, setJoinOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [prefillCode, setPrefillCode] = useState<string>();

  const editParams = (edit: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(latestParams.current);
    edit(next);
    latestParams.current = next;
    setParams(next, { replace: true, state: { preserveScroll: true } });
  };

  const inviteCode = params.get("join");
  useEffect(() => {
    if (!inviteCode) return;
    setPrefillCode(inviteCode);
    setJoinOpen(true);
    editParams((next) => next.delete("join"));
    // The link can arrive while the League hub is already open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inviteCode]);

  const checkoutStatus = params.get("league_slot");
  const checkoutSession = params.get("session_id");
  useEffect(() => {
    if (!checkoutStatus) return;
    let active = true;
    const finish = async () => {
      if (checkoutStatus === "canceled") {
        toast.info("Purchase canceled.");
      } else if (checkoutStatus === "success" && checkoutSession) {
        try {
          const { data, error } = await supabase.functions.invoke(
            "verify-league-slot-purchase",
            { body: { session_id: checkoutSession } }
          );
          if (!active) return;
          if (error) throw error;
          const result = data as { granted?: number; alreadyFulfilled?: boolean } | null;
          if (!result?.alreadyFulfilled && !(result?.granted && result.granted > 0)) {
            throw new Error("League slot verification is incomplete.");
          }
          toast.success(result.alreadyFulfilled ? "League slot already available." : "League slot unlocked.");
        } catch {
          if (active) toast.error("Couldn't verify your league slot. Reload this page to try again.");
          return;
        }
      }
      if (active) {
        editParams((next) => {
          next.delete("league_slot");
          next.delete("session_id");
        });
      }
    };
    void finish();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutStatus, checkoutSession]);

  const matchesSearch = (league: LeagueCard) =>
    `${league.name} ${league.location ?? ""}`.toLocaleLowerCase().includes(term);
  const visibleRows = rows.filter((row) => matchesSearch(row.league));
  const visibleArchive = archivedRows.filter((row) => matchesSearch(row.league));
  const visiblePublic = discover.leagues.filter(matchesSearch);
  const openLeague = (id: string, seasonId?: string | null) =>
    navigate(playerLeaguePath(id, seasonId), {
      state: returnContextState(location, tab === "discover" ? "Discover" : "My leagues"),
    });
  const changeView = (value: string) => editParams((next) => {
    if (value === "discover") next.set("view", "discover");
    else next.delete("view");
  });

  return (
    <LeagueScope className="league-player">
      <div className="mx-auto max-w-[1280px] px-3 pb-5 pt-3 sm:px-6 lg:px-8 lg:py-7">
        <Tabs value={tab} onValueChange={changeView} className="grid min-w-0 gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-x-6 lg:gap-y-5" orientation={singleColumn ? "horizontal" : "vertical"}>
          <header className="flex items-center gap-3 rounded-2xl border border-border/70 bg-card bg-[linear-gradient(115deg,hsl(var(--primary)/0.15),transparent_55%)] px-3.5 py-3 sm:px-5 lg:col-span-2 lg:rounded-[1.5rem] lg:px-6 lg:py-5">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-primary/25 bg-primary/10 text-foreground lg:h-12 lg:w-12">
              <Trophy className="h-5 w-5" aria-hidden />
            </span>
            <h1 className="font-display text-2xl font-bold tracking-tight lg:text-[34px]">Leagues</h1>
          </header>

          <div className="grid min-w-0 gap-2.5 lg:sticky lg:top-[calc(var(--player-shell-header-height,0px)+1rem)] lg:rounded-[1.25rem] lg:border lg:border-border/70 lg:bg-card lg:p-3">
            <TabsList aria-label="Find leagues" className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-border/70 bg-card p-1 lg:grid-cols-1 lg:border-0 lg:bg-transparent lg:p-0">
              <TabsTrigger value="mine" className="min-h-11 gap-2 rounded-lg px-2 text-sm font-semibold data-[state=active]:bg-primary/15 data-[state=active]:text-foreground data-[state=active]:shadow-none lg:justify-start lg:px-3">
                <Trophy className="h-4 w-4 shrink-0" aria-hidden />
                My leagues
                {!loading && rows.length > 0 && <span className="rounded-full bg-primary/15 px-1.5 text-[11px] tabular-nums lg:ml-auto">{rows.length > 99 ? "99+" : rows.length}</span>}
              </TabsTrigger>
              <TabsTrigger value="discover" className="min-h-11 gap-2 rounded-lg px-2 text-sm font-semibold data-[state=active]:bg-primary/15 data-[state=active]:text-foreground data-[state=active]:shadow-none lg:justify-start lg:px-3">
                <Compass className="h-4 w-4 shrink-0" aria-hidden />
                Discover
              </TabsTrigger>
            </TabsList>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-1 lg:border-t lg:border-border/60 lg:pt-3">
              <Button
                onClick={() => setJoinOpen(true)}
                className="min-h-11 min-w-0 gap-1.5 whitespace-normal rounded-xl px-2 font-semibold shadow-none hover:shadow-none"
              >
                <KeyRound className="h-4 w-4" aria-hidden />
                Join with code
              </Button>
              <Button
                variant="outline"
                onClick={() => setCreateOpen(true)}
                className="min-h-11 min-w-0 gap-1.5 whitespace-normal rounded-xl border-border/70 bg-card px-2 text-foreground shadow-none hover:bg-muted hover:text-foreground"
              >
                <Plus className="h-4 w-4" aria-hidden />
                Create league
              </Button>
            </div>
          </div>

          <div className="min-w-0 space-y-3 lg:space-y-4">
            <div className="flex items-center justify-between gap-3 lg:rounded-[1.25rem] lg:border lg:border-border/70 lg:bg-card lg:px-4 lg:py-3">
              <h2 className="hidden shrink-0 font-display text-lg font-semibold lg:block">{tab === "mine" ? "My leagues" : "Discover leagues"}</h2>
              <SearchField
                aria-label="Search leagues"
                placeholder="Name or location"
                value={query}
                onValueChange={(value) => editParams((next) => {
                  if (value) next.set("q", value);
                  else next.delete("q");
                  if (value.trim() && tab === "mine") next.set("archived", "1");
                })}
                containerClassName="w-full min-w-0 lg:max-w-xs"
                className="h-11 rounded-xl border-border/70 bg-card text-base shadow-none lg:bg-background/65 lg:text-sm"
              />
            </div>

            <TabsContent value="mine" className="m-0 min-w-0 space-y-3 focus-visible:ring-offset-background">
              {error && <LeagueLoadError message="Couldn't load your leagues." retry={() => void retry()} />}
              {loading ? (
                <div role="status" aria-label="Loading your leagues" className="grid gap-3 md:grid-cols-2">
                  {[0, 1].map((key) => <div key={key} aria-hidden className="h-40 rounded-2xl bg-muted/60 motion-safe:animate-pulse" />)}
                </div>
              ) : visibleRows.length > 0 ? (
                <ul className="grid gap-2.5 md:grid-cols-2 lg:gap-3">
                  {visibleRows.map(({ league, membership, season, isSubstitute }) => (
                    <li key={membership.id} className="min-w-0">
                      <LeagueTicket
                        league={league}
                        season={season}
                        role={isSubstitute ? "Substitute" : membership.role}
                        onClick={() => openLeague(league.id, season?.id)}
                      />
                    </li>
                  ))}
                </ul>
              ) : !error && visibleArchive.length === 0 ? (
                <SocialEmptyState
                  icon={term ? Search : Trophy}
                  title={term ? "No matching leagues" : "No leagues yet"}
                  description={term ? "Try another league name or location." : "Join with an invite code or look for a public league."}
                  action={term ? undefined : <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => changeView("discover")}>Discover leagues</Button>}
                />
              ) : null}

              {!loading && visibleArchive.length > 0 && (
                <section>
                  <button
                    type="button"
                    onClick={() => editParams((next) => {
                      if (showArchived) next.delete("archived");
                      else next.set("archived", "1");
                    })}
                    aria-expanded={showArchived}
                    aria-controls="archived-league-list"
                    className="flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-border/70 bg-card px-4 text-left text-sm font-semibold hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Archive className="h-4 w-4 text-muted-foreground" aria-hidden />
                    Archived leagues
                    <span className="rounded-full bg-muted px-2 text-xs text-muted-foreground">{visibleArchive.length}</span>
                    <ChevronRight className={cn("ml-auto h-4 w-4 motion-safe:transition-transform", showArchived && "rotate-90")} aria-hidden />
                  </button>
                  <ul id="archived-league-list" hidden={!showArchived} className={cn("mt-3 gap-3 md:grid-cols-2", showArchived && "grid")}>
                    {visibleArchive.map(({ league, membership, season }) => (
                      <li key={membership.id} className="min-w-0">
                        <LeagueTicket league={league} season={season} role="Archived" onClick={() => openLeague(league.id, season?.id)} />
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </TabsContent>
            <TabsContent value="discover" className="m-0 min-w-0 space-y-3 focus-visible:ring-offset-background">
              {discover.error && <LeagueLoadError message="Couldn't load public leagues." retry={() => void discover.retry()} />}
              {discover.loading ? (
                <p role="status" className="p-6 text-sm text-muted-foreground">Finding leagues…</p>
              ) : visiblePublic.length > 0 ? (
                <ul className="grid gap-3 md:grid-cols-2">
                  {visiblePublic.map((league) => (
                    <li key={league.id} className="min-w-0">
                      <LeagueTicket
                        league={league}
                        invitation={league.registration_open ? "open" : "upcoming"}
                        onClick={() => league.invite_code
                          ? navigate(leagueInvitePath(league.invite_code), { state: returnContextState(location, "Discover") })
                          : setJoinOpen(true)}
                      />
                    </li>
                  ))}
                </ul>
              ) : !discover.error ? (
                <SocialEmptyState
                  icon={Search}
                  title={term ? "No matching leagues" : "No public leagues available"}
                  description={term ? "Try another league name or location." : "You can still join a private league with an organizer’s invite code."}
                />
              ) : null}
            </TabsContent>
            <LeaguesExplainer defaultOpen={!loading && rows.length === 0 && archivedRows.length === 0} />
          </div>
        </Tabs>
        <JoinByCodeDialog
          open={joinOpen}
          onOpenChange={(open) => {
            setJoinOpen(open);
            if (!open) setPrefillCode(undefined);
          }}
          initialCode={prefillCode}
          onJoined={openLeague}
        />
        <CreateLeagueDialog open={createOpen} onOpenChange={setCreateOpen} />
      </div>
    </LeagueScope>
  );
}

function LeagueLoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-3 py-2.5 text-sm">
      <p>{message}</p>
      <Button variant="outline" className="h-11 rounded-xl" onClick={retry}>Try again</Button>
    </div>
  );
}

export function LeagueTicket({
  league,
  season,
  role,
  invitation,
  onClick,
}: {
  league: LeagueCard;
  season?: LeagueSeason | null;
  role?: string;
  invitation?: "open" | "upcoming";
  onClick: () => void;
}) {
  const { resolvedTheme } = useTheme();
  return (
    <button
      type="button"
      className="group flex h-full w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card text-left transition-colors hover:border-primary/50 hover:bg-accent/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      style={leagueBrandStyle(league.branding, resolvedTheme === "dark")}
      onClick={onClick}
    >
      {league.branding?.cover_url && <div className="relative h-16 w-full overflow-hidden lg:h-28"><VenueCoverImage src={league.branding.cover_url} crop={league.branding.cover_crop} /></div>}
      <div className="flex w-full min-w-0 flex-1 items-center gap-2.5 px-3 py-3 lg:items-start lg:gap-3.5 lg:px-4 lg:py-4">
        <LeagueBrandMark name={league.name} branding={league.branding} className="h-10 w-10 shrink-0 text-[40px] lg:h-12 lg:w-12 lg:text-[48px]" />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold leading-snug [overflow-wrap:anywhere] lg:text-lg">
            {league.name}
          </h2>
          {season && (
            <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground lg:text-sm">
              <CalendarDays className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{season.name}</span>
            </p>
          )}
          {invitation && league.description && (
            <p className="mt-2 line-clamp-2 break-words text-sm text-muted-foreground">
              {league.description}
            </p>
          )}
          {league.location && (
            <p className="mt-1 flex items-start gap-1.5 text-xs text-muted-foreground">
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span className="min-w-0 [overflow-wrap:anywhere]">{league.location}</span>
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
            <LeagueTypeChip type={league.league_type} />
            <span className="text-[11px] font-semibold capitalize text-muted-foreground">
              {role ?? (invitation === "open" ? "Registration open" : "Upcoming")}
            </span>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground lg:hidden" aria-hidden />
      </div>
      <div className="mt-auto hidden w-full items-center justify-between border-t border-border/60 px-4 py-2.5 text-xs font-semibold text-foreground lg:flex">
          {invitation
            ? "View invitation"
            : role === "Archived"
              ? "Revisit your season"
              : "Enter league"}
        <ChevronRight
          className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
          aria-hidden
        />
      </div>
    </button>
  );
}
