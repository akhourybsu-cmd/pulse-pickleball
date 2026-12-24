import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useAuthState } from "@/hooks/useAuthState";
import { clearPostAuthRedirect, stashPostAuthRedirect } from "@/lib/authRedirect";
import { communityAuthUrl } from "@/lib/communityAccess";
import { withAuthDeadline } from "@/lib/authDeadline";
import { playerProfileUrl, shareLink } from "@/lib/share";
import { useState, useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  User as UserIcon,
  Hand,
  Target,
  Flame,
  Hash,
  Share2,
  MessageCircle,
  UserPlus,
  Check,
  ArrowLeft,
  Trophy,
  Loader2,
} from "lucide-react";
import { CircularProgressRing } from "@/components/profile/CircularProgressRing";
import { PremiumMatchCard } from "@/components/matches/PremiumMatchCard";
import { resolvePlayerName, didTeamWin } from "@/lib/matchDisplay";
import { HighlightsStrip } from "@/components/profile/HighlightsStrip";
import { AnimatedStatChip } from "@/components/profile/AnimatedStatChip";
import { LastPlayedBadge } from "@/components/profile/LastPlayedBadge";
import { PlayStyleChip } from "@/components/profile/PlayStyleChip";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { SkillProfileSection } from "@/components/skill/SkillProfileSection";
import { useFriends } from "@/hooks/useFriends";
import { interpretDmError } from "@/lib/dmErrors";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/Logo";

interface Profile {
  id: string;
  display_name: string | null;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
  current_rating: number;
  total_matches: number;
  wins: number;
  losses: number;
  handedness: string | null;
  play_side: string | null;
  paddle_brand: string | null;
  paddle_model: string | null;
}

interface RecentMatch {
  id: string;
  match_date: string;
  team1_score: number;
  team2_score: number;
  my_team: 1 | 2;
  won: boolean;
  partner_name: string;
  partner_id: string;
  partner_avatar_url: string | null;
  opponent1_name: string;
  opponent1_id: string;
  opponent1_avatar_url: string | null;
  opponent2_name: string;
  opponent2_id: string;
  opponent2_avatar_url: string | null;
  rating_change: number | null;
  court_name: string;
  source: string | null;
  verified_count: number;
  total_players: number;
  status?: string;
  result: "W" | "L";
  date: string;
}

