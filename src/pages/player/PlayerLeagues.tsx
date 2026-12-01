import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useTheme } from "next-themes";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Archive, ArrowUpRight, CalendarDays, ChevronRight, KeyRound, MapPin, Plus, Search, Trophy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { SearchField } from "@/components/ui/search-field";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { JoinByCodeDialog } from "@/components/leagues/JoinByCodeDialog";
import { CreateLeagueDialog } from "@/components/leagues/CreateLeagueDialog";
import { LeagueBrandMark } from "@/components/leagues/LeagueIdentity";
import { LeaguesExplainer } from "@/components/leagues/LeaguesExplainer";
import { LeagueScope, LeagueTypeChip } from "@/components/leagues/_leagueScope";
import { PlayerLeagueStage } from "@/components/leagues/PlayerLeagueStage";
import { SocialEmptyState } from "@/components/social/_shared";
import { VenueCoverImage } from "@/components/venue/VenueCoverImage";
import { useMyLeagues } from "@/hooks/useMyLeagues";
import { useBrowseableLeagues } from "@/hooks/useBrowseableLeagues";
import { supabase } from "@/integrations/supabase/client";
import { leagueBrandStyle } from "@/lib/leagues/branding";
import { leagueInvitePath, playerLeaguePath } from "@/lib/leagues/playerNavigation";
import type { League, LeagueSeason } from "@/lib/leagues/types";
import { returnContextState } from "@/lib/navigation/returnContext";
import { cn } from "@/lib/utils";

type LeagueCard = Pick<League, "name" | "league_type" | "branding" | "location" | "description">;

export default function PlayerLeagues() {
  const reducedMotion = useReducedMotion();
  const navigate = useNavigate();
  const location = useLocation();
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
    navigate(playerLeaguePath(id, seasonId), { state: returnContextState(location, "My leagues") });
  const changeView = (value: string) => editParams((next) => {
    if (value === "discover") next.set("view", "discover");
    else next.delete("view");
  });

  return (
    <LeagueScope className="league-player">
      <div className="container mx-auto max-w-6xl space-y-5 px-4 py-5 sm:space-y-6 sm:px-6 sm:py-7">
        <PlayerLeagueStage title="Leagues" description="Find a league or organize your next season.">
          <Button
            onClick={() => setJoinOpen(true)}
            className="h-11 flex-1 basis-28 gap-1.5 rounded-xl bg-[#dfbd73] px-2 text-xs font-bold text-[#1c241f] hover:bg-[#eacf95] sm:flex-none sm:basis-auto sm:px-4 sm:text-sm"
          >
            <KeyRound className="h-4 w-4" aria-hidden />
            Join with code
          </Button>
          <Button
            variant="outline"
            onClick={() => setCreateOpen(true)}
            className="h-11 flex-1 basis-28 gap-1.5 rounded-xl border-white/30 bg-white/5 px-2 text-xs text-white hover:bg-white/15 hover:text-white sm:flex-none sm:basis-auto sm:px-4 sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden />
            Create league
          </Button>
        </PlayerLeagueStage>

        <Tabs value={tab} onValueChange={changeView}>
          <div className="grid gap-2.5 rounded-2xl border border-border/70 bg-card p-2.5 sm:grid-cols-[minmax(15rem,20rem)_minmax(13rem,22rem)] sm:items-center sm:justify-between sm:p-3">
            <TabsList aria-label="Find leagues" className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl border border-border/60 bg-muted/50 p-1">
              <TabsTrigger value="mine" className="min-h-11 gap-2 rounded-lg px-2 text-xs font-semibold sm:text-sm">
                My leagues
                {!loading && rows.length > 0 && <span className="rounded-full bg-primary/15 px-1.5 text-[11px] tabular-nums">{rows.length}</span>}
              </TabsTrigger>
              <TabsTrigger value="discover" className="min-h-11 rounded-lg px-2 text-xs font-semibold sm:text-sm">Discover</TabsTrigger>
            </TabsList>
            <SearchField
              aria-label="Search leagues"
              placeholder="Name or location"
              value={query}
              onValueChange={(value) => editParams((next) => {
                if (value) next.set("q", value);
                else next.delete("q");
                if (value.trim() && tab === "mine") next.set("archived", "1");
              })}
              className="h-11 rounded-xl border-border/60 bg-background/55 text-base shadow-none sm:text-sm"
            />
          </div>

          <TabsContent value="mine" className="league-player-panel space-y-4">
            {error && <LeagueLoadError message="Couldn't load your leagues." retry={() => void retry()} />}
            {loading ? (
              <div role="status" aria-label="Loading your leagues" className="grid gap-3 md:grid-cols-2">
                {[0, 1].map((key) => <div key={key} aria-hidden className="h-40 rounded-2xl bg-muted/60 motion-safe:animate-pulse" />)}
              </div>
            ) : visibleRows.length > 0 ? (
              <ul className="grid gap-3 md:grid-cols-2">
                {visibleRows.map(({ league, membership, season, isSubstitute }, index) => (
                  <motion.li
                    key={membership.id}
                    className="min-w-0"
                    initial={reducedMotion ? false : { opacity: 0, y: 7 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: reducedMotion ? 0 : 0.24, delay: reducedMotion ? 0 : Math.min(index, 5) * 0.035 }}
                  >
                    <LeagueTicket
                      league={league}
                      season={season}
                      role={isSubstitute ? "Substitute" : membership.role}
                      onClick={() => openLeague(league.id, season?.id)}
                    />
                  </motion.li>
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
          <TabsContent value="discover" className="league-player-panel space-y-4">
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
        </Tabs>
        <LeaguesExplainer defaultOpen={!loading && rows.length === 0 && archivedRows.length === 0} />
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
    <button type="button" className="league-ticket group" style={leagueBrandStyle(league.branding, resolvedTheme === "dark")} onClick={onClick}>
      {league.branding?.cover_url && <div className="relative h-24 w-full overflow-hidden"><VenueCoverImage src={league.branding.cover_url} crop={league.branding.cover_crop} /></div>}
      <div className="league-ticket-banner flex items-center justify-between gap-2">
        <LeagueTypeChip type={league.league_type} />
        <span className="text-[10px] font-bold uppercase tracking-[.12em] text-muted-foreground">
          {role ?? (invitation === "open" ? "Registration open" : "Upcoming")}
        </span>
      </div>
      <div className="flex flex-1 items-start gap-3.5 px-4 py-4 sm:px-5">
        <LeagueBrandMark name={league.name} branding={league.branding} className="h-12 w-12 shrink-0 text-[48px]" />
        <div className="min-w-0">
          <h2 className="text-lg font-semibold leading-snug [overflow-wrap:anywhere]">
            {league.name}
          </h2>
          {season && (
            <p className="mt-2 flex items-start gap-1.5 text-sm text-muted-foreground">
              <CalendarDays className="mt-0.5 h-4 w-4 shrink-0" />
              <span className="break-words">{season.name}</span>
            </p>
          )}
          {invitation && league.description && (
            <p className="mt-2 line-clamp-2 break-words text-sm text-muted-foreground">
              {league.description}
            </p>
          )}
          {league.location && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 shrink-0" />
              <span className="break-words">{league.location}</span>
            </p>
          )}
        </div>
      </div>
      <div className="league-ticket-footer">
        <span>
          {invitation
            ? "View invitation"
            : role === "Archived"
              ? "Revisit your season"
              : "Enter league"}
        </span>
        <ArrowUpRight
          className="h-4 w-4 motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5"
          aria-hidden
        />
      </div>
    </button>
  );
}
