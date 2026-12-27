import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useViewState } from "@/hooks/useNavigationTrail";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { VenueRoundRobinContext } from "@/components/venue/VenueRoundRobinContext";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { getErrorCode, getErrorMessage } from "@/lib/getErrorMessage";
import { withReadDeadline } from "@/lib/roundRobin/readDeadline";
import { useRoundRobinAction } from "@/hooks/useRoundRobinAction";
import { useRoundRobinLiveUpdates } from "@/hooks/useRoundRobinLiveUpdates";
import { roundRobinEditError } from "@/lib/roundRobin/editGuidance";
import { RoundRobinPendingAction } from "@/components/round-robin/RoundRobinPendingAction";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { RRLeftSidebar, RRRightSidebar } from "@/components/roundrobin/RoundRobinManageSidebars";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Trophy, AlertCircle, Trash2, Ban, CheckCircle, Edit, Users, UserMinus, Zap, RefreshCw, ShieldCheck, Send } from "lucide-react";
import { motion, MotionConfig } from "framer-motion";
import { ScheduleRoundCarousel } from "@/components/round-robin/ScheduleRoundCarousel";
import { TeamNamesStack } from "@/components/round-robin/TeamNamesStack";

import { toast } from "sonner";

import { EditEventDialog } from "@/components/round-robin/EditEventDialog";
import { useRoundSelection } from "@/components/round-robin/useRoundSelection";
import { RoundIndex } from "@/components/round-robin/RoundIndex";
import { shareRoundRobin } from "@/lib/roundRobin/sharing";
import { GuestInviteDialog } from "@/components/round-robin/GuestInviteDialog";
import { WhatsNextBanner } from "@/components/round-robin/WhatsNextBanner";
import { RoundRobinTopBar } from "@/components/round-robin/RoundRobinTopBar";
import { RoundRobinHostHero } from "@/components/round-robin/RoundRobinHostHero";
import { OrganizerCommandCenter } from "@/components/round-robin/OrganizerCommandCenter";
import { HostControlsMenu } from "@/components/round-robin/HostControlsMenu";
import type { RosterAdjustment } from "../../supabase/functions/_shared/roundRobin/rosterAdjustment";
import type { PickerPlayer } from "@/components/round-robin/PlayerPickerSheet";
import { PlayerManagementDialog } from "@/components/round-robin/PlayerManagementDialog";
import { CourtsRoundsDialog } from "@/components/round-robin/CourtsRoundsDialog";
import { ScheduleImpactPreview } from "@/components/round-robin/ScheduleImpactPreview";
import { ScheduleEditorDialog } from "@/components/round-robin/ScheduleEditorDialog";
import { ScoreManagementDialog } from "@/components/round-robin/ScoreManagementDialog";
import { AuditHistoryDialog, type AuditEntry } from "@/components/round-robin/AuditHistoryDialog";
import { EditNotifications } from "@/components/round-robin/EditNotifications";
import { PlayerRoundRobinView } from "@/components/round-robin/PlayerRoundRobinView";
import { PageHeader } from "@/components/PageHeader";
import { useQueryClient } from "@tanstack/react-query";
import { ScoreAction } from "@/components/round-robin/ScoreAction";
import { CompletionReviewDialog } from "@/components/round-robin/CompletionReviewDialog";
import { completionReview } from "@/lib/roundRobin/completionReview";
import { commandRoundAction, canScoreCommandMatch } from "@/lib/roundRobin/commandCenter";
import { courtReviewKey, currentCourtDrafts, scoreSubmission, type CourtDrafts } from "@/lib/roundRobin/scoreSubmission";
import { cn } from "@/lib/utils";
import {
  findParticipantLiveMatch,
  type LiveMatchRow,
  type ActiveMatchResolutionKind,
} from "@/lib/roundRobin/activeMatch";
import { ActiveMatchResolutionDialog } from "@/components/round-robin/ActiveMatchResolutionDialog";
import { resolveRRParticipant } from "@/lib/roundRobin/resolveParticipant";
import { countsTowardScore } from "@/lib/roundRobin/standings";
import { buildPlayerEventSnapshot } from "@/lib/roundRobin/playerEventSnapshot";
import { EventStandings } from "@/components/round-robin/EventStandings";
import { EventRoster } from "@/components/round-robin/EventRoster";
import { RoundScheduleSummary, RestingPlayers } from "@/components/round-robin/RoundScheduleSummary";
import { suggestRounds } from "@/lib/roundRobinFairness";
import { isPlatformAdmin } from "@/lib/permissions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { resolvePlayerInitials } from "@/lib/matchDisplay";
import { ThemeToggle } from "@/components/ThemeToggle";
import { startPulseActivity } from "@/components/ui/pulse-activity";
import {
  planScheduleAdjustment,
  type ScheduleAdjustmentPlan,
  type ScheduleSubstitution,
} from "@/lib/roundRobin/scheduleAdjustment";
import {
  seatsOf,
  type CoreMatch,
  type EventFormat,
  type SeatId,
} from "@/lib/roundRobin/scheduleCore";
import { participantGenderEligibility } from "@/lib/roundRobin/participantGender";
import { fetchCanonicalRoundRobinSchedule } from "@/lib/roundRobin/fetchScheduleRows";
import { useAuthState } from "@/hooks/useAuthState";
import { draftCourtsReady, scheduleMatchLabel } from "@/lib/roundRobin/scheduleDisplay";
import { roundProgress } from "@/lib/roundRobin/roundProgress";


import { EventTabs } from "@/components/round-robin/EventTabs";

interface Event {
  venue_id?: string | null;
  id: string;
  name: string;
  date: string;
  start_time: string | null;
  location: string | null;
  notes: string | null;
  organizer_id: string;
  num_courts: number;
  num_rounds: number;
  games_per_player?: number;
  equal_games?: boolean;
  current_round: number | null;
  status: "draft" | "live" | "completed" | "voided";
  rating_eligible: boolean;
  rating_type: "ladder" | "league" | "playoffs" | "casual";
  format?: EventFormat;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  voided: boolean;
  registration_deadline?: string | null;
  registration_mode?: string | null;
  max_players?: number | null;
  /** Auto-generated invite code for invite-only events (XYZ-ABCD format).
   *  Surfaced to the host so they can share it with players. */
  invite_code?: string | null;
  group_id?: string | null;
  /** When true, this event accepts guest_players and is excluded from PULSE
   *  Ratings. Surfaced in the hero so the host always sees why. */
  allow_guests?: boolean;
  /** Incremented by every transactional schedule mutation. */
  schedule_version: number;

}

interface Player {
  id: string;
  event_id: string;
  player_id: string | null;
  guest_player_id: string | null;
  guest_name: string | null;
  joined_at: string;
  registration_status?: string | null;
  active: boolean;
  status?: string;
  effective_round?: number | null;
  schedule_game_credit?: number | null;
  schedule_first_eligible_round?: number | null;
  profiles: {
    id: string;
    full_name: string | null;
    display_name: string | null;
    avatar_url?: string | null;
    current_rating?: number | null;
    gender?: string | null;
  } | null;
  guest_players?: {
    id: string;
    display_name: string;
    linked_user_id: string | null;
    email?: string | null;
    gender?: string | null;
    /** Linked profile gender takes precedence over the saved-guest fallback. */
    effective_gender?: string | null;
  } | null;
}

interface RosterAdditionInput {
  playerId: string | null;
  guestPlayerId?: string | null;
  guestName?: string;
}


interface ScheduleMatch {
  id: string;
  event_id: string;
  round_no: number;
  court_no: number;
  a1_player_id: string | null;
  a2_player_id: string | null;
  b1_player_id: string | null;
  b2_player_id: string | null;
  a1_guest_id: string | null;
  a2_guest_id: string | null;
  b1_guest_id: string | null;
  b2_guest_id: string | null;
  a1_profile?: { display_name?: string | null; full_name?: string | null; avatar_url?: string | null } | null;
  a2_profile?: { display_name?: string | null; full_name?: string | null; avatar_url?: string | null } | null;
  b1_profile?: { display_name?: string | null; full_name?: string | null; avatar_url?: string | null } | null;
  b2_profile?: { display_name?: string | null; full_name?: string | null; avatar_url?: string | null } | null;
  a1_guest?: { display_name?: string | null; linked_user_id?: string | null } | null;
  a2_guest?: { display_name?: string | null; linked_user_id?: string | null } | null;
  b1_guest?: { display_name?: string | null; linked_user_id?: string | null } | null;
  b2_guest?: { display_name?: string | null; linked_user_id?: string | null } | null;
  is_bye: boolean;
  team1_score: number | null;
  team2_score: number | null;
  match_id: string | null;
  locked_at?: string | null;
  voided_at?: string | null;
  superseded_by_schedule_id?: string | null;
  abandoned?: boolean | null;
  abandoned_reason?: string | null;
}

/**
 * Small side-by-side avatar pair for a team on the schedule card.
 * Registered players show their uploaded avatar; anyone without one
 * (guests, no-photo players) falls back to initials. Kept compact
 * (h-6 w-6) so it doesn't crowd the dense court cards.
 */
function SeatAvatars({
  seats,
}: {
  seats: { name: string; avatarUrl: string | null }[];
}) {
  return (
    <div className="flex -space-x-1.5 shrink-0 max-[375px]:hidden" aria-hidden>
      {seats.map((s, i) => (
        <Avatar key={i} className="h-6 w-6 ring-2 ring-card">
          {s.avatarUrl && <AvatarImage src={s.avatarUrl} alt="" />}
          <AvatarFallback className="text-[9px] font-semibold bg-muted">
            {resolvePlayerInitials(s.name)}
          </AvatarFallback>
        </Avatar>
      ))}
    </div>
  );
}

export default function RoundRobinDetail() {
  const { id } = useParams();
  const { user } = useAuthState();
  return <RoundRobinWorkspace key={`${id}:${user?.id}`} />;
}

