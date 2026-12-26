/**
 * EVENT REGISTRATION HOOKS
 * 
 * This file manages registrations for the UNIFIED EVENT SYSTEM (unified_events table).
 * These registrations are stored in the `event_registrations` table.
 * 
 * USE CASE: Tournaments, unified events, and events managed through the
 * central event discovery system.
 * 
 * NOTE: Venue-specific events (socials, clinics, open play) created through
 * VenueEvents.tsx use a SEPARATE table: `venue_event_registrations`.
 * That table is managed by EventRegistrationsDialog.tsx in the venue admin.
 * 
 * This architectural separation allows:
 * - Venues to manage casual events independently
 * - Tournaments to have specialized features (divisions, payments, teams)
 * - Different RLS policies for different access patterns
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { isTournamentsEnabled } from "@/lib/tournaments/featureFlag";
import { useAuthState } from "@/hooks/useAuthState";

export type RegistrationStatus = 
  | "pending"
  | "confirmed"
  | "waitlisted"
  | "cancelled"
  | "checked_in"
  | "no_show";

export interface EventRegistration {
  id: string;
  event_id: string;
  user_id: string;
  status: RegistrationStatus;
  team_id: string | null;
  team_role: string | null;
  registered_at: string;
  confirmed_at: string | null;
  checked_in_at: string | null;
  cancelled_at: string | null;
  waitlist_position: number | null;
  promoted_at: string | null;
  notes: string | null;
}

export interface RegistrationWithProfile extends EventRegistration {
  profile?: {
    id: string;
    full_name: string | null;
    display_name: string | null;
    avatar_url: string | null;
  };
}

// Hook for event registrations (admin view)
export function useEventRegistrations(eventId: string | undefined) {
  const queryClient = useQueryClient();

  const registrationsQuery = useQuery({
    queryKey: ["event-registrations", eventId],
    queryFn: async () => {
      if (!eventId) return [];

      // Fetch registrations
      const { data: registrations, error } = await supabase
        .from("event_registrations")
        .select("*")
        .eq("event_id", eventId)
        .order("registered_at", { ascending: true });

      if (error) throw error;
      if (!registrations) return [];

      // Fetch profiles for all users
      const userIds = registrations.map(r => r.user_id);
      const { data: profiles } = await supabase
        .from("profiles_public")
        .select("id, full_name, display_name, avatar_url")
        .in("id", userIds);

      // Combine registrations with profiles
      return registrations.map(reg => ({
        ...reg,
        status: reg.status as RegistrationStatus,
        profile: profiles?.find(p => p.id === reg.user_id),
      })) as RegistrationWithProfile[];
    },
    enabled: !!eventId,
  });

  const updateRegistration = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: RegistrationStatus }) => {
      const updates: Partial<EventRegistration> = { status };
      
      if (status === "confirmed") {
        updates.confirmed_at = new Date().toISOString();
      } else if (status === "checked_in") {
        updates.checked_in_at = new Date().toISOString();
      } else if (status === "cancelled") {
        updates.cancelled_at = new Date().toISOString();
      }

      const { data, error } = await supabase
        .from("event_registrations")
        .update(updates)
        .eq("id", id)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event-registrations", eventId] });
      toast.success("Registration updated");
    },
    onError: (error: Error) => {
      toast.error("Failed to update registration: " + error.message);
    },
  });

  const promoteFromWaitlist = useMutation({
    mutationFn: async (registrationId: string) => {
      const { data, error } = await supabase
        .from("event_registrations")
        .update({ 
          status: "confirmed",
          confirmed_at: new Date().toISOString(),
          promoted_at: new Date().toISOString(),
        })
        .eq("id", registrationId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event-registrations", eventId] });
      toast.success("Promoted from waitlist");
    },
    onError: (error: Error) => {
      toast.error("Failed to promote: " + error.message);
    },
  });

  const checkIn = useMutation({
    mutationFn: async (registrationId: string) => {
      const { data, error } = await supabase
        .from("event_registrations")
        .update({ 
          status: "checked_in",
          checked_in_at: new Date().toISOString(),
        })
        .eq("id", registrationId)
        .select()
        .single();

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["event-registrations", eventId] });
      toast.success("Player checked in");
    },
    onError: (error: Error) => {
      toast.error("Failed to check in: " + error.message);
    },
  });

  const confirmedRegistrations = registrationsQuery.data?.filter(
    r => r.status === "confirmed" || r.status === "checked_in"
  ) ?? [];

  const waitlistedRegistrations = registrationsQuery.data?.filter(
    r => r.status === "waitlisted"
  ) ?? [];

  return {
    registrations: registrationsQuery.data ?? [],
    confirmedRegistrations,
    waitlistedRegistrations,
    isLoading: registrationsQuery.isLoading,
    error: registrationsQuery.error,
    refetch: registrationsQuery.refetch,
    updateRegistration,
    promoteFromWaitlist,
    checkIn,
  };
}

// Hook for user's own registrations
export function useMyEventRegistrations() {
  const queryClient = useQueryClient();
  const { user, loading } = useAuthState();
  const accountId = user?.id;

  const registrationsQuery = useQuery({
    queryKey: ["my-event-registrations", accountId],
    enabled: !!accountId && !loading,
    staleTime: 0,
    queryFn: async ({ signal }) => {
      if (!accountId) return [];
      const { data, error } = await supabase
        .from("event_registrations")
        .select(`
          id, event_id, user_id, status, registered_at, waitlist_position,
          event:unified_events(
            id,
            title,
            event_type,
            legacy_table, legacy_id, status,
            start_time,
            end_time,
            venue_id,
            host_venue_id
          )
        `)
        .eq("user_id", accountId)
        .order("registered_at", { ascending: false })
        .abortSignal(signal);

      if (error) throw error;
      return data.filter(row => isTournamentsEnabled() || row.event?.event_type !== "tournament");
    },
  });

  const registerForEvent = useMutation({
    mutationFn: async ({ eventId, waitlist }: { eventId: string; waitlist: boolean }) => {
      if (!accountId) throw new Error("Sign in to join this event.");
      const { data, error } = await supabase.rpc("register_free_play_event", {
        p_event_id: eventId, p_user_id: accountId, p_waitlist: waitlist,
      });
      if (error) throw error;
      if (data !== "confirmed" && data !== "waitlisted") throw new Error("Check My Events for your status.");
      return data;
    },
    onSettled: async (_, __, { eventId }) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["my-event-registrations", accountId] }),
        queryClient.invalidateQueries({ queryKey: ["discover-events"] }),
        queryClient.invalidateQueries({ queryKey: ["browse-events"] }),
        queryClient.invalidateQueries({ queryKey: ["play-event", eventId] }),
        queryClient.invalidateQueries({ queryKey: ["event-registrations", eventId] }),
      ]);
    },
    onSuccess: status => { toast.success(status === "waitlisted" ? "Added to waitlist" : "Registration confirmed"); },
  });

  const cancelRegistration = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      if (!accountId) throw new Error("Sign in to manage your registration.");
      if (!["confirmed", "waitlisted", "pending"].includes(status)) throw new Error("Check your registration status.");
      const { data, error } = await supabase
        .from("event_registrations")
        .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
        .eq("id", id)
        .eq("user_id", accountId)
        .eq("status", status)
        .select("id, event_id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your registration changed. Check My Events and try again.");
      return data;
    },
    onSuccess: (row) => {
      queryClient.setQueryData<typeof registrationsQuery.data>(["my-event-registrations", accountId], rows =>
        rows?.map(reg => reg.id === row.id ? { ...reg, status: "cancelled" } : reg));
      queryClient.invalidateQueries({ queryKey: ["my-event-registrations", accountId] });
      queryClient.invalidateQueries({ queryKey: ["discover-events"] });
      queryClient.invalidateQueries({ queryKey: ["play-event", row.event_id] });
      queryClient.invalidateQueries({ queryKey: ["browse-events"] });
      queryClient.invalidateQueries({ queryKey: ["event-registrations", row.event_id] });
      toast.success("Registration cancelled");
    },
    onError: (error: Error) => {
      toast.error("Failed to cancel: " + error.message);
    },
  });

  const isRegisteredForEvent = (eventId: string): boolean => {
    return registrationsQuery.data?.some(
      r => r.event_id === eventId && r.status !== "cancelled"
    ) ?? false;
  };

  const getRegistrationForEvent = (eventId: string) => {
    return registrationsQuery.data?.find(
      r => r.event_id === eventId && r.status !== "cancelled"
    );
  };

  return {
    registrations: registrationsQuery.data ?? [],
    isLoading: loading || registrationsQuery.isLoading,
    isFetching: registrationsQuery.isFetching,
    error: registrationsQuery.error,
    refetch: registrationsQuery.refetch,
    registerForEvent,
    cancelRegistration,
    isRegisteredForEvent,
    getRegistrationForEvent,
  };
}
