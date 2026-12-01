import { useCallback, useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { readReturnContext, returnContextState } from "@/lib/navigation/returnContext";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { AdminLayout } from "@/components/admin/AdminLayout";
import type { League } from "@/lib/leagues/types";
import {
  CalendarDays, Users, UsersRound, CalendarClock,
  ArrowLeft, ArrowUpRight, MapPin, Trophy, UserCircle2,
} from "lucide-react";
import { LeagueBrandMark, LeagueCover } from "@/components/leagues/LeagueIdentity";
import { BrandingTab } from "@/components/admin/leagues/BrandingTab";
import { OverviewTab } from "@/components/admin/leagues/OverviewTab";
import { SeasonsTab } from "@/components/admin/leagues/SeasonsTab";
import { MembersTab } from "@/components/admin/leagues/MembersTab";
import { TeamsTab } from "@/components/admin/leagues/TeamsTab";
import { SubstitutesTab } from "@/components/admin/leagues/SubstitutesTab";
import { LadderTab } from "@/components/admin/leagues/LadderTab";
import { SessionsTab } from "@/components/admin/leagues/SessionsTab";
import { MatchesTab } from "@/components/admin/leagues/MatchesTab";
import { StandingsTab } from "@/components/admin/leagues/StandingsTab";
import { AuditLogTab } from "@/components/admin/leagues/AuditLogTab";
import { LeagueSetupChecklist } from "@/components/admin/leagues/LeagueSetupChecklist";
import { LeagueManageNav } from "@/components/admin/leagues/LeagueManageNav";
import { type ManageTab, MANAGE_TABS, visibleManageTabs } from "@/components/admin/leagues/leagueManageTabs";
import { HeroStat, LeaguePageSkeleton, LeagueScope, LeagueStatusPill, LeagueTypeChip } from "@/components/leagues/_leagueScope";
import { playerLeaguePath, type PlayerLeagueTab } from '@/lib/leagues/playerNavigation';
import { DUR, EASE_OUT, contentVariants } from "@/lib/leagues/motion";
import { useLeagueLiveRefresh } from '@/hooks/useLeagueLiveRefresh';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { useLeagueActions } from '@/hooks/useLeagueActions';
import { ActionsTab } from '@/components/admin/leagues/ActionsTab';

interface Counts {
  seasons: number;
  members: number;
  teams: number;
  sessions: number;
}

const playerSectionFor: Partial<Record<ManageTab, PlayerLeagueTab>> = {
  ladder: 'schedule',
  sessions: 'schedule',
  matches: 'results',
  standings: 'standings',
  teams: 'team',
};

export default function AdminLeagueDetail() {
  const { leagueId, groupId } = useParams<{ leagueId: string; groupId?: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  // Self-serve and venue management share the PlayerShell chrome.
  const isPlayerContext = location.pathname.startsWith("/player/");
  // Venue-managed leagues return to their venue workspace.
  const backHref = groupId ? `/player/community/group/${groupId}/competitions?tab=leagues`
    : isPlayerContext ? "/player/leagues" : "/admin/leagues";
  const leagueReturn = useReturnNavigation(backHref, groupId ? "Venue leagues" : "All leagues");
  const [loading, setLoading] = useState(true);
  const [league, setLeague] = useState<League | null>(null);
  const [counts, setCounts] = useState<Counts | null>(null);
  const [managerName, setManagerName] = useState<string | null>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  // Bumped on any mutation from any tab. Every tab subscribes to it so
  // creating a season in SeasonsTab immediately refreshes the season
  // dropdown in Divisions/Members/Teams/Sessions/Matches without a
  // manual reload. Also refetches hero counts.
  const [dataVersion, setDataVersion] = useState(0);
  const bumpDataVersion = () => setDataVersion((v) => v + 1);
  useLeagueLiveRefresh(leagueId, () => {
    bumpDataVersion();
    void queryClient.invalidateQueries({ queryKey: ['league-sub-requests'] });
  });
  const actions = useLeagueActions(leagueId, !!league && !accessDenied && !loading, dataVersion);

  // Active tab is synced to the URL (?tab=…) so a refresh keeps your place and
  // organizers can share a link straight to a section. Unknown values fall
  // back to Actions; the type-validity guard below handles hidden tabs.
  const [searchParams] = useSearchParams();
  const paramTab = searchParams.get("tab");
  const activeTab: ManageTab =
    paramTab && MANAGE_TABS.some((t) => t.key === paramTab)
      ? (paramTab as ManageTab)
      : "actions";
  const navigateToTab = useCallback((tab: ManageTab, { seasonId, review, replace }: {
    seasonId?: string;
    review?: boolean;
    replace?: boolean;
  } = {}) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    if (seasonId) next.set('season', seasonId);
    if (review) next.set('review', 'true');
    else next.delete('review');
    navigate({ search: `?${next}`, hash: location.hash }, { state: location.state, replace });
  }, [location.hash, location.state, navigate, searchParams]);
  const setActiveTab = useCallback((t: ManageTab) => {
    if (t !== activeTab) navigateToTab(t);
  }, [activeTab, navigateToTab]);

  // Direction for the tab-content transition: forward (right) when moving
  // to a later tab in canonical order, backward (left) otherwise. Tracked
  // on a ref so computing it never triggers a re-render.
  const reducedMotion = useReducedMotion();
  const activeIndex = MANAGE_TABS.findIndex((t) => t.key === activeTab);
  const prevIndexRef = useRef(activeIndex);
  const tabDir = reducedMotion
    ? 0
    : activeIndex > prevIndexRef.current ? 1
    : activeIndex < prevIndexRef.current ? -1
    : 0;
  useEffect(() => {
    prevIndexRef.current = activeIndex;
  }, [activeIndex]);

  // Only the tabs that make sense for this league's setup (ladder vs manual).
  const visibleTabs = useMemo(
    () => (league ? visibleManageTabs(league.league_type) : MANAGE_TABS),
    [league],
  );
  // If the current tab isn't valid for this league type, fall back to Actions.
  useEffect(() => {
    if (league && !visibleTabs.some((t) => t.key === activeTab)) {
      navigateToTab('actions', { replace: true });
    }
  }, [league, visibleTabs, activeTab, navigateToTab]);

  useEffect(() => {
    const init = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        // Should never happen — AuthGuard/AdminGuard wrap this route.
        // Bounce to home as a safety net.
        navigate("/");
        return;
      }
      if (!leagueId) {
        navigate(backHref);
        return;
      }
      await refresh();
    };
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leagueId]);

  const refresh = async () => {
    if (!leagueId) return;
    setLoading(true);
    setLoadError(null);
    // No client-side admin gate — RLS decides. The row comes back only
    // when the caller is the league owner OR a platform admin (via
    // is_league_admin policy). An empty result means "not your league".
    const { data, error } = await supabase
      .from("leagues" as never)
      .select("*")
      .eq("id", leagueId)
      .maybeSingle();
    if (error) {
      setLoadError(error.message);
      setLoading(false);
      return;
    }
    if (!data || (groupId && (data as unknown as League).community_id !== groupId)) {
      setAccessDenied(true);
      setLoading(false);
      return;
    }
    // SELECT visibility also includes ordinary members and public leagues;
    // it is never evidence that someone has organizer privileges.
    const permission = await supabase.rpc('is_league_admin' as never, { p_league_id: leagueId } as never);
    if (permission.error || permission.data !== true) {
      setLeague(null);
      setAccessDenied(!permission.error);
      setLoadError(permission.error?.message ?? null);
      setLoading(false);
      return;
    }
    setLeague(data as unknown as League);
    setAccessDenied(false);
    // Fetch manager (creator) display name for the hero banner. Non-fatal
    // if it fails or the profile is not visible.
    const createdBy = (data as unknown as League).created_by;
    if (createdBy) {
      const { data: prof } = await supabase
        .from("profiles_public" as never)
        .select("display_name, full_name, first_name, last_name")
        .eq("id", createdBy)
        .maybeSingle();
      if (prof) {
        const p = prof as { display_name?: string | null; full_name?: string | null; first_name?: string | null; last_name?: string | null };
        const name = p.display_name
          || p.full_name
          || [p.first_name, p.last_name].filter(Boolean).join(" ")
          || null;
        setManagerName(name);
      } else {
        setManagerName(null);
      }
    }
    await refetchCounts();
    setLoading(false);
  };

  // Counts-only refetch. Does NOT flip loading, so it can run silently
  // on any child-tab mutation without collapsing tab state.
  const refetchCounts = async () => {
    if (!leagueId) return;
    const [seasonsQ, membersQ, teamsQ, sessionsQ] = await Promise.all([
      supabase.from("league_seasons"  as never).select("id", { count: "exact", head: true }).eq("league_id", leagueId),
      // Roster count excludes the auto-enrolled manager row (season-less,
      // role='manager'). Managers are only counted here if they've also
      // been added as a player/captain/sub in a season — a separate row.
      supabase.from("league_members"  as never).select("id", { count: "exact", head: true }).eq("league_id", leagueId).eq("status", "active").neq("role", "manager"),
      supabase.from("league_teams"    as never).select("id", { count: "exact", head: true }).eq("league_id", leagueId).eq("status", "active"),
      supabase.from("league_sessions" as never).select("id", { count: "exact", head: true }).eq("league_id", leagueId),
    ]);
    setCounts({
      seasons: seasonsQ.count ?? 0,
      members: membersQ.count ?? 0,
      teams: teamsQ.count ?? 0,
      sessions: sessionsQ.count ?? 0,
    });
  };

  // Every child mutation calls this. We bump the version signal (so
  // sibling tabs re-run their own reload) AND refetch hero counts.
  const onDataMutated = () => {
    bumpDataVersion();
    void refetchCounts();
    for (const key of ['my-leagues', 'my-upcoming-league-matches', 'player-league-detail', 'league-seasons', 'league-actions', 'league-sub-requests', 'browseable-leagues', 'league-tiebreaks', 'venue-occasions', 'venue-competitions']) {
      void queryClient.invalidateQueries({ queryKey: [key] });
    }
  };

  // Shell wrapper — AdminLayout only inside /admin/*, else render
  // bare (PlayerShell above provides the surrounding chrome).
  const shell = (children: ReactNode, title = "League") =>
    isPlayerContext
      ? <>{children}</>
      : <AdminLayout title={title}>{children}</AdminLayout>;

  if (loading) {
    return shell(<LeaguePageSkeleton manager />);
  }

  if (loadError) {
    return shell(<div role="alert" className="mx-auto max-w-md p-6 text-center space-y-3">
      <p className="font-semibold">Couldn't load league management</p>
      <p className="text-sm text-muted-foreground">{loadError}</p>
      <button className="rounded-xl border px-4 py-2" onClick={() => void refresh()}>Try again</button>
    </div>);
  }

  if (accessDenied || !league) {
    return shell(
      <div className="container mx-auto px-4 py-10 max-w-md text-center space-y-3">
        <div className="mx-auto h-10 w-10 rounded-full bg-muted flex items-center justify-center">
          <Trophy className="w-5 h-5 text-muted-foreground" />
        </div>
        <p className="text-sm font-semibold">You don't have access</p>
        <p className="text-xs text-muted-foreground">
          Only authorized league or venue managers can manage this league.
        </p>
        <button
          type="button"
          onClick={leagueReturn.goBack}
          className="text-xs text-primary hover:underline"
        >
          ← Back to {leagueReturn.label}
        </button>
      </div>,
      "Access denied"
    );
  }

  const activeTabDef = visibleTabs.find((t) => t.key === activeTab);
  const isTeamFormat =
    league.league_type === "doubles" || league.league_type === "team";
  const selectedSeason = searchParams.get('season');
  const returnContext = readReturnContext(location.state);
  const playerPath = playerLeaguePath(league.id);
  const origin = returnContext && new URL(returnContext.to, 'https://pulsepb.com');
  const playerSection = playerSectionFor[activeTab];
  let playerViewHref = playerLeaguePath(league.id, selectedSeason) + (playerSection ? `#${playerSection}` : '');
  if (origin?.pathname === playerPath) {
    if (selectedSeason && origin.searchParams.get('season') !== selectedSeason) {
      origin.searchParams.set('season', selectedSeason);
    }
    playerViewHref = origin.pathname + origin.search + origin.hash;
  }
  const openPlayerView = () => {
    if (returnContext?.to === playerViewHref) leagueReturn.goBack();
    else navigate(playerViewHref, { state: returnContextState(location, 'League management') });
  };

  return shell(
    <LeagueScope brand={league.branding}>
      <div className="mx-auto w-full max-w-[1440px] space-y-3 px-3 pb-6 pt-2 sm:px-6 lg:space-y-5 lg:px-8 lg:pt-4">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" className="h-11 min-w-0 justify-start gap-1.5 rounded-xl px-2.5" onClick={leagueReturn.goBack}>
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{leagueReturn.label}</span>
          </Button>
          <Button variant="outline" className="h-11 shrink-0 gap-1.5 rounded-xl bg-card px-2.5 sm:px-4" onClick={openPlayerView}>
            Player view <ArrowUpRight className="h-4 w-4" aria-hidden />
          </Button>
        </div>
        <header className="lg-hero-gradient relative isolate overflow-hidden rounded-2xl border border-[color:var(--lg-border)] text-[color:var(--lg-hero-text)]">
          <div className="absolute inset-0 hidden lg:block">
            <LeagueCover branding={league.branding} />
          </div>
          <div className="lg-court-lines pointer-events-none absolute inset-0" aria-hidden />
          <div className="relative flex min-w-0 flex-wrap items-center justify-between gap-x-10 gap-y-3 p-3.5 sm:p-4 lg:px-6 lg:py-5">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-3">
                <LeagueBrandMark name={league.name} branding={league.branding} className="h-10 w-10 shrink-0 text-[40px] ring-1 ring-white/15 lg:h-14 lg:w-14 lg:text-[56px]" />
                <div className="min-w-0">
                  <p className="text-xs text-[color:var(--lg-hero-text-dim)] lg:text-sm">League management</p>
                  <h1 className="mt-0.5 font-display text-lg font-semibold leading-tight [overflow-wrap:anywhere] sm:text-xl lg:text-3xl">{league.name}</h1>
                </div>
              </div>
              <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-2 lg:mt-3">
                <LeagueTypeChip type={league.league_type} onHero />
                <LeagueStatusPill status={league.status} onHero />
                <span className="hidden text-xs capitalize text-[color:var(--lg-hero-text-dim)] lg:inline">{league.visibility.replace('_', ' ')}</span>
                {league.guests_allowed && <span className="hidden text-xs text-[color:var(--lg-hero-text-dim)] lg:inline">Guests allowed</span>}
                {league.rating_eligible && <span className="hidden text-xs text-[color:var(--lg-hero-gold)] lg:inline">Rating-eligible</span>}
              </div>
              {(league.location || managerName) && <div className="mt-3 hidden flex-wrap gap-x-4 gap-y-1 text-xs text-[color:var(--lg-hero-text-dim)] lg:flex">
                {league.location && <span className="inline-flex items-center gap-1.5 [overflow-wrap:anywhere]"><MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />{league.location}</span>}
                {managerName && <span className="inline-flex items-center gap-1.5 [overflow-wrap:anywhere]"><UserCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden /> Manager {managerName}</span>}
              </div>}
            </div>
            {counts && <div className="hidden shrink-0 grid-flow-col gap-5 border-l border-white/15 pl-5 lg:grid xl:gap-8 xl:pl-8">
              <HeroStat icon={<CalendarDays className="h-3.5 w-3.5" aria-hidden />} label="Seasons" value={counts.seasons} />
              <HeroStat icon={<Users className="h-3.5 w-3.5" aria-hidden />} label="Roster" value={counts.members} />
              {isTeamFormat && <HeroStat icon={<UsersRound className="h-3.5 w-3.5" aria-hidden />} label="Teams" value={counts.teams} />}
              <HeroStat icon={<CalendarClock className="h-3.5 w-3.5" aria-hidden />} label="Sessions" value={counts.sessions} />
            </div>}
          </div>
        </header>

        <div className="grid gap-3 lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[15rem_minmax(0,1fr)]">
          <LeagueManageNav active={activeTab} onChange={setActiveTab} tabs={visibleTabs} actionCount={actions.error ? undefined : actions.data?.total} />

          <section className="min-w-0 space-y-3" aria-labelledby="league-management-section">
            {activeTabDef && (
              <div className="sr-only lg:not-sr-only lg:border-b lg:border-border lg:pb-3">
                <h2 id="league-management-section" className="text-xl font-semibold tracking-tight">
                  {activeTabDef.label}
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">{activeTabDef.hint}</p>
              </div>
            )}

            <AnimatePresence mode="wait" initial={false} custom={tabDir}>
              <motion.div
                key={activeTab}
                custom={tabDir}
                variants={contentVariants}
                initial="enter"
                animate="center"
                exit="exit"
                // mode="wait" runs exit then enter serially, so each half is
                // kept short to keep the whole switch within the ~200-320ms
                // perceived-content budget.
                transition={{ duration: DUR.hover, ease: EASE_OUT }}
              >
                {activeTab === "branding" && <BrandingTab key={league.id} league={league} onRefresh={async () => { await refresh(); onDataMutated(); }} />}
                {activeTab === "actions" && <div className="space-y-3">
                  <ActionsTab query={actions} onMutated={onDataMutated} onNavigate={(tab, seasonId) => navigateToTab(tab, { seasonId, review: tab === 'matches' })} />
                  {league.league_type === 'ladder' && counts && <LeagueSetupChecklist
                    leagueId={league.id}
                    seasons={counts.seasons}
                    members={counts.members}
                    onGoToTab={setActiveTab}
                  />}
                </div>}
                {activeTab === "overview" && (
                  <OverviewTab league={league} onRefresh={refresh} onMutated={onDataMutated} />
                )}
                {activeTab === "seasons" && (
                  <SeasonsTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} />
                )}
                {activeTab === "members" && (
                  <MembersTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} />
                )}
                {activeTab === "teams" && (
                  <TeamsTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} onNavigate={setActiveTab} />
                )}
                {activeTab === "subs" && (
                  <SubstitutesTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} />
                )}
                {activeTab === "ladder" && (
                  <LadderTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} onNavigate={setActiveTab} />
                )}
                {activeTab === "sessions" && (
                  <SessionsTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} />
                )}
                {activeTab === "matches" && (
                  <MatchesTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} onNavigate={setActiveTab} />
                )}
                {activeTab === "standings" && (
                  <StandingsTab league={league} dataVersion={dataVersion} onMutated={onDataMutated} onNavigate={setActiveTab} />
                )}
                {activeTab === "audit" && (
                  <AuditLogTab league={league} dataVersion={dataVersion} />
                )}
              </motion.div>
            </AnimatePresence>
          </section>
        </div>
      </div>
    </LeagueScope>,
    league.name
  );
}

