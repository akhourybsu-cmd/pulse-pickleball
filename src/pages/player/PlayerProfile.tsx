import { isVenueCommunitiesEnabled } from "@/lib/venues/featureFlag";
import { useAuthState } from "@/hooks/useAuthState";
import { useQuery } from "@tanstack/react-query";
import { withAuthDeadline } from "@/lib/authDeadline";
import { playerProfileUrl, shareLink } from "@/lib/share";
import { useState, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getPlatformAccess } from "@/lib/permissions";
import { toast } from "sonner";
import { InstallAppButton } from "@/components/InstallAppButton";
import { Button } from "@/components/ui/button";
import {
  Activity,
  Compass,
  User as UserIcon,
  UserRoundCheck,
  Ban,
  Repeat2,
  Bell,
  Users,
  MessageSquare,
  Calendar,
  ClipboardList,
  Download,
  LogOut,
  ChevronRight,
  Pencil,
  Share2,
  UserPlus,
  HelpCircle,
  RefreshCw,
  Shield,
  CalendarDays,
  ListOrdered,
  Gauge,
  Trash2,
  Trophy,
  MapPin,
  CreditCard,
} from "lucide-react";
import { isSkillAssessmentEnabled } from "@/lib/skill/featureFlag";
import { cn } from "@/lib/utils";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { SkillAssessmentCTA } from "@/components/skill/SkillAssessmentCTA";
import { PlayerPageHeader, PlayerStatTile } from "@/components/layout/PlayerPageHeader";
import { GlassPanel } from "@/components/social/_shared";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

interface ProfileSummary {
  id: string;
  display_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  current_rating: number | null;
  total_matches: number | null;
  wins: number | null;
  losses: number | null;
  state: string | null;
  town: string | null;
}

interface HubLink {
  to: string;
  icon: typeof UserIcon;
  label: string;
  description: string;
}

const ACTIVITY_LINKS: HubLink[] = [
  {
    to: "/player/round-robins",
    icon: Repeat2,
    label: "My round robins",
    description: "Games you host or play in",
  },
  {
    to: "/player/my-events",
    icon: Calendar,
    label: "My Events",
    description: "Upcoming and past registrations",
  },
  {
    to: "/player/guests",
    icon: UserPlus,
    label: "My Guests",
    description: "Guest players you add to matches and events",
  },
];

// Leagues is reached from the persistent bottom-nav "Leagues" tab, so it is
// intentionally NOT duplicated as an Activity row here (one persistent entry
// point, no conflicting surfaces).

const COMMUNITY_LINKS: HubLink[] = [
  {
    to: "/player/friends",
    icon: UserRoundCheck,
    label: "Friends",
    description: "Find players and manage requests",
  },
  {
    to: "/player/community",
    icon: Users,
    label: "Community",
    description: "Your groups and local communities",
  },
  {
    to: "/player/messages",
    icon: MessageSquare,
    label: "Messages",
    description: "Your direct and community chats",
  },
];

const SKILL_ASSESSMENT_LINK: HubLink = {
  to: "/player/self-assessment",
  icon: Gauge,
  label: "Skill self-assessment",
  description: "Estimate your current level",
};

const ACCOUNT_LINKS: HubLink[] = [
  {
    to: "/player/payments",
    icon: CreditCard,
    label: "Payments & purchases",
    description: "Saved payment methods, subscriptions and purchase history",
  },
  {
    to: "/player/profile/edit",
    icon: Pencil,
    label: "Edit profile",
    description: "Name, avatar, location",
  },
  {
    to: "/onboarding/profile",
    icon: Compass,
    label: "PULSE quick start",
    description: "Review your profile, rating and ways to play",
  },
  {
    to: "/player/profile/notifications",
    icon: Bell,
    label: "Notifications & privacy",
    description: "Alerts and who can message you",
  },
  {
    to: "/player/profile/security",
    icon: Shield,
    label: "Sign-in & security",
    description: "Password, two-factor protection and sign-in methods",
  },
  {
    to: "/player/profile/blocked",
    icon: Ban,
    label: "Blocked players",
    description: "Review your list and unblock players",
  },
  {
    to: "/player/profile/data-export",
    icon: Download,
    label: "Export data",
    description: "Download your profile and activity records",
  },
  {
    to: "/faq",
    icon: HelpCircle,
    label: "Help & FAQ",
    description: "Guides and answers",
  },
  {
    to: "/delete-account",
    icon: Trash2,
    label: "Delete account",
    description: "Permanently remove your account",
  },
];