const ViewProfile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const auth = useAuthState();
  const back = useReturnNavigation(auth.isAuthenticated ? "/player/social" : "/", auth.isAuthenticated ? "Social" : "Home");
  const returnTo = `${location.pathname}${location.search}${location.hash}`;
  useEffect(() => { if (auth.isAuthenticated) clearPostAuthRedirect(returnTo); }, [auth.isAuthenticated, returnTo]);
  const signInToConnect = () => {
    stashPostAuthRedirect(returnTo);
    navigate(communityAuthUrl(returnTo, 'signin'));
  };
  const { userId } = useParams<{ userId: string }>();
  const { currentUserId, getFriendshipStatus, sendFriendRequest, acceptRequest, cancelRequest, pendingRequests, sentRequests, isPending, loading: friendsLoading, error: friendsError, refetch: refetchFriends } = useFriends();
  const [openingMessage, setOpeningMessage] = useState(false);
  const openingRef = useRef(false);
  const activeProfile = useRef(userId);
  activeProfile.current = userId;

  // Self-redirect: own profile lives at /player/profile (command center).
  useEffect(() => {
    if (currentUserId && currentUserId === userId) navigate("/player/profile", { replace: true });
  }, [currentUserId, userId, navigate]);
  useEffect(() => () => { activeProfile.current = undefined; }, []);

  // Profile + recent matches, cached by React Query so revisiting a player
  // (from chat, a leaderboard, a match card) paints from cache instead of
  // re-spinning. The profile row and the recent-matches RPC are independent,
  // so they run in PARALLEL (previously a serial waterfall).
  const {
    data: profileData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["view-profile", userId],
    enabled: !!userId,
    staleTime: 60 * 1000,
    retry: false,
    queryFn: () => withAuthDeadline(async () => {
      // Normalized participant used by the shared mapper below.
      type NormPart = {
        player_id: string;
        team: number;
        profile: {
          display_name?: string | null;
          full_name?: string | null;
          first_name?: string | null;
          last_name?: string | null;
          avatar_url?: string | null;
        } | null;
      };
      const toRecentMatch = (m: {
        id: string;
        match_date: string;
        team1_score: number;
        team2_score: number;
        status: string;
        source: string | null;
        verified_count: number;
        court_name: string | null;
        my_team: 1 | 2;
        rating_change: number | null;
        parts: NormPart[];
      }): RecentMatch => {
        const teammate = m.parts.find((p) => p.team === m.my_team && p.player_id !== userId);
        const opps = m.parts.filter((p) => p.team !== m.my_team);
        const won = didTeamWin(m.my_team, m.team1_score, m.team2_score);
        return {
          id: m.id,
          match_date: m.match_date,
          team1_score: m.team1_score,
          team2_score: m.team2_score,
          my_team: m.my_team,
          won,
          partner_name: teammate ? resolvePlayerName(teammate.profile) : '',
          partner_id: teammate?.player_id || "",
          partner_avatar_url: teammate?.profile?.avatar_url || null,
          opponent1_name: resolvePlayerName(opps[0]?.profile),
          opponent1_id: opps[0]?.player_id || "",
          opponent1_avatar_url: opps[0]?.profile?.avatar_url || null,
          opponent2_name: opps[1] ? resolvePlayerName(opps[1].profile) : "",
          opponent2_id: opps[1]?.player_id || "",
          opponent2_avatar_url: opps[1]?.profile?.avatar_url || null,
          rating_change: m.rating_change ?? null,
          court_name: m.court_name || "Unknown Location",
          source: m.source ?? null,
          verified_count: m.verified_count,
          total_players: m.parts.length || 4,
          status: m.status,
          result: won ? "W" : "L",
          date: m.match_date,
        };
      };

      // Independent → run together. Cast the RPC because it isn't in the
      // generated types until they're regenerated post-deploy.
      const [profileRes, rpcRes] = await Promise.all([
        supabase
          .from("profiles_public")
          .select(`
            id, display_name, full_name, first_name, last_name, avatar_url,
            current_rating, total_matches, wins, losses,
            handedness, play_side, paddle_brand, paddle_model
          `)
          .eq("id", userId!)
          .single(),
        (supabase.rpc as unknown as (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ data: unknown; error: unknown }>)("get_player_recent_matches", {
          _player_id: userId,
          _limit: 10,
        }),
      ]);

      if (profileRes.error) throw profileRes.error;
      const { data: rpcRows, error: rpcError } = rpcRes;

      let recentMatches: RecentMatch[] = [];
      let matchesComplete = false;

      if (!rpcError && Array.isArray(rpcRows)) {
        const rows = rpcRows as Array<{
          match_id: string;
          match_date: string;
          team1_score: number;
          team2_score: number;
          status: string;
          source: string | null;
          verified_count: number;
          court_name: string | null;
          player_team: number;
          rating_change: number | null;
          participants: Array<{
            player_id: string;
            team: number;
            display_name: string | null;
            full_name: string | null;
            first_name: string | null;
            last_name: string | null;
            avatar_url: string | null;
          }> | null;
        }>;
        matchesComplete = true;
        recentMatches = rows.map((r) =>
          toRecentMatch({
            id: r.match_id,
            match_date: r.match_date,
            team1_score: r.team1_score,
            team2_score: r.team2_score,
            status: r.status,
            source: r.source,
            verified_count: r.verified_count,
            court_name: r.court_name,
            my_team: (r.player_team as 1 | 2) ?? 1,
            rating_change: r.rating_change,
            parts: (r.participants ?? []).map((p) => ({
              player_id: p.player_id,
              team: p.team,
              profile: p,
            })),
          }),
        );
      } else {
        // Fallback (RPC not deployed): RLS-limited to matches the viewer shared
        // with this player. Still correct for your own profile.
        const { data: matchParticipants } = await supabase
          .from("match_participants")
          .select(`
            match_id, team, rating_change,
            matches!inner (
              id, match_date, team1_score, team2_score,
              created_at, status, source, verified_by,
              other_location, courts (name)
            )
          `)
          .eq("player_id", userId!)
          .eq("matches.status", "approved")
          .order("created_at", { ascending: false, foreignTable: "matches" })
          .limit(10);

        if (matchParticipants && matchParticipants.length > 0) {
          const matchIds = matchParticipants.map((mp: any) => mp.match_id);
          const { data: allParts } = await supabase
            .from("match_participants")
            .select(`
              match_id, player_id, team,
              profiles (display_name, full_name, first_name, last_name, avatar_url)
            `)
            .in("match_id", matchIds);

          const partsByMatch = (allParts || []).reduce((acc: Record<string, any[]>, p: any) => {
            if (!acc[p.match_id]) acc[p.match_id] = [];
            acc[p.match_id].push(p);
            return acc;
          }, {});

          recentMatches = matchParticipants.map((mp: any) =>
            toRecentMatch({
              id: mp.matches.id,
              match_date: mp.matches.match_date,
              team1_score: mp.matches.team1_score,
              team2_score: mp.matches.team2_score,
              status: mp.matches.status,
              source: mp.matches.source ?? null,
              verified_count: (mp.matches.verified_by || []).length,
              court_name: mp.matches.other_location || mp.matches.courts?.name || null,
              my_team: mp.team as 1 | 2,
              rating_change: mp.rating_change ?? null,
              parts: (partsByMatch[mp.match_id] || []).map((p: any) => ({
                player_id: p.player_id,
                team: p.team,
                profile: p.profiles,
              })),
            }),
          );
        }
      }

      return { profile: profileRes.data as Profile, recentMatches, matchesComplete };
    }),
  });

  const profile = profileData?.profile ?? null;
  const recentMatches = useMemo(() => profileData?.recentMatches ?? [], [profileData]);
  const matchesComplete = profileData?.matchesComplete ?? false;
  const loading = isLoading;

  const displayName = useMemo(() => {
    if (!profile) return "Player";
    return (
      profile.display_name ||
      (profile.first_name && profile.last_name
        ? `${profile.first_name} ${profile.last_name}`
        : "Player")
    );
  }, [profile]);

  const winRate = profile && profile.total_matches > 0
    ? parseFloat(((profile.wins / profile.total_matches) * 100).toFixed(1))
    : 0;

  const winStreak = useMemo(() => {
    let streak = 0;
    let maxStreak = 0;
    const sorted = [...recentMatches].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    );
    for (const m of sorted) {
      if (m.result === "W") {
        streak++;
        maxStreak = Math.max(maxStreak, streak);
      } else {
        streak = 0;
      }
    }
    return maxStreak > 0 ? `${maxStreak} wins` : "No streak";
  }, [recentMatches]);

  const daysSinceLast = useMemo(() => {
    if (recentMatches.length === 0) return null;
    const last = new Date(recentMatches[0].date);
    return Math.ceil(Math.abs(Date.now() - last.getTime()) / (1000 * 60 * 60 * 24));
  }, [recentMatches]);

  const friendshipStatus = userId ? getFriendshipStatus(userId) : "none";
  const isFriend = friendshipStatus === "accepted";
  const isSelf = currentUserId && userId && currentUserId === userId;

  const handleShare = async () => {
    if (!profile) return;
    const url = playerProfileUrl(profile.id);
    const name = displayName;
    try {
      const result = await shareLink({ title: `Check out ${name} on PULSE Pickleball`, url });
      if (result === 'copied') toast.success('Profile link copied');
    } catch { toast.error('Could not share the profile. Please try again.'); }
  };

  const handleMessage = async () => {
    if (!auth.isAuthenticated) { signInToConnect(); return; }
    if (!userId || openingRef.current) return;
    openingRef.current = true;
    setOpeningMessage(true);
    try {
      const { data, error } = await withAuthDeadline(signal => supabase.rpc("get_or_create_dm_conversation", {
        other_user_id: userId,
      }).abortSignal(signal));
      if (error) throw error;
      if (!data || typeof data !== "string") throw new Error("Could not open this conversation. Please try again.");
      if (activeProfile.current === userId) {
        const thread = `/player/messages/${data}`;
        if (back.to.split(/[?#]/)[0] === thread) back.goBack();
        else navigate(thread);
      }
    } catch (error) {
      toast.error(interpretDmError(error));
    } finally { openingRef.current = false; setOpeningMessage(false); }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Loading profile...</p>
        </div>
      </div>
    );
  }

  if (!profile || isError) return <main className="min-h-dvh grid place-items-center bg-background p-5"><section className="w-full max-w-md rounded-3xl border bg-card p-6 text-center space-y-4">
    <Logo compact className="mx-auto w-24" />
    <h1 className="text-xl font-semibold">{isError ? 'Profile could not load' : 'Player not found'}</h1>
    <p role="alert" className="text-sm text-muted-foreground">{isError ? 'Please try again. Your shared link is still here.' : 'This profile may no longer be available. Ask your friend for a current link.'}</p>
    {isError && <Button className="w-full" onClick={() => void refetch()}>Try again</Button>}
    {!auth.isAuthenticated && <Button className="w-full" variant="outline" onClick={signInToConnect}>Sign in to connect</Button>}
    <Button variant="ghost" className="w-full" onClick={() => navigate('/player/community')}>Communities</Button>
  </section></main>;

  const subtitle = "PULSE Player";

  const highlights = [
    {
      icon: <Flame className="w-5 h-5 text-primary" />,
      label: "Win Streak",
      value: winStreak,
      subValue: "longest recorded",
    },
    {
      icon: <Hash className="w-5 h-5 text-primary" />,
      label: "Total Matches",
      value: String(profile.total_matches),
      subValue: "across all courts",
    },
  ];

  return (
    <div className="min-h-screen bg-background pb-12">
      <nav className="bg-secondary border-b border-secondary-foreground/10 shadow-sm">
        <div className="container mx-auto px-4 py-3 max-w-3xl flex items-center justify-between relative">
          <Button
            variant="ghost"
            size="sm"
            onClick={back.goBack}
            className="h-11 text-secondary-foreground -ml-2 z-10"
          >
            <ArrowLeft className="h-4 w-4 mr-1" />
            Back
          </Button>
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-secondary-foreground">
            <Logo className="h-[44px] w-auto" />
          </div>
          <div className="w-16" />
        </div>
      </nav>

      <div className="container mx-auto px-4 py-5 max-w-3xl space-y-7">
        {/* Hero card — matches PlayerIdentityCard / Profile card system */}
        <div
          className={cn(
            "rounded-2xl border border-border/60 bg-card overflow-hidden",
            "bg-gradient-to-br from-card via-card to-primary/[0.04]",
            "shadow-[0_4px_24px_-12px_hsl(var(--primary)/0.25)]",
            "opacity-0 animate-fade-up",
          )}
          style={{ animationDelay: "0ms", animationFillMode: "forwards" }}
        >
          <div className="p-6">
            <div className="flex items-start gap-4">
              {/* Avatar */}
              <div className="flex-shrink-0">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="w-20 h-20 rounded-full object-cover ring-2 ring-offset-2 ring-offset-background ring-primary/60"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center ring-2 ring-offset-2 ring-offset-background ring-primary/60">
                    <UserIcon className="w-10 h-10 text-primary" />
                  </div>
                )}
              </div>

              {/* Name + rating pill */}
              <div className="flex-1 min-w-0">
                <h2 className="text-2xl font-display font-semibold tracking-tight truncate leading-tight">
                  {displayName}
                </h2>
                {(profile.full_name || (profile.first_name && profile.last_name)) && (
                  <p className="text-sm text-muted-foreground truncate mt-0.5">
                    {profile.full_name || `${profile.first_name} ${profile.last_name}`}
                  </p>
                )}
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary/10 text-primary text-sm font-medium mt-2">
                  <Trophy className="w-3.5 h-3.5" />
                  <span style={{ fontVariantNumeric: "tabular-nums" }}>
                    {profile.current_rating.toFixed(2)}
                  </span>
                  <span className="text-primary/70 text-xs">Rating</span>
                </div>
                {daysSinceLast != null && (
                  <div className="mt-2">
                    <LastPlayedBadge days={daysSinceLast} />
                  </div>
                )}
              </div>

              {/* Win-rate ring */}
              <div className="flex-shrink-0">
                <CircularProgressRing percentage={winRate} size={84} strokeWidth={8} />
              </div>
            </div>

            {/* Stats grid */}
            <div className="grid grid-cols-4 gap-2 mt-6">
              <AnimatedStatChip label="Rating" value={profile.current_rating} decimals={2} isPrimary delay={150} />
              <AnimatedStatChip label="Matches" value={profile.total_matches} delay={200} />
              <AnimatedStatChip label="Win %" value={winRate} suffix="%" decimals={0} delay={250} />
              <AnimatedStatChip label="Record" value={`${profile.wins}-${profile.losses}`} delay={300} />
            </div>
          </div>
        </div>

        {/* Action row */}
        {!isSelf && (
          <div
            className="grid grid-cols-2 gap-3 opacity-0 animate-fade-up"
            style={{ animationDelay: "120ms", animationFillMode: "forwards" }}
          >
            {friendsLoading || isPending(userId ?? '') ? (
              <Button disabled className="h-11 gap-2"><Loader2 className="h-4 w-4 animate-spin" />Updating…</Button>
            ) : friendsError ? (
              <Button variant="outline" className="h-11" onClick={() => void refetchFriends()}>Retry connection</Button>
            ) : isFriend ? (
              <Button onClick={handleMessage} disabled={openingMessage} className="h-11 gap-2 font-medium">
                {openingMessage ? <Loader2 className="h-4 w-4 animate-spin" /> : <MessageCircle className="h-4 w-4" />}
                Message
              </Button>
            ) : friendshipStatus === "pending_sent" ? (
              <Button variant="secondary" className="h-11 gap-2" aria-label="Cancel friend request" onClick={() => { const request = sentRequests.find(row => row.user_id === userId); if (request) void cancelRequest(request.id); }}>
                <Check className="h-4 w-4" />
                Cancel request
              </Button>
            ) : friendshipStatus === "pending_received" ? (
              <Button className="h-11 gap-2" onClick={() => { const request = pendingRequests.find(row => row.user_id === userId); if (request) void acceptRequest(request.id); }}><Check className="h-4 w-4" />Accept request</Button>
            ) : friendshipStatus === "blocked" ? (
              <Button disabled variant="secondary" className="h-11">Connection unavailable</Button>
            ) : (
              <Button
                onClick={() => auth.isAuthenticated ? userId && sendFriendRequest(userId, { ...profile, gender: null }) : signInToConnect()}
                className="h-11 gap-2 font-medium"
              >
                <UserPlus className="h-4 w-4" />
                Add friend
              </Button>
            )}
            <Button onClick={handleShare} variant="outline" className="h-11 gap-2">
              <Share2 className="h-4 w-4" />
              Share
            </Button>
          </div>
        )}

        {/* Play style */}
        {(profile.handedness || profile.play_side) && (
          <div
            className="opacity-0 animate-fade-up"
            style={{ animationDelay: "180ms", animationFillMode: "forwards" }}
          >
            <SectionHeader label="Play Style" />
            <div className="flex flex-wrap gap-2">
              {profile.handedness && (
                <PlayStyleChip
                  icon={<Hand className="w-4 h-4" />}
                  label={profile.handedness}
                  description={`This player uses their ${profile.handedness.toLowerCase()} hand as their dominant hand.`}
                />
              )}
              {profile.play_side && (
                <PlayStyleChip
                  icon={<Target className="w-4 h-4" />}
                  label={`${profile.play_side}-dominant`}
                  description={`This player typically plays on the ${profile.play_side.toLowerCase()} side of the court.`}
                />
              )}
            </div>
            {(profile.paddle_brand || profile.paddle_model) && (
              <p className="text-xs text-muted-foreground mt-3">
                Paddle: {profile.paddle_brand} {profile.paddle_model}
              </p>
            )}
          </div>
        )}

        {/* Skill self-assessment — distinct from the Performance Rating above.
            Feature-flagged; renders its own entry prompt on the owner's profile. */}
        {userId && (
          <SkillProfileSection userId={userId} isSelf={!!isSelf} />
        )}

        {/* Highlights */}
        <div
          className="opacity-0 animate-fade-up"
          style={{ animationDelay: "240ms", animationFillMode: "forwards" }}
        >
          <SectionHeader label="Highlights" />
          <HighlightsStrip highlights={highlights} />
        </div>

        {/* Recent matches */}
        <div
          className="opacity-0 animate-fade-up"
          style={{ animationDelay: "300ms", animationFillMode: "forwards" }}
        >
          {/* When viewing someone else, RLS only returns matches the viewer
              shared with them — so this is "matches together", not their full
              history (which the stat grid above reflects via the public view).
              Label it honestly so it doesn't contradict the visible count. */}
          <SectionHeader
            label={isSelf || matchesComplete ? "Recent matches" : "Matches together"}
            count={recentMatches.length}
          />
          {recentMatches.length === 0 ? (
            <div className="rounded-2xl border border-border/60 bg-card p-8 text-center">
              <div className="mx-auto h-10 w-10 rounded-full bg-muted flex items-center justify-center mb-3">
                <Hash className="h-5 w-5 text-muted-foreground" />
              </div>
              <p className="text-sm text-muted-foreground">
                {isSelf || matchesComplete ? "No matches yet." : "No matches with this player yet."}
              </p>
            </div>
          ) : (
            <>
              {/* W/L streak dots */}
              <div className="flex gap-1.5 mb-3 overflow-x-auto scrollbar-hide">
                {recentMatches.map((m) => (
                  <div
                    key={`dot-${m.id}`}
                    className={cn(
                      "flex-shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold",
                      m.won
                        ? "bg-primary text-primary-foreground"
                        : "bg-destructive/80 text-destructive-foreground",
                    )}
                  >
                    {m.won ? "W" : "L"}
                  </div>
                ))}
              </div>
              <div className="space-y-3">
                {recentMatches.map((m) => (
                  <PremiumMatchCard
                    key={m.id}
                    perspective="other"
                    matchId={m.id}
                    matchDate={m.match_date}
                    team1Score={m.team1_score}
                    team2Score={m.team2_score}
                    myTeam={m.my_team}
                    won={m.won}
                    playerId={userId}
                    playerName={displayName}
                    playerAvatarUrl={profile.avatar_url}
                    partnerName={m.partner_name}
                    partnerId={m.partner_id}
                    partnerAvatarUrl={m.partner_avatar_url}
                    opponent1Name={m.opponent1_name}
                    opponent1Id={m.opponent1_id}
                    opponent1AvatarUrl={m.opponent1_avatar_url}
                    opponent2Name={m.opponent2_name}
                    opponent2Id={m.opponent2_id}
                    opponent2AvatarUrl={m.opponent2_avatar_url}
                    ratingChange={m.rating_change}
                    courtName={m.court_name}
                    source={m.source}
                    verifiedCount={m.verified_count}
                    totalPlayers={m.total_players}
                    isCurrentUserVerified={false}
                    showVerifyActions={false}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default ViewProfile;
