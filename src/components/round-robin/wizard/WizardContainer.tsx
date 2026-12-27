import { useReviewReady } from "@/hooks/useReviewReady";
import { useBackAction } from "@/hooks/useBackAction";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useSetupDraft } from "@/hooks/useSetupDraft";
import { RestoredSetup } from "@/components/layout/RestoredSetup";
import { useState, useRef } from "react";
import { RoundRobinPendingAction } from "../RoundRobinPendingAction";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import { CreationHeader } from "@/components/layout/CreationFlow";
import { Logo } from "@/components/Logo";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { PRESSABLE } from "@/lib/motion";
import { haptic } from "@/lib/haptics";
import { WizardStepMenu } from "./WizardStepMenu";
import { WizardEventPreview, EventPreviewButton } from "./WizardEventPreview";
import "./wizard.css";
import { WizardCard } from "./WizardCard";
import { WizardNavigation } from "./WizardNavigation";
import { useWizardSteps, WizardFormData, hasNamedRoster, wizardPlayerCount, wizardSchedule, wizardEventDetails, DEFAULT_DEADLINE, type DeadlinePreset } from "./hooks/useWizardSteps";
import { EventModeStep } from "./steps/EventModeStep";
import { FormatStep } from "./steps/FormatStep";
import { DetailsStep } from "./steps/DetailsStep";
import { PlayersStep } from "./steps/PlayersStep";
import { ScheduleStep } from "./steps/ScheduleStep";
import { DateTimeStep } from "./steps/DateTimeStep";
import { RatingsStep } from "./steps/RatingsStep";
import { ReviewStep } from "./steps/ReviewStep";
import { GroupShareStep } from "./steps/GroupShareStep";
import { rosterGenderIssue } from "@/lib/roundRobin/participantGender";