/**
 * Phase 5 — Profile rebuilt as the player's command center.
 *
 * Layout:
 *   • PlayerPageHeader (shared across all four player tabs)
 *   • Identity hero card — same PlayerIdentityCard used on Home, so the
 *     player sees the same self-portrait in both places. Stats + rating
 *     + win rate ring + location.
 *   • "Share your PULSE" CTA — Web Share API w/ clipboard fallback.
 *   • Grouped hub links via SectionHeader (Activity / Community / Account).
 *   • Admin row — refresh stats + admin dashboard shortcut, only when
 *     the user is a platform admin. Migrated from HomeFooterUtilities.
 *   • Demoted sign-out at the bottom.
 */
export default function PlayerProfile() {
  const navigate = useNavigate();
  const { user, profile: authProfile } = useAuthState();
  const userId = user?.id;
  const signOutLock = useRef(false);
  const [signingOut, setSigningOut] = useState(false);
  const summary = useQuery({
    queryKey: ["player-profile", userId],
    enabled: !!userId,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
    placeholderData: authProfile?.id === userId ? authProfile : undefined,
    queryFn: async () => {
      const { data, error } = await withAuthDeadline((signal) =>
        supabase
          .from("profiles")
          .select(
            "id, display_name, full_name, avatar_url, current_rating, total_matches, wins, losses, state, town"
          )
          .eq("id", userId!)
          .abortSignal(signal)
          .single()
      );
      if (error) throw error;
      return data as ProfileSummary;
    },
  });
  const admin = useQuery({
    queryKey: ["profile-admin", userId],
    enabled: !!userId,
    queryFn: () => withAuthDeadline(signal => getPlatformAccess(userId!, signal)),
    staleTime: 0, gcTime: 0,
    retry: false,
  });
  const profile = summary.data;
  const loading = summary.isLoading;
  const showAdminLink = !admin.isError && (admin.data === 'granted' || admin.data === 'setup');
  const refreshing = summary.isFetching;
  const accountLinks = isSkillAssessmentEnabled()
    ? [SKILL_ASSESSMENT_LINK, ...ACCOUNT_LINKS]
    : ACCOUNT_LINKS;

  const activityLinks = isVenueCommunitiesEnabled() ? [
    ...ACTIVITY_LINKS,
    { to: "/player/bookings", icon: CalendarDays, label: "My bookings", description: "Court reservations and venue sessions" },
  ] : ACTIVITY_LINKS;

  const handleSignOut = async () => {
    if (signOutLock.current) return;
    signOutLock.current = true;
    setSigningOut(true);
    try {
      const { error } = await withAuthDeadline(() => supabase.auth.signOut());
      if (error) throw error;
      navigate("/");
    } catch {
      toast.error("Could not sign out. Please try again.");
    } finally {
      signOutLock.current = false;
      setSigningOut(false);
    }
  };

  const handleRefreshStats = async () => {
    const result = await summary.refetch();
    if (result.error) toast.error("Could not refresh stats. Please try again.");
    else toast.success("Stats refreshed");
  };

  const handleShare = async () => {
    if (!profile?.id) {
      toast.error("Profile not ready yet");
      return;
    }
    const url = playerProfileUrl(profile.id);
    const name =
      profile.display_name || profile.full_name || "My PULSE profile";
    try {
      const result = await shareLink({
        title: `Check out ${name} on PULSE Pickleball`,
        url,
      });
      if (result === "copied") toast.success("Profile link copied");
    } catch {
      toast.error("Could not share the profile. Please try again.");
    }
  };

  const locationStr =
    [profile?.town, profile?.state].filter(Boolean).join(", ") || null;
  const profileName =
    profile?.display_name ||
    profile?.full_name ||
    (loading ? "Profile" : "Your profile");
  const profileInitials = profileName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const renderLinkGroup = (links: HubLink[]) => (
    <GlassPanel className="min-w-0 max-w-full">
      {links.map((link) => {
        const Icon = link.icon;
        return (
          <Link
            key={link.to}
            to={link.to}
            state={link.to === "/onboarding/profile" ? { fromProfile: true } : undefined}
            className={cn(
              "group flex min-h-[68px] min-w-0 w-full items-center gap-3.5 px-3.5 py-3 text-left transition-[transform,background-color] hover:bg-primary/10 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary motion-reduce:transform-none",
              link.to === "/delete-account" && "hover:bg-destructive/5"
            )}
          >
            <div
              className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-amber-900 transition-colors group-hover:bg-primary/20 dark:text-amber-300",
                link.to === "/delete-account" &&
                  "bg-destructive/10 text-red-800 group-hover:bg-destructive/15 dark:text-red-300"
              )}
            >
              <Icon className="h-5 w-5" aria-hidden />
            </div>
            <div className="flex-1 min-w-0">
              <div
                className={cn(
                  "break-words font-semibold leading-tight",
                  link.to === "/delete-account" && "text-red-800 dark:text-red-300"
                )}
              >
                {link.label}
              </div>
              <div className="mt-0.5 break-words text-xs leading-relaxed text-muted-foreground">
                {link.description}
              </div>
            </div>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground motion-safe:group-hover:translate-x-0.5 motion-safe:transition-transform" />
          </Link>
        );
      })}
    </GlassPanel>
  );

  return (
    <div
      data-testid="profile-page"
      className="player-page player-profile min-h-screen"
    >
      {summary.isError && (
        <div role="alert" className="mx-auto max-w-3xl px-4 py-3 text-sm">
          Couldn’t refresh your profile.{" "}
          <Button variant="link" onClick={() => void summary.refetch()}>
            Try again
          </Button>
        </div>
      )}
      <PlayerPageHeader
        title={profileName}
        avatar={
          <Avatar data-testid="profile-identity" className="h-12 w-12 shrink-0 rounded-2xl border-2 border-amber-300/70 shadow-sm sm:h-14 sm:w-14">
            <AvatarImage src={profile?.avatar_url || undefined} alt="" />
            <AvatarFallback className="rounded-2xl bg-slate-900 font-bold text-amber-300">
              {profileInitials}
            </AvatarFallback>
          </Avatar>
        }
        subtitle={locationStr && (
          <p className="mt-1 flex min-w-0 items-start gap-1 text-xs text-white/80 sm:text-sm">
            <MapPin aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="min-w-0 break-words">{locationStr}</span>
          </p>
        )}
        action={
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={() => navigate("/player/profile/edit")}
            className="w-11"
            aria-label="Edit profile"
          >
            <Pencil className="h-[18px] w-[18px]" />
          </Button>
        }
      >
        <div
          data-testid="profile-stats"
          className="mt-3 grid min-w-0 max-w-2xl grid-cols-3 gap-2 profile-stats"
        >
          <PlayerStatTile
            icon={Gauge}
            label="Rating"
            value={
              profile?.current_rating ? profile.current_rating.toFixed(2) : "—"
            }
            accent
          />
          <PlayerStatTile
            icon={Trophy}
            label="Matches"
            value={String(profile?.total_matches || 0)}
          />
          <PlayerStatTile
            icon={ClipboardList}
            label="Record"
            value={`${profile?.wins || 0}–${profile?.losses || 0}`}
          />
        </div>
        <div className="mt-4 grid max-w-md grid-cols-2 gap-2">
          <Button asChild className="play-action h-auto min-h-12 gap-1.5 whitespace-normal rounded-full px-2 text-[13px] sm:text-sm">
            <Link to="/player/pulse"><Activity aria-hidden />Player Pulse</Link>
          </Button>
          <Button
            onClick={handleShare}
            variant="outline"
            className="h-auto min-h-12 gap-1.5 whitespace-normal rounded-full border-white/25 bg-white/10 px-2 text-[13px] font-semibold text-white hover:bg-white/15 hover:text-white sm:text-sm"
            disabled={loading || !profile?.id}
          >
            <Share2 aria-hidden /> Share profile
          </Button>
        </div>
      </PlayerPageHeader>

      <div className="min-w-0">
        {/* A zero-minimum mobile track prevents long menu copy sizing the page wider than the viewport. */}
        <div
          data-testid="profile-menu-grid"
          className="grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)] lg:items-start xl:gap-10"
        >
          <div className="min-w-0 space-y-7">
            <SkillAssessmentCTA userId={userId} />

            <div>
              <SectionHeader label="Activity" />
              {renderLinkGroup(activityLinks)}
            </div>

            {/* Community group */}
            <div>
              <SectionHeader label="People & communities" />
              {renderLinkGroup(COMMUNITY_LINKS)}
            </div>
          </div>
          <div className="min-w-0 space-y-7">
            <div>
              <SectionHeader label="Profile & preferences" />
              {renderLinkGroup(
                accountLinks.filter(
                  (link) =>
                    ![
                      "/faq",
                      "/delete-account",
                      "/player/profile/data-export",
                      "/player/payments",
                    ].includes(link.to)
                )
              )}
            </div>
            <div>
              <SectionHeader label="Purchases & support" />
              {renderLinkGroup(
                ACCOUNT_LINKS.filter((link) =>
                  [
                    "/player/payments",
                    "/faq",
                    "/player/profile/data-export",
                  ].includes(link.to)
                )
              )}
            </div>
            <div>
              <SectionHeader label="Account controls" />
              <InstallAppButton />
              {renderLinkGroup(
                ACCOUNT_LINKS.filter((link) => link.to === "/delete-account")
              )}
            </div>

            {/* The pinned owner can also reach two-step setup here. */}
            {showAdminLink && (
              <div>
                <SectionHeader label="Admin" />
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3 space-y-2">
                  <Link
                    to="/admin"
                    className="w-full min-h-11 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-background/60 motion-safe:active:scale-[0.99] motion-safe:transition-colors text-left"
                  >
                    <Shield className="h-4 w-4 text-primary shrink-0" />
                    <span className="text-sm font-medium flex-1">
                      Admin dashboard
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
                  </Link>

                  <Link
                    to="/events"
                    className="w-full min-h-11 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-background/60 motion-safe:active:scale-[0.99] motion-safe:transition-colors text-left"
                  >
                    <CalendarDays className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-sm font-medium flex-1">
                      Events manager
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
                  </Link>

                  <Link
                    to="/session/queue"
                    className="w-full min-h-11 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-background/60 motion-safe:active:scale-[0.99] motion-safe:transition-colors text-left"
                  >
                    <ListOrdered className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-sm font-medium flex-1">
                      Session queue
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/60" />
                  </Link>

                  <button
                    onClick={handleRefreshStats}
                    disabled={refreshing}
                    className="w-full min-h-11 flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-background/60 motion-safe:active:scale-[0.99] motion-safe:transition-colors text-left disabled:opacity-50"
                  >
                    <RefreshCw
                      className={cn(
                        "h-4 w-4 text-muted-foreground shrink-0",
                        refreshing && "animate-spin"
                      )}
                    />
                    <span className="text-sm font-medium flex-1">
                      {refreshing ? "Refreshing…" : "Refresh stats"}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Demoted sign-out */}
            <div>
              <Button
                variant="ghost"
                className="w-full text-muted-foreground hover:text-destructive hover:bg-destructive/5"
                disabled={signingOut}
                onClick={handleSignOut}
              >
                <LogOut className="h-4 w-4 mr-2" />
                {signingOut ? "Signing out…" : "Sign out"}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