function RoundRobinWorkspace() {
  const eventAction = useRoundRobinAction();
  const queryClient = useQueryClient();
  const { id, groupId } = useParams();
  const { user: authUser } = useAuthState();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const venueGroup = groupId ?? searchParams.get("venueGroup");
  const backHref = venueGroup ? `/player/community/group/${encodeURIComponent(venueGroup)}/competitions` : "/player/round-robins";
  const back = useReturnNavigation(backHref, venueGroup ? "Venue competitions" : "Round robins");
  const [loading, setLoading] = useState(true);
  const [event, setEvent] = useState<Event | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [schedule, setSchedule] = useState<ScheduleMatch[]>([]);
  const [userId, setUserId] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [isOrganizer, setIsOrganizer] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isParticipant, setIsParticipant] = useState(false);
  // Controlled tab state — lets the custom strip animate a sliding
  // underline indicator (the uncontrolled shadcn TabsList can't).
  const [selectedTab, setActiveTab] = useViewState<"schedule" | "players" | "standings" | null>(`round-robin-tab:${id}`, null);
  const activeTab = selectedTab ?? (event?.status === "completed" ? "standings" : "schedule");
  const panels = useRef<HTMLDivElement>(null);
  const openTab = (tab: typeof activeTab) => {
    setActiveTab(tab);
    const section = panels.current;
    if (!section) return;
    const top = section.getBoundingClientRect().top;
    const barHeight = section.closest(".rr-event-page")?.querySelector(".rr-event-topbar")?.getBoundingClientRect().bottom ?? 0;
    if (top < barHeight || top > window.innerHeight * .6) {
      section.scrollIntoView({ block: "start", behavior: "instant" });
    }
  };
  const [playerSearch, setPlayerSearch] = useViewState(`round-robin-search:${id}`, "");
  const [storedScores, setScores] = useViewState<CourtDrafts>(`round-robin-scores:${authUser?.id}:${id}`, {});
  const scores = useMemo(() => currentCourtDrafts(storedScores, schedule), [storedScores, schedule]);
  useEffect(() => {
    if (event?.id !== id || !schedule.length || scores === storedScores) return;
    // Discard invalidated drafts even if a later correction restores the same seats.
    setScores(previous => currentCourtDrafts(previous, schedule));
  }, [id, event?.id, schedule, scores, storedScores, setScores]);
  const [savingScore, setSavingScore] = useState<string | null>(null);
  const scoreActionRef = useRef(false);
  const startingEventRef = useRef(false);
  const [startingEvent, setStartingEvent] = useState(false);
  const deletingEventRef = useRef(false);
  const [deletingEvent, setDeletingEvent] = useState(false);
  const [closingRound, setClosingRound] = useState(false);
  const closingRoundRef = useRef(false);
  const completingEventRef = useRef(false);
  const [reviewKey, setReviewKey] = useState<string | null>(null);
  const [completingEvent, setCompletingEvent] = useState(false);
  const fetchRequestRef = useRef(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const lastEventReadRef = useRef<{ event?: Event; manager?: boolean; version: number; rows: ScheduleMatch[]; error: unknown }>({ version: 0, rows: [], error: new Error("Refresh the event before editing.") });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [regenConfirmOpen, setRegenConfirmOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<'void' | 'hard'>('void');
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [removeReview, setRemoveReview] = useState<{ id: string; name: string; version: number; allowBalanced?: boolean } | null>(null);
  const [playerManagementOpen, setPlayerManagementOpen] = useState(false);
  const [courtsRoundsOpen, setCourtsRoundsOpen] = useState(false);
  const [scheduleEditorOpen, setScheduleEditorOpen] = useState(false);
  const [scoreManagementRound, setScoreManagementRound] = useState<number | null>(null);
  const [auditHistoryOpen, setAuditHistoryOpen] = useState(false);
  const [repairingSchedule, setRepairingSchedule] = useState(false);
  const [scheduleRepairError, setScheduleRepairError] = useState<string | null>(null);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [inviteGuest, setInviteGuest] = useState<{ id: string; name: string; email: string | null } | null>(null);
  // When an organizer pulls a player who is currently ON COURT in the live
  // round, we collect an explicit decision about that in-progress game before
  // touching the roster (the RPC requires it). `run` is the continuation that
  // actually applies the change once the host picks a resolution.
  const [activeMatchPrompt, setActiveMatchPrompt] = useState<{
    participantName: string;
    courtNo: number;
    isScored: boolean;
    canAbandon: boolean;
    team1Score: number | null;
    team2Score: number | null;
    run: (kind: ActiveMatchResolutionKind) => Promise<void>;
    cancel: () => void;
  } | null>(null);
  const [resolvingActiveMatch, setResolvingActiveMatch] = useState(false);

  const fetchAuditHistory = useCallback(async () => {
    if (!id) return;

    const { data, error } = await supabase
      .from("round_robin_audit")
      .select("id, change_type, editor_id, changes, created_at, reason")
      .eq("event_id", id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching audit history:", getErrorCode(error), getErrorMessage(error));
      return;
    }

    // Do not depend on a cross-table embed here. The external Supabase
    // project cannot infer every relationship through profiles_public, which
    // made the whole audit request fail after cutover.
    const editorIds = [...new Set((data ?? []).map((entry) => entry.editor_id).filter(Boolean))] as string[];
    const { data: editorProfiles, error: profileError } = editorIds.length > 0
      ? await supabase
          .from("profiles_public")
          .select("id, display_name, full_name")
          .in("id", editorIds)
      : { data: [], error: null };

    if (profileError) {
      console.error("Error fetching audit editors:", profileError);
    }
    const editorsById = new Map(
      (editorProfiles ?? []).map((profile) => [profile.id, profile.display_name || profile.full_name]),
    );

    const formattedEntries = (data ?? []).map((entry) => ({
      ...entry,
      editor_name: editorsById.get(entry.editor_id) || "Unknown",
    }));

    setAuditEntries(formattedEntries);
  }, [id]);

  useEffect(() => {
    if (auditHistoryOpen) void fetchAuditHistory();
  }, [auditHistoryOpen, fetchAuditHistory]);

  const readEventDetails = useCallback(async () => {
    if (!id || !authUser) return;
    const request = ++fetchRequestRef.current;
    try {
      await withReadDeadline(async (signal) => {
        // AuthGuard owns session redirects. A transient network failure while
        // refreshing scores is not a sign-out; the database still enforces RLS.
        const user = authUser;
        setUserId(user.id);

        // Keep the base reads independent and portable. Cross-table embeds
        // through profiles_public worked in Lovable's PostgREST schema cache but
        // fail on the external Supabase project, zeroing the roster and schedule.
        const [adminFlag, eventResult, playersResult, scheduleData, managerResult] = await Promise.all([
          isPlatformAdmin(user.id, signal),
          supabase
            .from("round_robin_events")
            .select("*")
            .eq("id", id)
            .abortSignal(signal).single(),
          supabase
            .from("round_robin_players")
            .select("*")
            .eq("event_id", id).abortSignal(signal),
          fetchCanonicalRoundRobinSchedule(supabase, id!, signal),
          supabase.rpc("can_manage_round_robin", { p_event: id }).abortSignal(signal),
        ]);

        const { data: eventData, error: eventError } = eventResult;
        if (eventError) throw eventError;
        if (managerResult.error) throw managerResult.error;

        const { data: playersData, error: playersError } = playersResult;
        if (playersError) throw playersError;

        const rawPlayers = (playersData ?? []) as unknown as Player[];
        const rawSchedule = (scheduleData ?? []) as unknown as ScheduleMatch[];
        const profileIds = new Set<string>();
        const guestIds = new Set<string>();

        rawPlayers.forEach((player) => {
          if (player.player_id) profileIds.add(player.player_id);
          if (player.guest_player_id) guestIds.add(player.guest_player_id);
        });
        rawSchedule.forEach((match) => {
          [match.a1_player_id, match.a2_player_id, match.b1_player_id, match.b2_player_id]
            .forEach((playerId) => { if (playerId) profileIds.add(playerId); });
          [match.a1_guest_id, match.a2_guest_id, match.b1_guest_id, match.b2_guest_id]
            .forEach((guestId) => { if (guestId) guestIds.add(guestId); });
        });

        const [profilesResult, guestsResult] = await Promise.all([
          profileIds.size > 0
            ? supabase
                .from("profiles_public")
                .select("id, full_name, display_name, avatar_url, gender, current_rating")
                .in("id", [...profileIds]).abortSignal(signal)
            : Promise.resolve({ data: [], error: null }),
          guestIds.size > 0
            ? supabase
                .from("guest_players")
                .select(managerResult.data === true
                  ? "id, display_name, linked_user_id, email, gender"
                  : "id, display_name, linked_user_id, gender")
                .in("id", [...guestIds]).abortSignal(signal)
            : Promise.resolve({ data: [], error: null }),
        ]);
        // Roster identities decorate the already-loaded event data. If a
        // migrated view or guest policy is unavailable, keep the schedule and
        // roster usable with fallback labels instead of failing the whole page.
        if (profilesResult.error) console.error("Error hydrating round-robin profiles:", profilesResult.error);
        if (guestsResult.error) console.error("Error hydrating round-robin guests:", guestsResult.error);

        const profilesById = new Map(
          (profilesResult.data ?? []).map((profile) => [profile.id, profile]),
        );
        const missingLinkedProfileIds = [...new Set(
          (guestsResult.data ?? []).flatMap((guest) =>
            guest.linked_user_id && !profilesById.has(guest.linked_user_id)
              ? [guest.linked_user_id]
              : [],
          ),
        )];
        if (missingLinkedProfileIds.length > 0) {
          const { data: linkedProfiles, error: linkedProfilesError } = await supabase
            .from("profiles_public")
            .select("id, full_name, display_name, avatar_url, gender, current_rating")
            .in("id", missingLinkedProfileIds).abortSignal(signal);
          if (linkedProfilesError) {
            console.error("Error hydrating linked guest profiles:", linkedProfilesError);
          } else {
            (linkedProfiles ?? []).forEach((profile) => profilesById.set(profile.id, profile));
          }
        }
        const guestsById = new Map(
          (guestsResult.data ?? []).map((guest) => [
            guest.id,
            {
              ...guest,
              effective_gender:
                (guest.linked_user_id
                  ? profilesById.get(guest.linked_user_id)?.gender
                  : null) ?? guest.gender,
            },
          ]),
        );
        const hydratedPlayers: Player[] = rawPlayers.map((player) => ({
          ...player,
          profiles: player.player_id
            ? (profilesById.get(player.player_id) as Player["profiles"] | undefined) ?? null
            : null,
          guest_players: player.guest_player_id
            ? (guestsById.get(player.guest_player_id) as Player["guest_players"] | undefined) ?? null
            : null,
        }));
        const hydratedSchedule: ScheduleMatch[] = rawSchedule.map((match) => ({
          ...match,
          a1_profile: match.a1_player_id ? profilesById.get(match.a1_player_id) ?? null : null,
          a2_profile: match.a2_player_id ? profilesById.get(match.a2_player_id) ?? null : null,
          b1_profile: match.b1_player_id ? profilesById.get(match.b1_player_id) ?? null : null,
          b2_profile: match.b2_player_id ? profilesById.get(match.b2_player_id) ?? null : null,
          a1_guest: match.a1_guest_id ? guestsById.get(match.a1_guest_id) ?? null : null,
          a2_guest: match.a2_guest_id ? guestsById.get(match.a2_guest_id) ?? null : null,
          b1_guest: match.b1_guest_id ? guestsById.get(match.b1_guest_id) ?? null : null,
          b2_guest: match.b2_guest_id ? guestsById.get(match.b2_guest_id) ?? null : null,
        }));

        if (signal.aborted || request !== fetchRequestRef.current) return;
        setIsAdmin(adminFlag);
        setEvent(eventData as Event);
        setIsOrganizer(!managerResult.error && managerResult.data === true);
        setLoadError(null);
        lastEventReadRef.current = { event: eventData as Event, manager: managerResult.data === true, version: eventData.schedule_version ?? 0, rows: hydratedSchedule, error: null };
        setUpdatedAt(new Date());
        setPlayers(hydratedPlayers);
        setSchedule(hydratedSchedule);
        setIsParticipant(hydratedPlayers.some((player) => player.active &&
          (player.player_id === user.id || player.guest_players?.linked_user_id === user.id)));

        setLoading(false);
      });
    } catch (error: unknown) {
      if (request !== fetchRequestRef.current) return;
      setLoadError("Could not refresh the event. Reconnect to check the latest scores.");
      lastEventReadRef.current.error = error;
      console.error("Round-robin refresh failed:", getErrorCode(error), getErrorMessage(error));
      setLoading(false);
    }
  }, [id, authUser]);

  // An old event/account read must not commit after navigation or sign-out.
  useEffect(() => {
    return () => {
      fetchRequestRef.current += 1;
    };
  }, [readEventDetails]);
  const { refresh: fetchEventDetails, refreshing } = useRoundRobinLiveUpdates(id, authUser?.id, readEventDetails);
  const refreshForEdit = useCallback(async () => {
    await fetchEventDetails();
    if (lastEventReadRef.current.error) throw lastEventReadRef.current.error;
    return lastEventReadRef.current.version;
  }, [fetchEventDetails]);

  // Scoring/completion RPCs own rating effects. Reading an event is side-effect free.

  const handleGenerateSchedule = async () => {
    if (!event) return;

    const activePlayers = players.filter((player) => player.active !== false);
    if (activePlayers.length < 4) {
      toast.error("At least 4 players are required");
      return;
    }

    // Guests are now supported: just verify every seat has either a player or a guest.
    const unfilled = activePlayers.filter(
      (p) => !p.player_id && !(p as { guest_player_id?: string }).guest_player_id,
    );
    if (unfilled.length > 0) {
      toast.error("Every roster slot must be either a registered player or a guest.");
      return;
    }

    // Use the in-app review surface below instead of a browser-native confirm.
    // The preview and the eventual Edge call share the same planner inputs.
    setRegenConfirmOpen(true);
  };

  const handleStartEvent = eventAction.guardClick("Starting event…", async () => {
    if (!event || !readyToStart || startingEventRef.current || loadError || !isOrganizer || event.voided || event.status !== "draft") return;
    startingEventRef.current = true;
    setStartingEvent(true);
    try {
      const { data, error } = await supabase.rpc("rr_start_event", {
        p_event_id: event.id,
        p_expected_version: event.schedule_version ?? 0,
      });
      if (error) throw error;
      if (!data) throw new Error("Start was not confirmed. Refresh and try again.");
      toast.success((data as { already_started?: boolean }).already_started ? "Event is already live" : "Event started!");
      await fetchEventDetails();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to start event"));
      await fetchEventDetails();
    } finally {
      startingEventRef.current = false;
      setStartingEvent(false);
    }
  });

  const handleCloseRound = eventAction.guardClick("Advancing the round…", async (roundNo: number) => {
    if (!event || closingRoundRef.current || loadError || !isOrganizer || event.voided ||
        event.status !== "live" || roundNo !== currentRound || !progress.canClose || roundAction !== "advance") return;
    if (scoreActionRef.current) {
      toast.info("Wait for the score to finish saving before closing the round.");
      return;
    }
    closingRoundRef.current = true;
    setClosingRound(true);
    try {
      const { data: nextRound, error } = await supabase.rpc("rr_close_round", {
        p_event_id: event.id,
        p_expected_round: roundNo,
      });
      if (error) throw error;
      if (nextRound !== roundNo + 1) throw new Error("Round advancement was not confirmed. Refresh and try again.");
      // This is a server-confirmed change, not an optimistic advance. Keep it
      // visible even if roster hydration fails during the following refresh.
      fetchRequestRef.current += 1;
      setEvent(current => current?.id === event.id && (current.current_round ?? 1) === roundNo
        ? { ...current, current_round: nextRound }
        : current);
      toast.success(`Round ${roundNo} closed! Round ${nextRound} is now active.`);
      await fetchEventDetails();
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Could not close this round. Please retry."));
      console.error(error);
      await fetchEventDetails();
    } finally {
      closingRoundRef.current = false;
      setClosingRound(false);
    }
  });

  const getPlayerName = useCallback((playerId: string | null, matchData?: ScheduleMatch) => {
    if (!playerId) return "—";

    // Prefer joined data on the match row (handles both profiles and guests).
    if (matchData) {
      const seat =
        playerId === matchData.a1_player_id || playerId === matchData.a1_guest_id ? 'a1' :
        playerId === matchData.a2_player_id || playerId === matchData.a2_guest_id ? 'a2' :
        playerId === matchData.b1_player_id || playerId === matchData.b1_guest_id ? 'b1' :
        playerId === matchData.b2_player_id || playerId === matchData.b2_guest_id ? 'b2' : null;

      if (seat) {
        const profile = matchData[`${seat}_profile`];
        const guest = matchData[`${seat}_guest`];
        if (profile?.display_name || profile?.full_name) {
          return profile.display_name || profile.full_name;
        }
        if (guest?.display_name) return guest.linked_user_id ? guest.display_name : `${guest.display_name} (G)`;
      }
    }

    // Fallback to players array — id may be either a registered player_id or a guest_player_id.
    const player = players.find(
      (p) => p.player_id === playerId || p.guest_player_id === playerId,
    );
    if (player?.profiles?.display_name || player?.profiles?.full_name) {
      return player.profiles.display_name || player.profiles.full_name;
    }
    if (player?.guest_players?.display_name) {
      return player.guest_players.linked_user_id ? player.guest_players.display_name : `${player.guest_players.display_name} (G)`;
    }
    if (player?.guest_name) {
      return `${player.guest_name} (G)`;
    }
    return "Unknown Player";
  }, [players]);

  // Resolve a seat's display name regardless of whether it's filled by a
  // registered player or a guest. Use this in render paths where we'd
  // previously have hard-coded `match.<seat>_player_id`.
  const getSeatName = useCallback((match: ScheduleMatch, seat: 'a1' | 'a2' | 'b1' | 'b2') => {
    const id = match?.[`${seat}_player_id`] ?? match?.[`${seat}_guest_id`] ?? null;
    return getPlayerName(id, match);
  }, [getPlayerName]);

  // Resolve a seat's avatar URL. Registered players carry an avatar via
  // the joined profile; guests have none (initials fallback handles it).
  // Falls back to the players array by player_id when the schedule join
  // didn't include the profile (edge cases / stale rows).
  const getSeatAvatar = (match: ScheduleMatch, seat: 'a1' | 'a2' | 'b1' | 'b2'): string | null => {
    const joined = match?.[`${seat}_profile`]?.avatar_url;
    if (joined) return joined;
    const pid = match?.[`${seat}_player_id`] ?? null;
    if (pid) {
      const p = players.find((pl) => pl.player_id === pid);
      const url = p?.profiles?.avatar_url;
      if (url) return url;
    }
    return null;
  };

  // Reuse sorted courts and resolved team names while typing scores.
  const { matchesByRound, commandMatches } = useMemo(() => {
    const matchesByRound = new Map<number, ScheduleMatch[]>();
    for (const row of schedule) {
      if (row.voided_at || row.superseded_by_schedule_id) continue;
      const bucket = matchesByRound.get(row.round_no) ?? [];
      bucket.push(row);
      matchesByRound.set(row.round_no, bucket);
    }
    for (const rows of matchesByRound.values()) rows.sort((a, b) => a.court_no - b.court_no);
    const commandMatches = isOrganizer ? schedule.map(match => ({
      ...match,
      team1: (['a1', 'a2'] as const).filter(seat => match[`${seat}_player_id`] || match[`${seat}_guest_id`]).map(seat => getSeatName(match, seat)),
      team2: (['b1', 'b2'] as const).filter(seat => match[`${seat}_player_id`] || match[`${seat}_guest_id`]).map(seat => getSeatName(match, seat)),
    })) : [];
    return { matchesByRound, commandMatches };
  }, [schedule, isOrganizer, getSeatName]);

  const getRoundMatches = (roundNo: number) => matchesByRound.get(roundNo) ?? [];

  const handleScoreChange = (matchId: string, team: 'team1' | 'team2', value: string) => {
    const match = schedule.find(row => row.id === matchId);
    if (!match) return;
    const courtKey = courtReviewKey(match);
    const numValue = value.trim() === '' ? undefined : Number(value);
    setScores(prev => ({
      ...prev,
      [matchId]: {
        ...(prev[matchId]?.courtKey === courtKey ? prev[matchId] : {}),
        courtKey,
        error: undefined,
        [team === 'team1' ? 'team1_score' : 'team2_score']: numValue,
      }
    }));
  };

  const eventSnapshot = useMemo(() => buildPlayerEventSnapshot(
    isOrganizer || isAdmin ? players : [], isOrganizer || isAdmin ? schedule : [],
  ), [players, schedule, isOrganizer, isAdmin]);

  const { viewedRound, viewRound } = useRoundSelection(id ?? "", event?.current_round || 1, eventSnapshot.roundNumbers);

  const showCommittedScore = (scheduleId: string, team1: number, team2: number, matchId: string) => {
    // The RPC has committed. Show that result immediately, before any refresh,
    // and reject reads that started before this acknowledgement. A slow or
    // failed hydration must never make a successfully saved score disappear.
    fetchRequestRef.current += 1;
    setSchedule(rows => rows.map(row => row.id === scheduleId
      ? { ...row, team1_score: team1, team2_score: team2, match_id: matchId }
      : row));
    setScores(previous => {
      const draft = previous[scheduleId];
      if (draft?.team1_score !== team1 || draft?.team2_score !== team2) return previous;
      const next = { ...previous };
      delete next[scheduleId];
      return next;
    });
  };

  // Both the live scorer and corrections submit the exact result the host saw.
  // A lost response may mean a successful commit, so reconcile on either outcome.
  const saveCourtResult = async (match: ScheduleMatch, first: number, second: number) => {
    if (!event || !userId || !isOrganizer || match.event_id !== event.id) throw new Error("Refresh the event before saving.");
    if (loadError) throw new Error("Reconnect and review this court before saving.");
    if (scoreActionRef.current || closingRoundRef.current || completingEventRef.current) throw new Error("Wait for the current save to finish.");
    const args = scoreSubmission(match, event.schedule_version ?? 0, first, second);
    scoreActionRef.current = true;
    setSavingScore(match.id);
    try {
      try {
        const { data: matchId, error } = await supabase.rpc("rr_save_match_score", args);
        if (error) throw error;
        if (!matchId) throw new Error("Couldn’t confirm the save. Check this court before retrying.");
        showCommittedScore(match.id, first, second, matchId);
        void fetchEventDetails();
      } catch (error) {
        const previous = lastEventReadRef.current;
        await fetchEventDetails();
        const fresh = lastEventReadRef.current;
        const saved = fresh.rows.find(row => row.id === match.id && row.event_id === event.id);
        if (fresh === previous || fresh.error || fresh.version !== args.p_expected_schedule_version ||
            !saved?.match_id || !countsTowardScore(saved) || saved.team1_score !== first || saved.team2_score !== second ||
            (match.match_id && saved.match_id !== match.match_id) || getErrorCode(error)) throw error;
        showCommittedScore(saved.id, first, second, saved.match_id);
      }
      void queryClient.invalidateQueries({ queryKey: ["match-history"] });
      toast.success(match.team1_score === null ? "Score saved" : "Score updated", {
        description: `Round ${match.round_no} · Court ${match.court_no} · ${first}–${second}`,
      });
    } finally {
      scoreActionRef.current = false;
      setSavingScore(null);
    }
  };

  const handleSaveScore = eventAction.guardClick("Saving score…", async (match: ScheduleMatch) => {
    if (!event || !canScoreCommandMatch(match, event.status, event.current_round || 1, event.voided)) return;
    const score = scores[match.id];
    if (score?.team1_score == null || score.team2_score == null) return;
    try {
      await saveCourtResult(match, score.team1_score, score.team2_score);
    } catch (error: unknown) {
      const message = getErrorMessage(error, "Couldn’t confirm the save. Check this court before retrying.");
      setScores(prev => prev[match.id]?.courtKey !== score.courtKey ? prev
        : { ...prev, [match.id]: { ...prev[match.id], error: message } });
      toast.error(message);
    }
  });

  const review = useMemo(() => event && isOrganizer && event.status === "live" && !event.voided
    ? completionReview(event, schedule) : null, [event, isOrganizer, schedule]);

  const handleCompleteEvent = async () => {
    if (review && !eventAction.isBusy()) setReviewKey(review.key);
  };

  const confirmCompletion = eventAction.guardClick("Finishing event…", async () => {
    if (!event || !review || review.key !== reviewKey || loadError || completingEventRef.current) return;
    completingEventRef.current = true;
    setCompletingEvent(true);
    try {
      // Recheck even when realtime has been quiet. Another host could have
      // corrected a result without changing the number of unscored courts.
      const previous = lastEventReadRef.current;
      await fetchEventDetails();
      const fresh = lastEventReadRef.current;
      if (fresh === previous || fresh.error || !fresh.manager || !fresh.event) {
        toast.error("Couldn’t verify the latest results. Refresh before finishing.");
        return;
      }
      if (completionReview(fresh.event, fresh.rows).key !== reviewKey) {
        toast.info("The event changed. Check the latest results.");
        return;
      }
      const { data, error } = await supabase.rpc("rr_complete_event", {
        p_event_id: event.id,
        p_expected_version: event.schedule_version ?? 0,
        p_expected_unscored: review.pending,
      });
      if (error) throw error;
      if (!data) throw new Error("The server didn’t confirm completion.");
      fetchRequestRef.current += 1;
      setEvent(current => current?.id === event.id && current.status === "live"
        ? { ...current, status: "completed" } : current);
      setReviewKey(null);
      setActiveTab("standings");
      void queryClient.invalidateQueries({ queryKey: ["match-history"] });
      toast.success("Event complete", { description: "Final standings are ready." });
      await fetchEventDetails();
    } catch (error: unknown) {
      const previous = lastEventReadRef.current;
      await fetchEventDetails();
      const fresh = lastEventReadRef.current;
      if (fresh !== previous && !fresh.error && fresh.event?.id === event.id && fresh.event.status === "completed" && !fresh.event.voided) {
        setReviewKey(null);
        setActiveTab("standings");
        void queryClient.invalidateQueries({ queryKey: ["match-history"] });
        toast.success("Event is complete");
      } else {
        toast.error(getErrorMessage(error, "Couldn’t verify completion. Check the latest results."));
      }
    } finally {
      completingEventRef.current = false;
      setCompletingEvent(false);
    }
  });

  const handleDeleteEvent = eventAction.guardClick("Updating event status…", async () => {
    if (!event || deletingEventRef.current || event.venue_id || !isOrganizer || event.voided ||
        loadError || (deleteMode === "hard" && hasScores && !isAdmin)) return;
    deletingEventRef.current = true;
    setDeletingEvent(true);

    try {
      if (deleteMode === 'void') {
        const { error } = await supabase.rpc('void_round_robin_event', {
          p_event_id: event.id,
          p_reason: 'Event voided by organizer'
        });
        if (error) throw error;
        toast.success("Event voided. Results no longer count toward ratings.");
        // After voiding the host should return to their history — the
        // event itself is now read-only and there's nothing more to do
        // on the detail page in the moment.
        setDeleteDialogOpen(false);
        navigate(venueGroup ? backHref : "/player/round-robins?tab=history", { replace: true });
        return;
      } else {
        const { error } = await supabase.rpc('delete_round_robin_event', {
          p_event_id: event.id
        });
        if (error) throw error;
        toast.success("Event deleted.");
        setDeleteDialogOpen(false);
        navigate(backHref, { replace: true });
        return;
      }
    } catch (error: unknown) {
      // RPC errors surface here. The void/delete RPCs raise sharp
      // messages on permission failure and on the "scored event can't
      // be hard-deleted by non-admin" guard — show them verbatim.
      toast.error(getErrorMessage(error, "Failed to update event"));
      console.error(error);
    } finally {
      deletingEventRef.current = false;
      setDeletingEvent(false);
    }
  });

  const handleSaveEventSettings = eventAction.guard("Saving event settings…", async (updates: Partial<Event>) => {
    if (!event || !userId) throw new Error("Sign in again before saving.");
    const { data, error } = await supabase.rpc("rr_update_event_settings", {
      p_event_id: event.id,
      p_expected_version: event.schedule_version ?? 0,
      p_updates: updates,
    });
    if (error) throw error;
    if (data !== true) throw new Error("Settings were not confirmed. Please retry.");
    toast.success("Event settings updated");
    await Promise.all([fetchEventDetails(), fetchAuditHistory()]);
  });

  const regenerateScheduleFromRound = async (
    fromRound: number,
    overrides?: {
      numCourts?: number;
      gamesPerPlayer?: number;
      equalGames?: boolean;
      reason?: string;
      /** null lets the server snapshot the version after another atomic RPC. */
      expectedVersion?: number | null;
      /** Explicit identity handoff used to carry only the outgoing player's
       * protected-play allocation gap into the replacement's future rotation. */
      substitutions?: ScheduleSubstitution[];
      rosterChange?: RosterAdjustment;
      rosterAdditions?: SeatId[];
      allowBalanced?: boolean;
    },
  ): Promise<{
    previousRounds: number;
    targetRounds: number;
    roundsChanged: boolean;
    impact?: { summary?: string };
    fairness?: { score?: number; gameRange?: { min: number; max: number; spread: number } };
    warnings?: Array<{ code: string; severity: string; message: string }>;
  } | undefined> => {
    if (!event) return;

    const gamesPerPlayer = overrides?.gamesPerPlayer ?? (event.games_per_player || 3);
    const numCourts = overrides?.numCourts ?? event.num_courts;
    const previousRounds = event.num_rounds;
    const draftRosterOnly = event.status === "draft" && !hasSchedule && !!(overrides?.rosterChange || overrides?.rosterAdditions);

    // The edge function snapshots the authoritative active roster and
    // canonical schedule, plans the remaining player-game obligations, then
    // commits settings + rows + version + audit in one database transaction.
    // It also advances this boundary past the live/current or scored rounds.
    const { data, error: generateError } = await supabase.functions.invoke("generate-round-robin-schedule", {
      body: {
        request_id: crypto.randomUUID(),
        event_id: event.id,
        num_courts: numCourts,
        num_rounds: event.num_rounds,
        games_per_player: gamesPerPlayer,
        equal_games: overrides?.equalGames ?? event.equal_games ?? false,
        regenerate_from_round: Math.max(1, fromRound),
        expected_version: overrides?.expectedVersion === null
          ? undefined
          : (overrides?.expectedVersion ?? event.schedule_version ?? 0),
        reason: overrides?.reason,
        substitutions: overrides?.substitutions,
        roster_change: overrides?.rosterChange,
        roster_additions: overrides?.rosterAdditions,
        allow_balanced: overrides?.allowBalanced,
        draft_roster_only: draftRosterOnly,
      },
    });
    if (generateError) {
      // Preserve actionable planner messages (for example an unequal mixed
      // roster) instead of hiding every 422 behind a generic network error.
      const context = generateError.context;
      const detail = context instanceof Response ? await context.json().catch(() => null) : null;
      throw Object.assign(new Error(detail?.error || generateError.message), { code: detail?.code });
    }
    if (data?.success !== true) throw new Error("The schedule change was not confirmed. Review latest before retrying.");
    if ((draftRosterOnly || overrides?.rosterAdditions) && data.roster_committed !== true) {
      throw new Error("The roster update was not confirmed. Review the latest players before retrying.");
    }
    setScheduleRepairError(null);

    const result = data as {
      num_rounds?: number;
      impact?: { summary?: string };
      fairness?: { score?: number; gameRange?: { min: number; max: number; spread: number } };
      warnings?: Array<{ code: string; severity: string; message: string }>;
    } | null;
    const targetRounds = result?.num_rounds ?? previousRounds;
    const relaxed = result?.warnings?.find(warning => warning.code === "equal_games_relaxed");
    if (relaxed) toast.warning(relaxed.message, { duration: 10000 });
    const adjusted = result?.warnings?.find(warning => warning.code === "equal_target_adjusted");
    if (adjusted) toast.info(adjusted.message, { duration: 10000 });

    await fetchEventDetails();
    return {
      previousRounds,
      targetRounds,
      roundsChanged: targetRounds !== previousRounds,
      impact: result?.impact,
      fairness: result?.fairness,
      warnings: result?.warnings,
    };
  };

  const validateRosterInputsForFormat = async (
    inputs: readonly RosterAdditionInput[],
  ) => {
    for (const input of inputs) {
      if (!!input.playerId === !!input.guestPlayerId) {
        throw new Error("Each roster addition must identify exactly one player or guest.");
      }
    }

    const format = (event?.format || "open") as EventFormat;
    if (format === "open" || inputs.length === 0) return;

    const profileIds = [...new Set(
      inputs.flatMap((input) => input.playerId ? [input.playerId] : []),
    )];
    const guestIds = [...new Set(
      inputs.flatMap((input) => input.guestPlayerId ? [input.guestPlayerId] : []),
    )];
    const [profileResult, guestResult] = await Promise.all([
      profileIds.length > 0
        ? supabase
            .from("profiles_public")
            .select("id, gender")
            .in("id", profileIds)
        : Promise.resolve({ data: [], error: null }),
      guestIds.length > 0
        ? supabase
            .from("guest_players")
            .select("id, gender, linked_user_id")
            .in("id", guestIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (profileResult.error) throw profileResult.error;
    if (guestResult.error) throw guestResult.error;

    const linkedProfileIds = [...new Set(
      (guestResult.data ?? []).flatMap((guest) =>
        guest.linked_user_id ? [guest.linked_user_id] : [],
      ),
    )];
    const linkedProfileResult = linkedProfileIds.length > 0
      ? await supabase
          .from("profiles_public")
          .select("id, gender")
          .in("id", linkedProfileIds)
      : { data: [], error: null };
    if (linkedProfileResult.error) throw linkedProfileResult.error;

    const genders = new Map<string, string | null>();
    const linkedGenders = new Map<string, string | null>();
    (profileResult.data ?? []).forEach((profile) => {
      if (profile.id) genders.set(`p:${profile.id}`, profile.gender);
    });
    (linkedProfileResult.data ?? []).forEach((profile) => {
      if (profile.id) linkedGenders.set(profile.id, profile.gender);
    });
    (guestResult.data ?? []).forEach((guest) => {
      genders.set(
        `g:${guest.id}`,
        (guest.linked_user_id
          ? linkedGenders.get(guest.linked_user_id)
          : null) ?? guest.gender,
      );
    });

    for (const input of inputs) {
      const identity = input.playerId
        ? `p:${input.playerId}`
        : `g:${input.guestPlayerId}`;
      const eligibility = participantGenderEligibility(format, genders.get(identity));
      if (!eligibility.eligible) {
        throw new Error(eligibility.reason || "That player is not eligible for this format.");
      }
    }
  };

  const handleAddPlayers = eventAction.guard("Adding players & updating rounds…", async (
    requestedAdditions: RosterAdditionInput[],
    allowBalanced: boolean = false,
    expectedVersion: number = event?.schedule_version ?? 0,
  ): Promise<number> => {
    if (!event || !userId || requestedAdditions.length === 0) return 0;
    if (event.voided || event.status === "completed" || event.status === "voided") {
      throw new Error("This event is closed. Its roster and results are locked.");
    }

    // De-duplicate by canonical participant identity before touching the DB.
    // This also protects against a rapid double-tap returning the same picker
    // entry twice.
    const additions = [...new Map(
      requestedAdditions
        .filter((input) => input.playerId || input.guestPlayerId)
        .map((input) => [
          input.playerId ? `p:${input.playerId}` : `g:${input.guestPlayerId}`,
          input,
        ]),
    ).values()];

    const actionable = additions.flatMap((input) => {
      const existing = players.find((player) =>
        (input.playerId && player.player_id === input.playerId) ||
        (input.guestPlayerId && player.guest_player_id === input.guestPlayerId)
      );
      return existing?.active ? [] : [{ input, existing }];
    });

    if (actionable.length === 0) {
      return 0;
    }

    try {
      await validateRosterInputsForFormat(actionable.map(({ input }) => input));
      // Project the complete batch first. A rejected plan must not leave active
      // players on the roster without courts or show a successful promotion.
      const seats = actionable.map(({ input }): SeatId =>
        input.playerId ? `p:${input.playerId}` : `g:${input.guestPlayerId}`);
      await regenerateScheduleFromRound(event.current_round || 1, {
        expectedVersion,
        rosterAdditions: seats,
        allowBalanced,
        reason: seats.length === 1 ? "Player added by organizer" : `${seats.length} players added by organizer`,
      });
      return seats.length;
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      toast.error(
        message || (actionable.length === 1
          ? "Failed to add player"
          : "Failed to add players"),
      );
      console.error(error);
      await fetchEventDetails();
      throw error;
    }
  });

  const rrMutationInFlightRef = useRef(false);

  const handleMarkInactive = eventAction.guard("Removing player & updating rounds…", async (playerEventId: string, allowBalanced: boolean = false, expectedVersion: number = event?.schedule_version ?? 0): Promise<boolean> => {
    if (!event || !userId || rrMutationInFlightRef.current) throw new Error("Wait for the current roster change to finish.");
    const player = players.find(p => p.id === playerEventId);
    if (!player) throw new Error("Refresh the roster before removing this player.");
    const outgoingSeatId: SeatId | null = player.player_id ? `p:${player.player_id}`
      : player.guest_player_id ? `g:${player.guest_player_id}` : null;
    if (!outgoingSeatId) throw new Error("This player needs a saved identity before the schedule can change.");
    const participantName = resolveRRParticipant(player as never).name;
    const doRemove = async (kind: ActiveMatchResolutionKind = "keep_current") => {
      if (rrMutationInFlightRef.current) throw new Error("A roster change is already running.");
      rrMutationInFlightRef.current = true;
      try {
        await regenerateScheduleFromRound(event.current_round || 1, {
          expectedVersion,
          reason: hasSchedule ? `${participantName} removed from future rounds` : `${participantName} removed from draft`,
          rosterChange: { outgoingSeatId, resolution: kind === "abandon" ? "abandon" : "keep_current", allowBalanced },
        });
        toast.success(hasSchedule
          ? `${participantName} removed from future rounds. Saved results preserved.`
          : `${participantName} removed from the draft.`);
      } catch (error) {
        toast.error(getErrorMessage(error));
        await fetchEventDetails();
        throw error;
      } finally { rrMutationInFlightRef.current = false; }
    };
    const live = event.status === "live" ? findParticipantLiveMatch(
      schedule as unknown as LiveMatchRow[], event.current_round,
      { playerId: player.player_id, guestPlayerId: player.guest_player_id },
    ) : null;
    if (!live) { await doRemove(); return true; }
    // Keep the caller pending until the host confirms and the transaction
    // succeeds. Cancelling must never show a successful removal.
    setPlayerManagementOpen(false);
    return new Promise<boolean>((resolve, reject) => {
      const row = schedule.find(match => match.id === live.match.id);
      setActiveMatchPrompt({
        participantName, courtNo: live.match.court_no, isScored: live.isScored,
        canAbandon: !!row && row.team1_score == null && row.team2_score == null && row.locked_at == null && row.match_id == null && !row.abandoned,
        team1Score: live.match.team1_score ?? null, team2Score: live.match.team2_score ?? null,
        run: async kind => { try { await doRemove(kind); resolve(true); } catch (error) { reject(error); throw error; } },
        cancel: () => resolve(false),
      });
    });
  });

  const handleSubstitute = eventAction.guard("Substituting player & updating rounds…", async (
    originalRosterId: string,
    replacement: { playerId: string | null; guestPlayerId: string | null; guestName?: string },
    scope: 'global' | 'current_future' | number,
    allowBalanced: boolean = false,
    expectedVersion: number = event?.schedule_version ?? 0,
  ) => {
    if (!event || !userId || rrMutationInFlightRef.current) throw new Error("Wait for the current roster change to finish.");
    // Acquire before format validation, which performs async profile/guest
    // reads. Otherwise two rapid taps can both clear the initial guard and
    // launch competing versioned mutations after validation resolves.
    rrMutationInFlightRef.current = true;

    try {
      // The original is identified by its roster row id, so this works for a
      // guest (no player_id) exactly as it does for a registered player.
      const original = players.find(p => p.id === originalRosterId);
      if (!original) throw new Error("Refresh the roster before selecting a replacement.");

      try {
        await validateRosterInputsForFormat([replacement]);
      } catch (error: unknown) {
        toast.error(getErrorMessage(error));
        throw error;
      }

      if (scope === 'global' || scope === 'current_future') {
        const outgoingSeatId = original.player_id
          ? `p:${original.player_id}` as SeatId
          : original.guest_player_id
            ? `g:${original.guest_player_id}` as SeatId
            : null;
        const incomingSeatId = replacement.playerId
          ? `p:${replacement.playerId}` as SeatId
          : replacement.guestPlayerId
            ? `g:${replacement.guestPlayerId}` as SeatId
            : null;
        if (!outgoingSeatId || !incomingSeatId) {
          throw new Error("The outgoing player and replacement must both have a saved identity.");
        }

        const pulse = startPulseActivity("Substituting player and rebalancing future rounds…");
        try {
          // The Edge planner proposes the post-handoff roster, then the service-
          // only database RPC commits roster lifecycle, persistent fairness
          // credit, event settings, schedule rows, version, and audit together.
          // Only an explicitly requested, unscored current match can change.
          const result = await regenerateScheduleFromRound(
            event.status === "draft" ? 1 : (event.current_round || 1),
            {
              reason: hasSchedule ? "Global substitute applied to future rounds" : "Draft player replaced",
              expectedVersion,
              rosterChange: { outgoingSeatId, incomingSeatId, includeCurrent: scope === "current_future", allowBalanced },
            },
          );
          const fairness = result?.fairness?.score;
          pulse.done(fairness != null ? `Substituted · ${fairness}% fairness` : "Player substituted");
          toast.success(
            scope === "current_future"
              ? "Player substituted in the current round and remaining schedule."
              : event.status === "live"
              ? "Player substituted for future rounds. The current live round is unchanged."
              : hasSchedule ? "Player substituted and the schedule was rebalanced." : "Player replaced on the draft roster.",
          );
        } catch (error: unknown) {
          pulse.fail();
          console.error("atomic global substitution failed", error);
          await fetchEventDetails();
          toast.error(getErrorMessage(error));
          throw error;
        }
        return;
      }

      // A one-round substitution is atomic and versioned in the database. The
      // RPC locks the complete round, rejects saved/linked play, preserves seat
      // XOR pairs for guests, and prevents the replacement from being assigned
      // twice in the same round.
      try {
        if (event.status !== "live") {
          throw new Error(
            "RR_INVALID_SUBSTITUTE:Single-round substitutions are available only during live play. Use All Future Rounds for draft roster changes.",
          );
        }
        if (event.current_round == null || scope !== event.current_round) {
          throw new Error(
            "RR_INVALID_SUBSTITUTE:Only the current live round can use a one-round substitution. Use All Future Rounds for later rounds.",
          );
        }
        const { data, error } = await supabase.rpc("rr_substitute_round", {
          p_request_id: crypto.randomUUID(),
          p_event_id: event.id,
          p_expected_version: expectedVersion,
          p_round_no: scope,
          p_original_roster_id: originalRosterId,
          p_replacement_player_id: replacement.playerId,
          p_replacement_guest_id: replacement.guestPlayerId,
          p_reason: `One-round substitution for Round ${scope}`,
        });
        if (error) throw error;
        if (!(data as { ok?: boolean } | null)?.ok) throw new Error("The replacement was not confirmed. Review latest before retrying.");

        await fetchEventDetails();
        toast.success(`Player substituted for Round ${scope}; every other round is unchanged`);
      } catch (error: unknown) {
        toast.error(roundRobinEditError(error));
        console.error(error);
        await fetchEventDetails();
        throw error;
      }
    } finally {
      rrMutationInFlightRef.current = false;
    }
  });


  const handleApplyScheduleSettings = eventAction.guard("Updating courts & game targets…", async ({
    numCourts,
    gamesPerPlayer,
    equalGames = event?.equal_games ?? false,
  }: {
    numCourts: number;
    gamesPerPlayer: number;
    equalGames?: boolean;
  }) => {
    if (!event || !userId) return;

    const courtsChanged = numCourts !== event.num_courts;
    const gamesChanged = gamesPerPlayer !== (event.games_per_player || 3);
    if (!courtsChanged && !gamesChanged && equalGames === (event.equal_games ?? false)) return;

    const activePlayerCount = players.filter((player) => player.active !== false).length;
    const isPreScheduleSetup = schedule.length === 0 && activePlayerCount < 4;

    if (isPreScheduleSetup) {
      const estimatePlayerCount = Math.max(4, activePlayerCount, event.max_players ?? 0);
      const estimatedRounds = suggestRounds(estimatePlayerCount, numCourts, gamesPerPlayer, equalGames);
      const pulse = startPulseActivity("Saving courts and game target…");

      try {
        // One guarded row update keeps the saved configuration internally
        // consistent while avoiding schedule generation below four players.
        // The version predicate prevents a stale client from overwriting
        // settings if another host generated a schedule in the meantime.
        const { data: updatedEvent, error } = await supabase
          .from("round_robin_events")
          .update({
            num_courts: numCourts,
            games_per_player: gamesPerPlayer,
            equal_games: equalGames,
            num_rounds: estimatedRounds,
            schedule_version: (event.schedule_version ?? 0) + 1,
          })
          .eq("id", event.id)
          .eq("schedule_version", event.schedule_version ?? 0)
          .select("id")
          .maybeSingle();

        if (error) throw error;
        if (!updatedEvent) {
          throw new Error("The event changed elsewhere. Refresh and review the latest setup before saving again.");
        }

        await fetchEventDetails();
        pulse.done(`Setup saved · estimated ${estimatedRounds} ${estimatedRounds === 1 ? "round" : "rounds"}`);
        toast.success("Courts and game target saved. Generate the schedule when at least four active players are ready.");
        return;
      } catch (error: unknown) {
        pulse.fail();
        const message = getErrorMessage(error, "Failed to save schedule setup");
        toast.error(message);
        console.error(error);
        await fetchEventDetails();
        throw error;
      }
    }

    const fromRound = event.status === "draft" ? 1 : (event.current_round || 1);
    const pulse = startPulseActivity("Rebalancing courts, games, and rests…");
    try {
      const reasonParts = [
        courtsChanged ? `courts ${event.num_courts}→${numCourts}` : null,
        equalGames !== (event.equal_games ?? false) ? `equal games ${equalGames ? "on" : "off"}` : null,
        gamesChanged ? `games/player ${event.games_per_player || 3}→${gamesPerPlayer}` : null,
      ].filter(Boolean);
      const result = await regenerateScheduleFromRound(fromRound, {
        numCourts,
        gamesPerPlayer,
        equalGames,
        reason: `Host changed ${reasonParts.join(" and ")}`,
      });

      const targetRounds = result?.targetRounds ?? event.num_rounds;
      const fairness = result?.fairness?.score;
      pulse.done(
        fairness != null
          ? `Rebuilt · ${targetRounds} rounds · ${fairness}% fairness`
          : `Rebuilt · ${targetRounds} rounds`,
      );
      toast.success(
        result?.impact?.summary ||
          `Schedule rebuilt for ${numCourts} ${numCourts === 1 ? "court" : "courts"} and ${gamesPerPlayer} games per player.`,
      );
    } catch (error: unknown) {
      pulse.fail();
      const message = getErrorMessage(error);
      if (message.includes("FunctionsHttpError")) {
        toast.error("The schedule could not be safely rebuilt. Refresh and try again; no protected play was changed.");
      } else {
        toast.error(message || "Failed to rebuild schedule");
      }
      console.error(error);
      await fetchEventDetails();
      throw error;
    }
  });

  const applyAtomicScheduleEdit = async ({
    action,
    matchId,
    secondMatchId = null,
    newCourtNo = null,
    expectedVersion = event?.schedule_version ?? 0,
  }: {
    action: "rotate_partners" | "swap_opponents" | "move_court";
    matchId: string;
    secondMatchId?: string | null;
    newCourtNo?: number | null;
    expectedVersion?: number;
  }) => {
    if (!event) return;

    const { data, error } = await supabase.rpc("rr_edit_schedule", {
      p_request_id: crypto.randomUUID(),
      p_event_id: event.id,
      p_expected_version: expectedVersion,
      p_action: action,
      p_match_id: matchId,
      p_second_match_id: secondMatchId,
      p_new_court_no: newCourtNo,
      p_reason: null,
    });
    if (error) throw error;
    if (!(data as { ok?: boolean } | null)?.ok) throw new Error("Schedule edit was not confirmed. Review the latest schedule before retrying.");
    await fetchEventDetails();
  };

  const handleRotatePartners = eventAction.guard("Rotating partners…", async (matchId: string, expectedVersion?: number) => {
    try {
      await applyAtomicScheduleEdit({ action: "rotate_partners", matchId, expectedVersion });
      toast.success("Partners rotated — both teams now have a new pairing");
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      toast.error(
        message.includes("RR_STALE_VERSION")
          ? "The schedule changed elsewhere. Refresh and review it before editing."
          : message.includes("RR_PROTECTED_ROUND")
            ? "That round is already in play or has a saved result, so it remains locked."
            : "The partner rotation was not confirmed. Review the refreshed schedule before retrying.",
      );
      console.error(error);
      await fetchEventDetails();
      throw error;
    }
  });

  const handleSwapOpponents = eventAction.guard("Swapping opponents…", async (match1Id: string, match2Id: string, expectedVersion?: number) => {
    try {
      await applyAtomicScheduleEdit({
        action: "swap_opponents",
        matchId: match1Id,
        secondMatchId: match2Id,
        expectedVersion,
      });
      toast.success("Opponent teams swapped");
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      toast.error(
        message.includes("RR_STALE_VERSION")
          ? "The schedule changed elsewhere. Refresh and review it before editing."
          : message.includes("RR_PROTECTED_ROUND")
            ? "One of those matches is already in play or scored, so both stayed unchanged."
            : "The opponent swap was not confirmed. Review the refreshed schedule before retrying.",
      );
      console.error(error);
      await fetchEventDetails();
      throw error;
    }
  });

  const handleMoveCourt = eventAction.guard("Updating court assignments…", async (matchId: string, newCourtNo: number, expectedVersion?: number) => {
    const match = schedule.find((row) => row.id === matchId);
    const destinationOccupied = !!match && schedule.some((row) =>
      row.id !== matchId &&
      row.round_no === match.round_no &&
      !row.is_bye &&
      row.court_no === newCourtNo
    );

    try {
      await applyAtomicScheduleEdit({
        action: "move_court",
        matchId,
        newCourtNo,
        expectedVersion,
      });
      toast.success(
        destinationOccupied
          ? `Court ${match?.court_no} and Court ${newCourtNo} assignments swapped`
          : `Match moved to Court ${newCourtNo}`,
      );
    } catch (error: unknown) {
      const message = getErrorMessage(error);
      toast.error(
        message.includes("RR_STALE_VERSION")
          ? "The schedule changed elsewhere. Refresh and review it before editing."
          : message.includes("RR_PROTECTED_ROUND")
            ? "That court assignment is already in play or scored, so nothing changed."
            : "The court move was not confirmed. Review the refreshed schedule before retrying.",
      );
      console.error(error);
      await fetchEventDetails();
      throw error;
    }
  });

  const handleEditMatchScore = eventAction.guard("Updating score & player history…", async (matchId: string, first: number, second: number) => {
    const match = schedule.find(row => row.id === matchId);
    if (!match) throw new Error("Refresh and select the match again.");
    await saveCourtResult(match, first, second);
  });

  const removeMatchResult = eventAction.guard("Updating result & player history…", async (matchId: string, action: "void" | "delete") => {
    const match = schedule.find(row => row.id === matchId);
    if (!event || !match) throw new Error("Refresh and select the match again.");
    if (scoreActionRef.current || closingRoundRef.current || completingEventRef.current) throw new Error("Wait for the current save to finish.");
    scoreActionRef.current = true;
    setSavingScore(matchId);
    try {
      const { data, error } = await supabase.rpc("rr_remove_match_result", {
        p_schedule_id: matchId,
        p_expected_version: event.schedule_version ?? 0,
        p_action: action,
        p_expected_match_id: match.match_id,
        p_expected_team1_score: match.team1_score,
        p_expected_team2_score: match.team2_score,
      });
      if (error) throw error;
      if (data !== true) throw new Error("The correction was not confirmed. Please retry.");
      fetchRequestRef.current += 1;
      setSchedule(rows => rows.map(row => row.id === matchId ? {
        ...row, abandoned: true, abandoned_reason: action === "void" ? "Result voided by host" : "Result deleted by administrator",
        ...(action === "delete" ? { team1_score: null, team2_score: null, match_id: null } : {}),
      } : row));
      setScores(previous => { const next = { ...previous }; delete next[matchId]; return next; });
      void queryClient.invalidateQueries({ queryKey: ["match-history"] });
      toast.success(action === "void" ? "Result voided; standings and ratings updated" : "Result deleted; standings and ratings updated");
      await Promise.all([fetchEventDetails(), fetchAuditHistory()]);
    } catch (error) {
      void fetchEventDetails();
      throw error;
    } finally {
      scoreActionRef.current = false;
      setSavingScore(null);
    }
  });
  const handleVoidMatch = (matchId: string) => removeMatchResult(matchId, "void");
  const handleDeleteMatch = (matchId: string) => removeMatchResult(matchId, "delete");

  const activeRoster = useMemo(() => players.filter((player) => player.active !== false), [players]);
  const hasSchedule = schedule.length > 0;
  const currentRound = event?.current_round || 1;
  const readyToStart = useMemo(() => !!event && event.status === "draft" && !event.voided &&
    draftCourtsReady(activeRoster, schedule, event.num_rounds), [activeRoster, event, schedule]);

  const buildScheduleImpactPlan = useCallback(({
    additions = [],
    numCourts,
    gamesPerPlayer,
    equalGames = event?.equal_games ?? false,
  }: {
    additions?: PickerPlayer[];
    numCourts: number;
    gamesPerPlayer: number;
    equalGames?: boolean;
  }): ScheduleAdjustmentPlan | null => {
    if (!event) return null;
    const toSeatId = (playerId: string | null, guestId: string | null): SeatId | null =>
      playerId ? `p:${playerId}` : guestId ? `g:${guestId}` : null;
    const activeSeatIds = activeRoster
      .map((player) => toSeatId(player.player_id, player.guest_player_id))
      .filter((seat): seat is SeatId => seat !== null);
    const coreMatches: CoreMatch[] = schedule
      .filter((match) => !match.abandoned)
      .map((match) => ({
        round_no: match.round_no,
        court_no: match.court_no,
        is_bye: match.is_bye,
        a1: toSeatId(match.a1_player_id, match.a1_guest_id),
        a2: toSeatId(match.a2_player_id, match.a2_guest_id),
        b1: toSeatId(match.b1_player_id, match.b1_guest_id),
        b2: toSeatId(match.b2_player_id, match.b2_guest_id),
      }));
    const scheduledSeats = [...new Set(coreMatches.flatMap(seatsOf))];
    const previousSeatIds = !additions.length && scheduledSeats.length ? scheduledSeats : activeSeatIds;
    const nextSeatIds = [...activeSeatIds];
    for (const pick of additions) nextSeatIds.push(pick.isGuest ? `g:${pick.id}` : `p:${pick.id}`);
    const protectedRounds = schedule
      .filter((match) =>
        match.locked_at != null ||
        match.match_id != null ||
        match.team1_score != null ||
        match.team2_score != null ||
        match.abandoned === true ||
        (event.status === "live" && match.round_no <= currentRound)
      )
      .map((match) => match.round_no);
    const protectedThrough = Math.max(0, ...protectedRounds);
    const firstMutableRound = Math.max(
      event.status === "draft" ? 1 : currentRound + 1,
      protectedThrough + 1,
    );
    const genders = new Map<SeatId, string>();
    const existingGameCredits = new Map<SeatId, number>();
    const existingFirstEligibleRounds = new Map<SeatId, number>();
    for (const pick of additions) {
      if (pick.gender) genders.set(pick.isGuest ? `g:${pick.id}` : `p:${pick.id}`, pick.gender);
    }
    players.forEach((player) => {
      const seat = toSeatId(player.player_id, player.guest_player_id);
      if (player.player_id && player.profiles?.gender) {
        genders.set(`p:${player.player_id}`, player.profiles.gender);
      }
      const guestGender = player.guest_players?.effective_gender ?? player.guest_players?.gender;
      if (player.guest_player_id && guestGender) {
        genders.set(`g:${player.guest_player_id}`, guestGender);
      }
      if (seat && (player.schedule_game_credit ?? 0) > 0) {
        existingGameCredits.set(seat, player.schedule_game_credit ?? 0);
      }
      if (seat && (player.schedule_first_eligible_round ?? 0) >= 1) {
        existingFirstEligibleRounds.set(
          seat,
          player.schedule_first_eligible_round as number,
        );
      }
    });

    return planScheduleAdjustment({
      seed: event.id,
      currentMatches: coreMatches,
      currentSeatIds: previousSeatIds,
      nextSeatIds,
      currentNumCourts: event.num_courts,
      currentGamesPerPlayer: event.games_per_player || 3,
      currentTotalRounds: event.num_rounds,
      firstMutableRound,
      protectedRounds,
      numCourts,
      gamesPerPlayer,
      equalGames,
      format: (event.format || "open") as EventFormat,
      genders,
      lateJoinCredit: "roster_median",
      existingGameCredits,
      existingFirstEligibleRounds,
    });
  }, [event, activeRoster, players, schedule, currentRound]);

  const previewAdditions = useCallback((picks: PickerPlayer[], allowBalanced: boolean) => {
    if (!event) return null;
    const options = { numCourts: event.num_courts, gamesPerPlayer: event.games_per_player || 3, additions: picks };
    let plan = buildScheduleImpactPlan(options);
    if (plan?.code === "equal_games_unavailable" && allowBalanced) {
      plan = buildScheduleImpactPlan({ ...options, equalGames: false });
    }
    if (!plan?.ok) return null;
    const seat: SeatId = picks[0].isGuest ? `g:${picks[0].id}` : `p:${picks[0].id}`;
    const first = picks.length === 1
      ? plan.generatedMatches.find(m => !m.is_bye && seatsOf(m).includes(seat))
      : undefined;
    return {
      rounds: plan.capacity.recommendedTotalRounds,
      games: plan.capacity.gamesPerPlayerTarget,
      equalGames: !!plan.capacity.equalGames,
      firstRound: first?.round_no,
      note: plan.warnings.find(w => w.code === "equal_target_adjusted")?.message,
    };
  }, [event, buildScheduleImpactPlan]);

  const currentSchedulePlan = useMemo(() => event && hasSchedule && (isOrganizer || isAdmin)
    ? buildScheduleImpactPlan({
        numCourts: event.num_courts,
        gamesPerPlayer: event.games_per_player || 3,
      })
    : null, [event, hasSchedule, isOrganizer, isAdmin, buildScheduleImpactPlan]);
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="text-center"
        >
          <div className="relative h-16 w-16 mx-auto mb-4">
            <div className="absolute inset-0 rounded-full border-4 border-primary/20"></div>
            <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-primary animate-spin"></div>
          </div>
          <p className="text-muted-foreground font-medium">Loading event...</p>
        </motion.div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center"
        >
          <Trophy className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
          <p className="text-muted-foreground mb-4">{loadError || "Event not found"}</p>
          {loadError && <Button onClick={() => void fetchEventDetails()} className="mr-2">Retry</Button>}
          <Button onClick={back.goBack} variant="outline">
            Back to {back.label}
          </Button>
        </motion.div>
      </div>
    );
  }

  if (groupId && event.group_id !== groupId) {
    return <div role="alert" className="space-y-3 p-6"><p>This round robin belongs to a different venue.</p><Button variant="outline" onClick={() => navigate(backHref, { replace: true })}>Back to venue competitions</Button></div>;
  }

  // Non-organizers see simplified view
  if (!isOrganizer && !isAdmin) {
    return <PlayerRoundRobinView backHref={backHref} key={`${id}:${userId}`} event={event} roster={players} rows={schedule} userId={userId} loadError={loadError} refreshing={refreshing} updatedAt={updatedAt} onRefresh={() => void fetchEventDetails()} />;
  }

  // Organizers and admins see full view
  const canGenerate = activeRoster.length >= 4;
  const hasScores = schedule.some(m => m.team1_score !== null || m.team2_score !== null);
  const progress = roundProgress(getRoundMatches(currentRound));
  const roundAction = commandRoundAction(eventSnapshot.roundNumbers, currentRound, event.num_rounds);

  const getImpactPlayerName = (seatId: SeatId) => getPlayerName(seatId.slice(2));

  const repairFromRound = currentSchedulePlan
    ? currentSchedulePlan.capacity.protectedThroughRound + 1
    : (event.status === "draft" ? 1 : currentRound + 1);
  const adjustableRows = schedule.filter((match) => match.round_no >= repairFromRound);
  const adjustableRoundNumbers = [...new Set(adjustableRows.map((match) => match.round_no))];
  const mutableShapeDrift = !!currentSchedulePlan?.ok && adjustableRoundNumbers.some((roundNo) => {
    const rows = adjustableRows.filter((match) => match.round_no === roundNo);
    const playable = rows.filter((match) => !match.is_bye).length;
    const assignedIdentities = rows.reduce((count, match) => {
      return count + [
        match.a1_player_id ?? match.a1_guest_id,
        match.a2_player_id ?? match.a2_guest_id,
        match.b1_player_id ?? match.b1_guest_id,
        match.b2_player_id ?? match.b2_guest_id,
      ].filter(Boolean).length;
    }, 0);
    return (event.equal_games
      ? playable < 1 || playable > currentSchedulePlan.capacity.matchesPerRound
      : playable !== currentSchedulePlan.capacity.matchesPerRound) || assignedIdentities !== activeRoster.length;
  });
  const scheduleRoundDrift = !!currentSchedulePlan?.ok && (
    currentSchedulePlan.capacity.recommendedTotalRounds !== event.num_rounds ||
    (event.num_rounds >= repairFromRound &&
      adjustableRoundNumbers.length !== event.num_rounds - repairFromRound + 1)
  );
  const scheduleStructureDrift = !!currentSchedulePlan && (
    currentSchedulePlan.fairness.duplicateSeatAssignments > 0 ||
    currentSchedulePlan.fairness.underfilledMatches > 0
  );
  const unequalGameTotals = event.equal_games === true && activeRoster.some(player => {
    const actualGames = schedule.filter(match => !match.is_bye && !match.abandoned && (
      player.player_id
        ? [match.a1_player_id, match.a2_player_id, match.b1_player_id, match.b2_player_id].includes(player.player_id)
        : [match.a1_guest_id, match.a2_guest_id, match.b1_guest_id, match.b2_guest_id].includes(player.guest_player_id)
    )).length;
    return actualGames !== (event.games_per_player || 3);
  });
  const needsScheduleRepair = hasSchedule && (
    (event.status === "draft" && !readyToStart) ||
    currentSchedulePlan?.ok === false ||
    mutableShapeDrift ||
    scheduleRoundDrift ||
    scheduleStructureDrift ||
    unequalGameTotals
  );

  const workspaceRound = activeTab === "schedule" ? viewedRound : currentRound;

  // Estimate rounds and time
  const estimatedRounds = hasSchedule ? event.num_rounds : suggestRounds(activeRoster.length, event.num_courts, event.games_per_player || 3, event.equal_games);
  const estimatedMinutes = estimatedRounds * 12;

  // Share functionality
  const handleShareEvent = async () => {
    try {
      const result = await shareRoundRobin(event.id, event.name, event.registration_mode !== "open_registration" ? event.invite_code : null);
      if (result === "copied") toast.success("Event link copied");
    } catch { toast.error("Could not share the link. Please try again."); }
  };

  // Handler for the overflow menu "Regenerate schedule" action.
  // Wraps the existing regenerateScheduleFromRound helper with a
  // confirm + toast envelope, matching what the old inline button did.
  const handleRegenerateSchedule = async () => {
    setRegenConfirmOpen(true);
  };

  // Actual rebuild, run once the styled confirmation is accepted.
  const runRegenerateSchedule = eventAction.guardClick("Building the updated schedule…", async () => {
    setRegenConfirmOpen(false);
    const pulse = startPulseActivity(hasSchedule ? "Rebalancing schedule…" : "Building schedule…");
    try {
      const result = await regenerateScheduleFromRound(1, {
        reason: hasSchedule
          ? "Host requested a schedule rebalance"
          : "Initial schedule generated",
      });
      const fairness = result?.fairness?.score;
      const rounds = result?.targetRounds ?? event.num_rounds;
      pulse.done(
        fairness != null
          ? `Schedule ready · ${rounds} rounds · ${fairness}% fairness`
          : `Schedule ready · ${rounds} rounds`,
      );
      toast.success(
        result?.impact?.summary ||
          (hasSchedule ? "The adjustable schedule was rebalanced." : "Schedule generated successfully."),
      );
    } catch (error: unknown) {
      pulse.fail();
      console.error(error);
      await fetchEventDetails();
      toast.error(
        getErrorMessage(error) || "We couldn't confirm the schedule update. The latest schedule is refreshed—verify it before retrying.",
      );
    }
  });

  const handleRepairSchedule = eventAction.guardClick("Repairing the schedule…", async () => {
    if (repairingSchedule) return;
    setRepairingSchedule(true);
    const pulse = startPulseActivity("Repairing schedule consistency…");
    try {
      const result = await regenerateScheduleFromRound(
        event.status === "draft" ? 1 : currentRound,
        { reason: "Host repaired schedule configuration drift" },
      );
      const fairness = result?.fairness?.score;
      pulse.done(
        fairness != null
          ? `Schedule repaired · ${fairness}% fairness`
          : "Schedule repaired",
      );
      toast.success(result?.impact?.summary || "The schedule now matches the roster, courts, and game target.");
    } catch (error) {
      pulse.fail();
      console.error("schedule repair failed", error);
      setScheduleRepairError(roundRobinEditError(error));
      await fetchEventDetails();
      toast.error(
        "We couldn't confirm the repair. The latest schedule is refreshed—verify it before retrying.",
      );
    } finally {
      setRepairingSchedule(false);
    }
  });

  return (
    <MotionConfig reducedMotion="user">
    <RoundRobinPendingAction label={activeMatchPrompt && !resolvingActiveMatch ? null : eventAction.label} />
    <div className="rr-event-page" aria-busy={!!eventAction.label} {...(eventAction.label ? { inert: "" } : {})}>
      <RoundRobinTopBar
        backHref={backHref}
        onShare={isOrganizer || isParticipant ? handleShareEvent : undefined}
        overflow={
          isOrganizer && !event.voided ? (
            <HostControlsMenu
              status={event.status}
              hasSchedule={hasSchedule}
              canDestroy={isOrganizer && !event.venue_id}
              onSettings={() => setEditDialogOpen(true)}
              onCourtsAndGames={() => setCourtsRoundsOpen(true)}
              onRegenerateSchedule={handleRegenerateSchedule}
              onEditSchedule={() => setScheduleEditorOpen(true)}
              onScoreCorrections={() => setScoreManagementRound(event.status === "live" ? Math.min(workspaceRound, currentRound) : workspaceRound)}
              onActivityLog={() => setAuditHistoryOpen(true)}
              onOpenKiosk={() => {
                const kioskUrl = `/round-robin/${event.id}/kiosk`;
                window.open(kioskUrl, "_blank", "width=1920,height=1080");
              }}
              onFinishEarly={hasSchedule && (!progress.canClose || currentRound < event.num_rounds) ? handleCompleteEvent : undefined}
              onDeleteOrVoid={() => {
                setDeleteMode("void");
                setDeleteDialogOpen(true);
              }}
            />
          ) : undefined
        }
      />

      {isOrganizer && event.venue_id && event.group_id && <VenueRoundRobinContext groupId={event.group_id} roundRobinId={event.id} onPrepared={() => void fetchEventDetails()} />}

      <div className="rr-host-body">
        <RoundRobinHostHero
          name={event.name}
          date={event.date}
          startTime={event.start_time}
          status={event.status}
          voided={event.voided}
          ratingEligible={event.rating_eligible}
          allowGuests={event.allow_guests}
          format={event.format}
          numRounds={event.num_rounds}
          numCourts={event.num_courts}
          playerCount={activeRoster.length}
          hasSchedule={hasSchedule}
          inviteCode={event.invite_code}
          registrationMode={event.registration_mode}
          eventId={event.id}
          location={event.location}
          canEditLocation={isOrganizer}
          onUpdateLocation={location => handleSaveEventSettings({ location })}
        />

      <main className="rr-event-width rr-event-main" aria-label="Manage event">
        {/* Desktop management console: 3-column grid at lg+.
            On mobile the grid classes are inert (block), the sidebars
            are display:none, and the center column renders exactly the
            existing single-column flow — mobile is unchanged. */}
        <div className={cn("rr-host-layout", isOrganizer && "has-sidebars")}>
          {/* Setup shortcuts give way to direct round navigation once scheduled. */}
          {isOrganizer && (
            <aside className="rr-host-aside rr-host-aside-left" aria-label={hasSchedule ? "Schedule navigation" : "Event setup and quick actions"}>
              {hasSchedule ? (
                <RoundIndex
                  rounds={eventSnapshot.roundNumbers}
                  rows={eventSnapshot.schedule}
                  viewed={viewedRound}
                  live={event.status === "live" && !event.voided ? currentRound : undefined}
                  onSelect={round => {
                    viewRound(round);
                    openTab("schedule");
                    panels.current?.scrollIntoView({ block: "start", behavior: "instant" });
                  }}
                />
              ) : <RRLeftSidebar
                playerCount={activeRoster.length}
                hasSchedule={hasSchedule}
                status={event.status}
                format={event.format}
                date={event.date}
                startTime={event.start_time}
                location={event.location}
                ratingEligible={event.rating_eligible}
                allowGuests={event.allow_guests}
                onAddPlayers={() => setPlayerManagementOpen(true)}
                onEditEvent={() => setEditDialogOpen(true)}
                onGoToPlayers={() => openTab("players")}
              />}
            </aside>
          )}

          {/* Primary event workspace */}
          <div className="rr-host-workspace">
        {(isOrganizer || isAdmin) && (needsScheduleRepair || scheduleRepairError) && !event.voided && event.status !== "completed" && (
          <Alert className="mb-4 overflow-hidden border-amber-500/35 bg-gradient-to-r from-amber-500/[0.11] via-card to-card shadow-sm">
            <AlertCircle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <AlertDescription className="ml-1 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="font-semibold text-foreground">{needsScheduleRepair ? "Schedule and event settings are out of sync" : "Check the remaining schedule"}</p>
                {scheduleRepairError && <p role="alert" className="mt-1 text-sm">{scheduleRepairError}</p>}
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {currentSchedulePlan?.ok === false
                    ? currentSchedulePlan.warnings.find((warning) => warning.severity === "error")?.message
                    : needsScheduleRepair ? `The saved rotation does not fully reflect ${event.num_courts} ${event.num_courts === 1 ? "court" : "courts"}, ${activeRoster.length} active players, and a ${event.games_per_player || 3}-game target.` : "Review the latest assignments before applying another change."}{" "}
                  Current, completed, and scored play stays locked; repair begins with Round {repairFromRound}.
                </p>
                {currentSchedulePlan?.ok === false && <p className="mt-1 text-xs">Check the roster for enough eligible players. If equal game totals cannot work, open Courts & games to adjust the game target or turn off Equal games.</p>}
              </div>
              <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" busy={refreshing} onClick={async () => { try { await refreshForEdit(); setScheduleRepairError(null); } catch (error) { setScheduleRepairError(roundRobinEditError(error)); } }}>Review latest</Button>
              <Button size="sm" variant="outline" onClick={() => setPlayerManagementOpen(true)}>Manage players</Button>
              <Button size="sm" variant="outline" onClick={() => setCourtsRoundsOpen(true)}>Courts & games</Button>
              <Button
                type="button"
                size="sm"
                onClick={handleRepairSchedule}
                disabled={repairingSchedule || currentSchedulePlan?.ok === false}
                className="h-9 shrink-0 gap-1.5 self-start sm:self-center"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", repairingSchedule && "animate-spin")} />
                {repairingSchedule ? "Repairing…" : "Repair schedule"}
              </Button>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {loadError && (
          <Alert className="mb-4" role="status">
            <AlertDescription className="flex items-center justify-between gap-3">
              {loadError}<Button size="sm" variant="outline" onClick={() => void fetchEventDetails()}>Retry</Button>
            </AlertDescription>
          </Alert>
        )}
        {isOrganizer && (
          <div className="rr-host-actions">
            <WhatsNextBanner
              status={event.status}
              voided={event.voided}
              hasPlayers={activeRoster.length >= 4}
              readyToStart={readyToStart}
              hasSchedule={hasSchedule}
              playerCount={activeRoster.length}
              courtCount={event.num_courts}
              currentRound={currentRound}
              totalRounds={event.num_rounds}
              roundAction={roundAction}
              currentRoundScoredCount={progress.resolved}
              currentRoundTotalCount={progress.total}
              busy={startingEvent || closingRound || completingEvent || !!savingScore || !!loadError}
              previewing={activeTab === "schedule" && viewedRound !== currentRound}
              isOrganizer={isOrganizer}
              onAddPlayers={() => setPlayerManagementOpen(true)}
              onGenerateSchedule={handleGenerateSchedule}
              onStartEvent={handleStartEvent}
              onCloseRound={() => handleCloseRound(currentRound)}
              onCompleteEvent={handleCompleteEvent}
            />
            {hasSchedule && (
              <OrganizerCommandCenter
                key={id}
                name={event.name}
                viewedRound={workspaceRound}
                status={event.status}
                voided={event.voided}
                currentRound={currentRound}
                totalRounds={event.num_rounds}
                canStart={readyToStart}
                matches={commandMatches}
                scores={scores}
                savingScore={savingScore}
                busy={!!eventAction.label}
                loadError={loadError}
                onRefresh={fetchEventDetails}
                onScoreChange={handleScoreChange}
                onSaveScore={async matchId => {
                  const match = schedule.find(row => row.id === matchId);
                  if (match) await handleSaveScore(match);
                }}
                onStart={handleStartEvent}
                onAdvance={() => handleCloseRound(currentRound)}
                onComplete={handleCompleteEvent}
              />
            )}
          </div>
        )}

        <div ref={panels} className="rr-host-panels">
        <Tabs value={activeTab} onValueChange={(v) => openTab(v as typeof activeTab)} className="detail-panels w-full">
          <EventTabs value={activeTab} playerCount={eventSnapshot.players.filter(p => p.rosterStatus === "active").length} />

          <TabsContent value="schedule" className="mt-4 space-y-4">
            {!hasSchedule ? (
              <Card className="border-dashed border-2 bg-gradient-to-br from-card to-muted/30">
                <CardContent className="flex flex-col items-center justify-center py-8 space-y-4">
                  <div className="p-4 rounded-full bg-primary/10 border border-primary/20">
                    <Zap className="h-12 w-12 text-primary" />
                  </div>
                  <div className="text-center space-y-2">
                    <h3 className="text-xl font-semibold">No schedule yet</h3>
                    <p className="text-sm text-muted-foreground max-w-md">
                      Add or confirm players, then generate your schedule.
                    </p>
                    {activeRoster.length >= 4 && (
                      <p className="text-xs text-muted-foreground">
                        With {activeRoster.length} players you'll typically see ~{estimatedRounds} rounds (~{estimatedMinutes} min)
                      </p>
                    )}
                  </div>
                  {isOrganizer && (
                    <Button variant="outline" onClick={() => openTab("players")}>
                      <Users className="h-4 w-4" />Review players
                    </Button>
                  )}
                </CardContent>
              </Card>
            ) : (
              <ScheduleRoundCarousel
                totalRounds={eventSnapshot.roundNumbers.length}
                roundNumbers={eventSnapshot.roundNumbers}
                currentRound={viewedRound}
                onViewRound={viewRound}
                courtsForRound={round => getRoundMatches(round).filter(m => !m.is_bye).map(m => m.court_no)}
                liveRound={event.status === 'live' && !event.voided ? currentRound : undefined}
              >
                {roundNo => {
                  const allMatches = getRoundMatches(roundNo);
                  const courtMatches = allMatches.filter(m => !m.is_bye);

                  return (
                    <div className="space-y-3">
                      <RoundScheduleSummary matches={allMatches} round={roundNo} currentRound={currentRound} status={event.voided ? "voided" : event.status} />
                      <div className="rr-court-grid">
                        {courtMatches.map((match, idx) => {
                          const canEnter = isOrganizer && canScoreCommandMatch(match, event.status, currentRound, event.voided);
                          const isCompleted = countsTowardScore(match);
                          const team1Won = isCompleted && match.team1_score! > match.team2_score!;
                          const team2Won = isCompleted && match.team2_score! > match.team1_score!;

                          return (
                            <motion.div
                              key={match.id}
                              data-court={match.court_no}
                              role="group"
                              aria-label={`Court ${match.court_no}`}
                              tabIndex={-1}
                              initial={{ opacity: 0, y: 8 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ delay: Math.min(idx * 0.03, 0.15) }}
                            >
                              <Card className="rr-court-card overflow-hidden">
                                <CardContent className="p-4 space-y-3">
                                  <div className="flex items-center justify-between">
                                    <Badge variant="outline" className="font-bold text-sm">Court {match.court_no}</Badge>
                                    <Badge variant="secondary" className="text-xs">
                                      {isCompleted && <CheckCircle className="h-3 w-3 mr-1" />}
                                      {scheduleMatchLabel(match, roundNo, currentRound, event.voided ? "voided" : event.status)}
                                    </Badge>
                                  </div>

                                  <div className="space-y-2">
                                    <div className={`flex items-center gap-2 p-3 rounded-xl transition-colors ${
                                      team1Won
                                        ? 'bg-primary/15 border border-primary/30'
                                        : 'bg-muted/50'
                                    }`}>
                                      {team1Won && <Trophy className="h-3.5 w-3.5 text-primary flex-shrink-0" />}
                                      <SeatAvatars seats={[
                                        { name: getSeatName(match, 'a1'), avatarUrl: getSeatAvatar(match, 'a1') },
                                        { name: getSeatName(match, 'a2'), avatarUrl: getSeatAvatar(match, 'a2') },
                                      ]} />
                                      <TeamNamesStack
                                        className="flex-1"
                                        isWinner={team1Won}
                                        player1={getSeatName(match, 'a1')}
                                        player2={getSeatName(match, 'a2')}
                                      />
                                      {match.abandoned ? <span className="text-muted-foreground">—</span> : match.team1_score !== null ? (
                                        <div className={`text-xl font-bold font-mono ml-1 flex-shrink-0 ${team1Won ? 'text-primary' : ''}`}>{match.team1_score}</div>
                                      ) : canEnter ? (
                                        <Input
                                          type="number"
                                          min="0"
                                          max="99"
                                          inputMode="numeric"
                                          className="w-16 h-11 text-center text-lg font-bold tabular-nums ml-1 flex-shrink-0 focus-visible:ring-2 focus-visible:ring-primary"
                                          placeholder="—"
                                          disabled={!!eventAction.label || !!loadError}
                                          aria-label={`Court ${match.court_no}, team one score`}
                                          value={scores[match.id]?.team1_score ?? ''}
                                          onChange={(e) => handleScoreChange(match.id, 'team1', e.target.value)}
                                        />
                                      ) : (
                                        <div className="text-muted-foreground ml-1 flex-shrink-0">—</div>
                                      )}
                                    </div>

                                    <div className={`flex items-center gap-2 p-3 rounded-xl transition-colors ${
                                      team2Won
                                        ? 'bg-primary/15 border border-primary/30'
                                        : 'bg-muted/50'
                                    }`}>
                                      {team2Won && <Trophy className="h-3.5 w-3.5 text-primary flex-shrink-0" />}
                                      <SeatAvatars seats={[
                                        { name: getSeatName(match, 'b1'), avatarUrl: getSeatAvatar(match, 'b1') },
                                        { name: getSeatName(match, 'b2'), avatarUrl: getSeatAvatar(match, 'b2') },
                                      ]} />
                                      <TeamNamesStack
                                        className="flex-1"
                                        isWinner={team2Won}
                                        player1={getSeatName(match, 'b1')}
                                        player2={getSeatName(match, 'b2')}
                                      />
                                      {match.abandoned ? <span className="text-muted-foreground">—</span> : match.team2_score !== null ? (
                                        <div className={`text-xl font-bold font-mono ml-1 flex-shrink-0 ${team2Won ? 'text-primary' : ''}`}>{match.team2_score}</div>
                                      ) : canEnter ? (
                                        <Input
                                          type="number"
                                          min="0"
                                          max="99"
                                          inputMode="numeric"
                                          className="w-16 h-11 text-center text-lg font-bold tabular-nums ml-1 flex-shrink-0 focus-visible:ring-2 focus-visible:ring-primary"
                                          placeholder="—"
                                          disabled={!!eventAction.label || !!loadError}
                                          aria-label={`Court ${match.court_no}, team two score`}
                                          value={scores[match.id]?.team2_score ?? ''}
                                          onChange={(e) => handleScoreChange(match.id, 'team2', e.target.value)}
                                        />
                                      ) : (
                                        <div className="text-muted-foreground ml-1 flex-shrink-0">—</div>
                                      )}
                                    </div>
                                  </div>


                                  {canEnter && (
                                    <ScoreAction
                                      onChange={(team, value) => handleScoreChange(match.id, team, value)}
                                      draft={scores[match.id]}
                                      onSave={() => void handleSaveScore(match)}
                                      disabled={!!eventAction.label || !!loadError}
                                      saving={savingScore === match.id}
                                    />
                                  )}
                                </CardContent>
                              </Card>
                            </motion.div>
                          );
                        })}
                      </div>

                      <RestingPlayers matches={allMatches} seatName={getSeatName} />
                    </div>
                  );
                }}
              </ScheduleRoundCarousel>
            )}
          </TabsContent>

          <TabsContent value="players" className="mt-4">
            <EventRoster players={eventSnapshot.players} standings={eventSnapshot.standings}
              searchTerm={playerSearch} onSearchTermChange={setPlayerSearch}
              myIds={new Set(userId ? [userId, ...eventSnapshot.players.filter(p => p.guest_linked_user_id === userId).map(p => p.player_id)] : [])}
              action={isOrganizer && !event.voided && event.status !== 'completed' ? <Button variant="outline" size="sm" onClick={() => setPlayerManagementOpen(true)}><Edit className="h-4 w-4" />Manage players</Button> : undefined}
              playerActions={isOrganizer ? viewPlayer => {
                const player = players.find(row => row.id === viewPlayer.id);
                if (!player) return null;
                const guest = player.guest_players;
                const name = player.profiles?.display_name || player.profiles?.full_name || guest?.display_name || player.guest_name || "Guest";
                return <>
                  {player.guest_player_id && !guest?.linked_user_id && <Button size="sm" variant="outline" aria-label={`Invite ${name}`} onClick={() => setInviteGuest({ id: player.guest_player_id!, name, email: guest?.email ?? null })}><Send className="h-3.5 w-3.5" />Invite</Button>}
                  {viewPlayer.rosterStatus === 'active' && !event.voided && event.status !== 'completed' && <Button size="sm" variant="ghost" aria-label={`Remove ${name}`} disabled={!!loadError}
                    onClick={() => setRemoveReview({ id: player.id, name, version: event.schedule_version })}><UserMinus className="h-3.5 w-3.5" />Remove</Button>}
                </>;
              } : undefined}
            />
          </TabsContent>
          <TabsContent value="standings" className="mt-4">
            <EventStandings rows={eventSnapshot.standings} completed={event.status === 'completed'} voided={event.voided || event.status === 'voided'} myIds={new Set(userId ? [userId, ...eventSnapshot.players.filter(p => p.guest_linked_user_id === userId).map(p => p.player_id)] : [])} />
          </TabsContent>
        </Tabs>
        </div>
          {review && review.scored > 0 && review.pending === 0 && roundAction === "complete" && (
            <Button onClick={handleCompleteEvent} disabled={!!eventAction.label || !!loadError}
              className="mt-4 min-h-12 w-full"><Trophy size={18} />Review final results</Button>
          )}
          </div>{/* /center column */}

          {/* RIGHT — roster summary, next steps, event details (desktop only) */}
          {isOrganizer && (
            <aside className="rr-host-aside rr-host-aside-right" aria-label="Event progress">
              <RRRightSidebar
                playerCount={activeRoster.length}
                hasSchedule={hasSchedule}
                status={event.status}
                format={event.format}
                date={event.date}
                startTime={event.start_time}
                location={event.location}
                ratingEligible={event.rating_eligible}
                allowGuests={event.allow_guests}
                onAddPlayers={() => setPlayerManagementOpen(true)}
                onEditEvent={() => setEditDialogOpen(true)}
                onGoToPlayers={() => openTab("players")}
              />
            </aside>
          )}
        </div>{/* /desktop grid */}
      </main>

      {/* One schedule-review surface for first generation and later rebuilds. */}
      {removeReview && <AlertDialog open onOpenChange={next => { if (!next) setRemoveReview(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">Remove {removeReview.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {loadError || (removeReview.version !== event.schedule_version
                ? "The schedule changed. Close this dialog and check the roster again."
                : !hasSchedule ? "Remove this player from the draft roster? No courts will be generated."
                : activeRoster.length <= 4 ? "A scheduled rotation needs four active players. Use Manage players to make a substitution."
                : "Remaining rounds will be rebalanced. Saved results stay in place. If this player is on court, you’ll choose how to handle their game next.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {event.equal_games && hasSchedule && activeRoster.length > 4 && !loadError && removeReview.version === event.schedule_version && (
            <label className="flex items-center gap-3 rounded-xl bg-muted/40 p-3 text-sm">
              <input type="checkbox" className="size-5 shrink-0 accent-primary" checked={!!removeReview.allowBalanced}
                onChange={e => setRemoveReview({ ...removeReview, allowBalanced: e.target.checked })} />
              Allow balanced games if equal totals become impossible
            </label>
          )}
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel>Keep player</AlertDialogCancel>
            <Button variant="destructive"
              disabled={!!loadError || !!eventAction.label || event.voided || event.status === "completed" ||
                (hasSchedule && activeRoster.length <= 4) || removeReview.version !== event.schedule_version || !players.some(p => p.id === removeReview.id && p.active)}
              onClick={() => {
                setRemoveReview(null);
                void handleMarkInactive(removeReview.id, !!removeReview.allowBalanced, removeReview.version)
                  .catch(error => toast.error(getErrorMessage(error, "Could not remove this player.")));
              }}>Remove player</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>}

      <AlertDialog open={regenConfirmOpen} onOpenChange={setRegenConfirmOpen}>
        <AlertDialogContent className="max-h-[min(90dvh,760px)] overflow-y-auto sm:max-w-xl">
          <AlertDialogHeader>
            <div className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary/80">
              Schedule review
            </div>
            <AlertDialogTitle className="text-[20px] font-extrabold tracking-[-0.01em]">
              {hasSchedule ? "Rebalance the adjustable rounds?" : "Generate this rotation?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {hasSchedule
                ? repairFromRound > 1
                  ? `Rounds 1–${repairFromRound - 1} stay protected. From Round ${repairFromRound} forward, courts, rests, partners, and opponents adapt together.`
                  : "No rounds are locked yet. Courts, rests, partners, and opponents will all rebalance together."
                : "Review the projected court use, rests, game totals, and fairness before creating matchups."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <ScheduleImpactPreview
            equalGames={event.equal_games ?? false}
            playerCount={activeRoster.length}
            courtCount={event.num_courts}
            gamesPerPlayer={event.games_per_player || 3}
            currentRound={event.current_round}
            preserveCompleted={hasSchedule}
            title={hasSchedule ? "Rebuild impact" : "First rotation"}
            compact
            plan={currentSchedulePlan}
            getPlayerName={getImpactPlayerName}
            showImpactSummary={hasSchedule}
          />
          <AlertDialogFooter>
            <AlertDialogCancel>{hasSchedule ? "Keep current schedule" : "Not yet"}</AlertDialogCancel>
            <AlertDialogAction
              onClick={runRegenerateSchedule}
              disabled={!canGenerate || currentSchedulePlan?.ok === false}
            >
              {hasSchedule ? "Apply rebuild" : "Generate schedule"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteDialogOpen} onOpenChange={next => { if (!deletingEventRef.current) setDeleteDialogOpen(next); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{event.status === "completed" ? "Void this Round Robin?" : "Cancel this Round Robin?"}</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="block break-words font-semibold text-foreground">{event.name}</span>
              {loadError || "Voiding keeps the event in history. Permanent deletion cannot be undone."}
            </AlertDialogDescription>
          </AlertDialogHeader>

          {/* Two-mode picker — replaces the previous single-mode dialog
              that couldn't be toggled in place. Each option is a
              tappable card with copy + warning. */}
          <div className="grid grid-cols-1 gap-2 my-2">
            {/* VOID — soft cancel. Always available to the host. */}
            <button
              type="button"
              aria-pressed={deleteMode === "void"} disabled={deletingEvent}
              onClick={() => setDeleteMode('void')}
              className={cn(
                "text-left rounded-lg border-2 p-3 transition-all",
                deleteMode === 'void'
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-border/80 hover:bg-muted/30",
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0",
                    deleteMode === 'void'
                      ? "bg-primary/15 text-primary"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Ban className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm">Void event</div>
                  <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    Keeps the record with a "Voided" badge. Matches stop
                    counting toward ratings. Reversible by an admin.
                  </div>
                </div>
              </div>
            </button>

            {/* DELETE — hard, irreversible. Disabled (not just warned)
                when the event has scores and the user is not an admin. */}
            <button
              type="button"
              onClick={() => setDeleteMode('hard')}
              aria-pressed={deleteMode === "hard"}
              disabled={deletingEvent || (hasScores && !isAdmin)}
              className={cn(
                "text-left rounded-lg border-2 p-3 transition-all",
                deleteMode === 'hard'
                  ? "border-destructive bg-destructive/5"
                  : "border-border hover:border-border/80 hover:bg-muted/30",
                hasScores && !isAdmin && "opacity-50 cursor-not-allowed",
              )}
            >
              <div className="flex items-start gap-3">
                <div
                  className={cn(
                    "h-9 w-9 rounded-lg flex items-center justify-center flex-shrink-0",
                    deleteMode === 'hard'
                      ? "bg-destructive/15 text-destructive"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Trash2 className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm">Delete permanently</div>
                  <div className="text-xs text-muted-foreground mt-0.5 leading-snug">
                    {hasScores && !isAdmin
                      ? "Disabled — this event has saved scores. Void instead, or ask an admin to hard-delete."
                      : "Removes the schedule, players, and all records. Cannot be undone."}
                  </div>
                </div>
              </div>
            </button>
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingEvent}>Keep event</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void handleDeleteEvent(); }}
              disabled={deletingEvent || !!loadError || event.voided || (deleteMode === 'hard' && hasScores && !isAdmin)}
              className={deleteMode === 'hard' ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90' : ''}
            >
              {deletingEvent ? 'Updating event…' : deleteMode === 'void' ? 'Void event' : 'Delete permanently'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {event && (
        <>
          <EditEventDialog
            open={editDialogOpen}
            onOpenChange={setEditDialogOpen}
            event={event}
            onSave={handleSaveEventSettings}
            playerCount={activeRoster.length}
            onOpenSchedule={() => {
              setEditDialogOpen(false);
              setCourtsRoundsOpen(true);
            }}
          />
          
          <PlayerManagementDialog
            open={playerManagementOpen}
            onOpenChange={setPlayerManagementOpen}
            players={players}
            schedule={schedule}
            scheduleVersion={event.schedule_version ?? 0}
            onRefresh={refreshForEdit}
            eventStatus={event.status}
            currentRound={event.current_round}
            totalRounds={event.num_rounds}
            hasSchedule={hasSchedule}
            firstAdjustableRound={repairFromRound}
            groupId={event.group_id}
            genderFilter={event.format === "male" ? "male" : event.format === "female" ? "female" : undefined}
            eventFormat={(event.format || "open") as EventFormat}
            ratingEligible={event.rating_eligible}
            equalGames={event.equal_games}
            previewAdditions={previewAdditions}
            onAddPlayers={handleAddPlayers}
            onMarkInactive={handleMarkInactive}
            onSubstitute={handleSubstitute}
          />

          {activeMatchPrompt && (
            <ActiveMatchResolutionDialog
              open={!!activeMatchPrompt}
              onOpenChange={(o) => {
                if (!o && !resolvingActiveMatch) { activeMatchPrompt.cancel(); setActiveMatchPrompt(null); setPlayerManagementOpen(true); }
              }}
              participantName={activeMatchPrompt.participantName}
              courtNo={activeMatchPrompt.courtNo}
              isScored={activeMatchPrompt.isScored}
              canAbandon={activeMatchPrompt.canAbandon}
              team1Score={activeMatchPrompt.team1Score}
              team2Score={activeMatchPrompt.team2Score}
              loading={resolvingActiveMatch}
              onResolve={async (kind) => {
                setResolvingActiveMatch(true);
                try {
                  await activeMatchPrompt.run(kind);
                  setActiveMatchPrompt(null);
                } catch {
                  // Reject the original roster action so its persistent error
                  // and recovery controls are visible. Do not trap the host
                  // retrying a closure pinned to an old event version.
                  setActiveMatchPrompt(null);
                  setPlayerManagementOpen(true);
                } finally {
                  setResolvingActiveMatch(false);
                }
              }}
            />
          )}

          <CourtsRoundsDialog
            open={courtsRoundsOpen}
            onOpenChange={setCourtsRoundsOpen}
            currentCourts={event.num_courts}
            currentGamesPerPlayer={event.games_per_player || 3}
            currentEqualGames={event.equal_games ?? false}
            currentTotalRounds={event.num_rounds}
            currentRound={event.current_round}
            hasScores={hasScores}
            hasSchedule={hasSchedule}
            totalPlayers={activeRoster.length}
            estimatedPlayerCount={Math.max(4, activeRoster.length, event.max_players ?? 0)}
            onApply={handleApplyScheduleSettings}
            getImpactPlan={buildScheduleImpactPlan}
            getPlayerName={getImpactPlayerName}
          />

          <ScheduleEditorDialog
            open={scheduleEditorOpen}
            initialRound={workspaceRound}
            onOpenChange={setScheduleEditorOpen}
            schedule={schedule}
            scheduleVersion={event.schedule_version ?? 0}
            onRefresh={refreshForEdit}
            onManagePlayers={() => { setScheduleEditorOpen(false); setPlayerManagementOpen(true); }}
            onManageScores={round => { setScheduleEditorOpen(false); setScoreManagementRound(round); }}
            currentRound={event.current_round}
            eventStatus={event.status}
            eventFormat={event.format}
            numCourts={event.num_courts}
            getPlayerName={getPlayerName}
            onRotatePartners={handleRotatePartners}
            onSwapOpponents={handleSwapOpponents}
            onMoveCourt={handleMoveCourt}
          />

          <ScoreManagementDialog
            eventStatus={event.voided ? "voided" : event.status}
            scheduleVersion={event.schedule_version ?? 0}
            loadError={loadError}
            onRefresh={() => void fetchEventDetails()}
            open={scoreManagementRound !== null}
            currentRound={currentRound}
            initialRound={scoreManagementRound ?? undefined}
            onOpenChange={open => { if (!open) setScoreManagementRound(null); }}
            schedule={schedule}
            isAdmin={isAdmin}
            ratingEligible={event.rating_eligible}
            getPlayerName={getPlayerName}
            onEditScore={handleEditMatchScore}
            onVoidMatch={handleVoidMatch}
            onDeleteMatch={handleDeleteMatch}
          />

          <AuditHistoryDialog
            open={auditHistoryOpen}
            onOpenChange={setAuditHistoryOpen}
            auditEntries={auditEntries}
          />

          {inviteGuest && (
            <GuestInviteDialog
              open={!!inviteGuest}
              onOpenChange={(o) => !o && setInviteGuest(null)}
              guestPlayerId={inviteGuest.id}
              guestDisplayName={inviteGuest.name}
              defaultEmail={inviteGuest.email}
            />
          )}



          <EditNotifications
            eventId={id || ""}
            userId={userId}
            isOrganizer={isOrganizer}
          />
        </>
      )}
      </div>

      {reviewKey !== null && review && (
        <CompletionReviewDialog name={event.name} review={review} stale={reviewKey !== review.key}
          busy={completingEvent} loadError={loadError} onCancel={() => setReviewKey(null)}
          onRefresh={() => void fetchEventDetails()} onReview={() => setReviewKey(review.key)}
          onRound={round => { setReviewKey(null); viewRound(round); openTab("schedule"); }}
          onConfirm={confirmCompletion} />
      )}
    </div>
    </MotionConfig>
  );
}