export function WizardContainer() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // Optional ?groupId=… — when launched from a group page, pre-select that
  // group and default to "shared_group" visibility.
  const presetGroupId = searchParams.get("groupId");
  const [loading, setLoading] = useState(false);
  const [resolvingCity, setResolvingCity] = useState(false);
  const [createError, setCreateError] = useState(false);
  const creatingRef = useRef(false);
  const back = useReturnNavigation("/player/round-robins", "Round robins");
  const [direction, setDirection] = useState(1);
  const initial: WizardFormData = {
    eventMode: "immediate",
    eventName: "",
    locationId: "",
    locationLabel: "",
    cityLabel: "",
    cityPlaceId: "",
    format: "open",
    selectedPlayers: [],

    playerCount: 8,
    playerInputMethod: null,
    courtCount: 2,
    gamesPerPlayer: 3,
    equalGames: true,
    eventDate: "",
    startTime: "",
    registrationDeadline: "",
    ratingEligible: true,
    ratingType: "league",
    notes: "",
    isPublished: false,
    maxPlayers: 20,
    isInviteOnly: false,
    groupVisibility: presetGroupId ? "shared_group" : "personal",
    groupId: presetGroupId,
    allowGuests: false,
  };
  const draft = useSetupDraft('round-robin:' + (presetGroupId ?? 'personal'), {
    formData: initial, currentStepIndex: 0, furthestStep: 0, editingFromReview: false,
    deadlinePreset: DEFAULT_DEADLINE as DeadlinePreset | null,
  }, ({ currentStepIndex, formData }) => Number.isInteger(currentStepIndex) && currentStepIndex >= 0
    && Array.isArray(formData?.selectedPlayers) && formData.selectedPlayers.every(player => typeof player?.id === 'string')
    && typeof formData.eventName === 'string' && typeof formData.eventDate === 'string');
  const { currentStepIndex: savedStep, furthestStep, editingFromReview, deadlinePreset, formData } = draft.data;
  const setFormData = draft.setter('formData');
  const setCurrentStepIndex = draft.setter('currentStepIndex');
  const setFurthestStep = draft.setter('furthestStep');
  const setEditingFromReview = draft.setter('editingFromReview');
  const setDeadlinePreset = draft.setter('deadlinePreset');

  const { steps, totalSteps, isStepValid } = useWizardSteps(formData);
  const currentStepIndex = savedStep < totalSteps ? savedStep : 0;
  const currentStep = steps[currentStepIndex];
  const isValid = isStepValid(currentStep.id) && !resolvingCity;
  const isLastStep = currentStepIndex === totalSteps - 1;
  const reviewReady = useReviewReady(isLastStep);
  // An edit can change the required steps, e.g. switching to Plan ahead.
  const incomplete = isLastStep ? steps.findIndex(item => !isStepValid(item.id)) : -1;

  const namedRoster = hasNamedRoster(formData);
  const hasGuests = formData.selectedPlayers.some(player => player.isGuest);
  const changeGuestAccess = (allowed: boolean) => {
    if (!allowed && namedRoster && hasGuests) {
      toast.info("Remove guests from the player list before turning off guest access.");
      return;
    }
    updateFormData("allowGuests", allowed);
  };

  const updateFormData = <K extends keyof WizardFormData>(key: K, value: WizardFormData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const goNext = () => {
    if (!loading && isValid && currentStepIndex < totalSteps - 1) {
      goToStep(currentStepIndex + 1);
    }
  };

  const goBack = () => {
    if (!loading && currentStepIndex > 0) {
      goToStep(currentStepIndex - 1);
    }
  };

  const goToStep = (index: number) => {
    if (loading || index < 0 || index >= totalSteps) return;
    setCreateError(false);
    setDirection(index > currentStepIndex ? 1 : -1);
    setCurrentStepIndex(index);
    setFurthestStep((previous) => Math.max(previous, index));
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  useBackAction(loading || currentStepIndex > 0 || editingFromReview ? () => {
    if (loading) return;
    if (editingFromReview) {
      setEditingFromReview(false);
      goToStep(totalSteps - 1);
    } else goBack();
  } : undefined);

  const editStep = (index: number) => {
    if (loading || index === currentStepIndex) return;
    setEditingFromReview(true);
    goToStep(index);
  };

  const handleContinue = async () => {
    if (loading || !isValid) return;
    if (isLastStep) {
      if (!reviewReady) return;
      if (incomplete >= 0) {
        editStep(incomplete);
        return;
      }
      await handleCreate();
    } else {
      goNext();
    }
  };

  const handleSkip = () => {
    goToStep(totalSteps - 1);
  };

  const handleCreate = async () => {
    if (creatingRef.current) return;
    if (!isLastStep || !reviewReady || incomplete >= 0) return;
    const name = formData.eventName.trim();
    const locationLabel = formData.locationLabel.trim();

    if (!name) {
      toast.error("Event name is required");
      return;
    }
    if (!locationLabel) {
      toast.error("Location name is required");
      return;
    }

    const playerCount = wizardPlayerCount(formData);

    if (formData.eventMode === "immediate" && playerCount < 4) {
      toast.error("At least 4 players are required");
      return;
    }

    if (formData.eventMode === "open_registration") {
      if (!formData.eventDate || !formData.registrationDeadline) {
        toast.error("Event date and registration deadline are required");
        return;
      }
      if (new Date(formData.registrationDeadline) >= new Date(formData.eventDate)) {
        toast.error("Registration deadline must be before event date");
        return;
      }
    }

    // Validate format requirements for immediate mode with specific players
    if (namedRoster) {
      const genderIssue = rosterGenderIssue(
        formData.format,
        formData.selectedPlayers.map((player) => player.gender),
      );
      if (genderIssue) {
        toast.error(genderIssue);
        return;
      }
    }

    creatingRef.current = true;
    setLoading(true);
    setCreateError(false);
    let eventId: string | undefined;
    const unfinished = new Set<string>();
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate("/auth");
        return;
      }

      const { projectedRounds } = wizardSchedule(formData);
      const details = wizardEventDetails(formData);

      const { data: event, error: eventError } = await supabase
        .from("round_robin_events")
        .insert({
          name,
          ...details,
          notes: formData.notes.trim() || null,
          organizer_id: user.id,
          // Inert venue_id column (venue feature retired) — always null.
          venue_id: null,
          num_courts: formData.courtCount,
          games_per_player: formData.gamesPerPlayer,
          equal_games: formData.equalGames ?? true,
          rating_eligible: formData.allowGuests ? false : formData.ratingEligible,
          rating_type: formData.ratingType,
          allow_guests: formData.allowGuests,
          format: formData.format,
          // Discriminator: 'immediate' / 'open_registration' / 'invite_only'.
          // When isInviteOnly is checked alongside open_registration mode,
          // we store 'invite_only' so the DB trigger generates a unique
          // invite_code AND so the discovery feed query (which filters on
          // registration_mode='open_registration') hides this event.
          registration_mode:
            formData.eventMode === "open_registration" && formData.isInviteOnly
              ? "invite_only"
              : formData.eventMode,
          num_rounds: projectedRounds,
          registration_deadline: formData.eventMode === "open_registration"
            ? new Date(formData.registrationDeadline).toISOString()
            : null,
          max_players: formData.eventMode === "open_registration" ? formData.maxPlayers : null,
          // Invite-only events are never published to the public Available
          // feed — surface only through code entry.
          is_published:
            formData.eventMode === "open_registration"
              ? (formData.isInviteOnly ? false : formData.isPublished)
              : null,
          group_id: formData.groupVisibility !== "personal" ? formData.groupId : null,
          group_visibility: formData.groupVisibility,
        } as never)
        .select()
        .single();

      if (eventError) throw eventError;
      if (!event?.id) throw new Error("Missing event ID");
      // After the insert, always open the saved event. Retrying the whole
      // form to fix a roster or community update would create a duplicate.
      eventId = event.id;
      const share = formData.groupVisibility === "shared_group" && !!formData.groupId;
      if (namedRoster) unfinished.add("player list");
      if (share) {
        unfinished.add("community post");
        unfinished.add("calendar entry");
      }

      // Add players for immediate mode with selected players (real + guests).
      // Guests come from PlayerPickerSheet as { id: <guest_player_id>, isGuest: true }
      // (the picker persists new guest names to the guest_players table before
      // returning them, so the id is always a real DB uuid we can FK to).
      if (namedRoster) {
        const playerInserts = formData.selectedPlayers.map((p) => ({
          event_id: event.id,
          player_id: p.isGuest ? null : p.id,
          guest_player_id: p.isGuest ? p.id : null,
          guest_name: p.isGuest ? (p.display_name || p.full_name) : null,
          registration_status: "confirmed",
        }));

        const { error: playersError } = await supabase
          .from("round_robin_players")
          .insert(playerInserts as never);

        if (playersError) throw playersError;
        unfinished.delete("player list");
      }
      // If shared with a group, post it to the group's feed (unpinned) and
      // add it to the group's calendar so it shows up in one feed slot plus
      // the schedule — no rail duplication.
      if (share) {
        // Build the actual event start/end for both the post copy and the
        // calendar entry. Immediate mode starts now; scheduled modes use the
        // user-picked date + time.
        const eventStart = new Date(`${details.date}T${details.start_time}`);
        const eventEnd = new Date(eventStart.getTime() + 2 * 60 * 60 * 1000); // default 2h block

        const dateLabel = eventStart.toLocaleDateString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
        });
        const timeLabel = eventStart.toLocaleTimeString(undefined, {
          hour: "numeric",
          minute: "2-digit",
        });

        const { error: postError } = await supabase.from("group_posts").insert({
          group_id: formData.groupId,
          user_id: user.id,
          type: "round_robin",
          title: name,
          content: formData.notes.trim() || `Round Robin on ${dateLabel} at ${timeLabel}`,
          pinned: false,
          round_robin_event_id: event.id,
        } as never);
        if (!postError) unfinished.delete("community post");

        const { error: calError } = await supabase.from("group_events").insert({
          group_id: formData.groupId,
          created_by: user.id,
          title: name,
          description: formData.notes.trim() || `Round Robin event`,
          start_time: eventStart.toISOString(),
          end_time: eventEnd.toISOString(),
          location_type: "custom",
          venue_id: null,
          custom_location: details.location,
          capacity: formData.eventMode === "open_registration" ? formData.maxPlayers : null,
        } as never);
        if (!calError) unfinished.delete("calendar entry");
      }

      // Show a single warning below if any follow-up still needs attention.
      if (unfinished.size) return;
      if (formData.eventMode === "open_registration" && formData.isInviteOnly && event.invite_code) {
        toast.success(`Invite code: ${event.invite_code}`, {
          description: "Share this code so players can join. The full code is also on the event page.",
          duration: 10000,
        });
      } else {
        const successMessage = formData.eventMode === "immediate"
          ? "Event created successfully!"
          : formData.isPublished
            ? "Event created and published!"
            : "Event created in draft mode.";
        toast.success(successMessage);
      }
      haptic("success");
    } catch {
      if (!eventId) setCreateError(true);
    } finally {
      if (eventId) {
        if (unfinished.size) {
          toast.warning("Round robin created", {
            description: unfinished.has("player list")
              ? "Check the player list before starting play." + (unfinished.has("community post") ? " Community sharing was skipped." : "")
              : `Check the ${[...unfinished].join(" and ")} in your community. We couldn’t confirm sharing.`,
            duration: 10000,
          });
        }
        draft.clear();
        navigate(`/round-robin/${eventId}`, { replace: true });
      } else {
        creatingRef.current = false;
        setLoading(false);
      }
    }
  };

  const renderStep = () => {
    switch (currentStep.id) {
      case "mode":
        return (
          <EventModeStep
            value={formData.eventMode}
            onChange={(v) => updateFormData("eventMode", v)}
          />
        );
      case "format":
        return (
          <FormatStep
            value={formData.format}
            onChange={(v) => updateFormData("format", v)}
          />
        );
      case "details":
        return (
          <DetailsStep
            eventName={formData.eventName}
            onEventNameChange={(v) => updateFormData("eventName", v)}
            locationLabel={formData.locationLabel}
            onLocationLabelChange={(v) => updateFormData("locationLabel", v)}
            cityLabel={formData.cityLabel}
            cityPlaceId={formData.cityPlaceId}
            onResolvingChange={setResolvingCity}
            onCityChange={(label, placeId) => {
              updateFormData("cityLabel", label);
              updateFormData("cityPlaceId", placeId);
            }}
            notes={formData.notes}
            onNotesChange={(v) => updateFormData("notes", v)}
            eventMode={formData.eventMode}
            isInviteOnly={formData.isInviteOnly}
            onIsInviteOnlyChange={(v) => updateFormData("isInviteOnly", v)}
          />
        );

      case "players":
        return (
          <PlayersStep
            eventMode={formData.eventMode}
            selectedPlayers={formData.selectedPlayers}
            onPlayersChange={(v) => updateFormData("selectedPlayers", v)}
            playerCount={formData.playerCount}
            onPlayerCountChange={(v) => updateFormData("playerCount", v)}
            inputMethod={formData.playerInputMethod}
            onInputMethodChange={(v) => updateFormData("playerInputMethod", v)}
            format={formData.format}
            maxPlayers={formData.maxPlayers}
            onMaxPlayersChange={(v) => updateFormData("maxPlayers", v)}
            groupId={formData.groupVisibility !== "personal" ? formData.groupId : null}
            allowGuests={formData.allowGuests}
            onAllowGuestsChange={changeGuestAccess}
            onRatingEligibleChange={(v) => updateFormData("ratingEligible", v)}
          />
        );
      case "schedule":
        // Combined Courts + Games — see ScheduleStep for rationale.
        return (
          <ScheduleStep
            playerCount={wizardPlayerCount(formData)}
            courtCount={formData.courtCount}
            onCourtCountChange={(v) => updateFormData("courtCount", v)}
            gamesPerPlayer={formData.gamesPerPlayer}
            equalGames={formData.equalGames ?? true}
            onEqualGamesChange={(value) => updateFormData("equalGames", value)}
            onGamesPerPlayerChange={(v) => updateFormData("gamesPerPlayer", v)}
            format={formData.format}
            selectedPlayers={formData.selectedPlayers}
            rosterCompositionKnown={namedRoster}
          />
        );
      case "datetime":
        return (
          <DateTimeStep
            eventMode={formData.eventMode}
            eventDate={formData.eventDate}
            onEventDateChange={(v) => updateFormData("eventDate", v)}
            startTime={formData.startTime}
            onStartTimeChange={(v) => updateFormData("startTime", v)}
            registrationDeadline={formData.registrationDeadline}
            deadlinePreset={deadlinePreset}
            onDeadlinePresetChange={setDeadlinePreset}
            onRegistrationDeadlineChange={(v) => updateFormData("registrationDeadline", v)}
          />
        );
      case "ratings":
        return (
          <RatingsStep
            ratingEligible={formData.ratingEligible}
            onRatingEligibleChange={(v) => updateFormData("ratingEligible", v)}
            ratingType={formData.ratingType}
            onRatingTypeChange={(v) => updateFormData("ratingType", v)}
            allowGuests={formData.allowGuests}
            onAllowGuestsChange={changeGuestAccess}
          />
        );
      case "sharing":
        return (
          <GroupShareStep
            visibility={formData.groupVisibility}
            groupId={formData.groupId}
            onChange={(v, gid) => {
              updateFormData("groupVisibility", v);
              updateFormData("groupId", gid);
            }}
          />
        );
      case "review":
        return (
          <ReviewStep
            formData={formData}
            incomplete={incomplete}
            onEdit={editStep}
          />
        );
      default:
        return null;
    }
  };

  const validationHints: Record<string, string> = {
    details: "Add an event name and location to continue.",
    players: formData.eventMode === "open_registration"
      ? "Allow at least 4 players to register."
      : !formData.playerInputMethod
        ? "Choose a player list or enter a count."
        : namedRoster && hasGuests && !formData.allowGuests
          ? "Allow guests or remove them from the roster."
          : "Add at least 4 eligible players.",
    schedule: formData.equalGames && formData.format === "mixed" && namedRoster
      ? "Equal games need the same number of men and women. Adjust the roster or turn off equal games."
      : "Choose at least 1 court and 1 game per player.",
    datetime: formData.eventMode === "immediate" ? "Choose a start time to continue." : "Set a date, start time, and an earlier registration deadline.",
    sharing: "Choose a community or select No community post.",
  };

  const menuProps = {
    steps, current: currentStepIndex, furthest: furthestStep, isStepValid, disabled: loading,
    onSelect: (index: number) => {
      if (index === currentStepIndex) return;
      if (isLastStep) return editStep(index);
      setEditingFromReview(false);
      goToStep(index);
    },
  };

  return (
    <>
    <RoundRobinPendingAction label={loading ? "Creating your round robin…" : null} />
    <div className="rr-wizard rr-studio-shell play-controls" data-step={currentStep.id} aria-busy={loading} {...(loading ? { inert: "" } : {})}>
      <header className="rr-wizard-header">
        <div className="rr-header-inner">
          <div className="flex min-w-0 items-center">
            <Link to="/player/dashboard" state={{ startAtTop: true }} aria-label="PULSE home" className="min-w-0">
              <Logo className="h-12 w-auto max-w-full" />
            </Link>
            <span className="rr-header-label rr-eyebrow">Event studio</span>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <EventPreviewButton formData={formData} />
            <Button variant="ghost" disabled={loading} onClick={back.goBack}
              className={cn("h-11 gap-2 px-2 text-secondary-foreground hover:bg-white/10 hover:text-white", PRESSABLE)}>
              <ArrowLeft className="h-4 w-4" /><span className="text-xs">Exit setup</span>
            </Button>
          </div>
        </div>
      </header>
      <div className="rr-masthead pulse-setup-body">
        <CreationHeader
          title="Create round robin"
          step={currentStepIndex}
          steps={steps.map(step => step.isOptional ? `${step.label} · Optional` : step.label)}
          action={<WizardStepMenu {...menuProps} mobile />}
        />
      </div>
      <div className="rr-layout pulse-setup-body">
        <WizardStepMenu {...menuProps} />
        <main className="rr-main" aria-label="Event setup">
          {draft.restored && <RestoredSetup onReset={() => { setCreateError(false); draft.clear(); }} />}
          <fieldset disabled={loading} className="rr-step-viewport min-w-0">
            <legend className="sr-only">{currentStep.label}</legend>
            <WizardCard key={currentStep.id} direction={furthestStep ? direction : undefined}>
              {renderStep()}
            </WizardCard>
          </fieldset>
        </main>
        <WizardEventPreview formData={formData} />
      </div>
      <WizardNavigation onContinue={handleContinue} onBack={goBack} canGoBack={currentStepIndex > 0 && !editingFromReview}
        createError={createError}
        onSkip={steps[currentStepIndex + 1]?.isOptional && currentStep.isOptional && !editingFromReview ? handleSkip : undefined}
        onReturnToReview={editingFromReview && !isLastStep ? () => { setEditingFromReview(false); goToStep(totalSteps - 1); } : undefined}
        incompleteLabel={steps[incomplete]?.label}
        isValid={isValid && (!isLastStep || reviewReady)} isOptional={currentStep.isOptional} isLastStep={isLastStep} isLoading={loading}
        nextLabel={steps[currentStepIndex + 1]?.label} hint={resolvingCity ? "Verifying city…" : validationHints[currentStep.id]} />
    </div>
    </>
  );
}
