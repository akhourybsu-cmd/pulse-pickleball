// Application migrations newer than the generated schema. Keep reads typed without
// inventing write access to private sandbox settings.
import type { PlatformAccess } from "@/lib/permissions";
import type { UsageReport } from "@/lib/admin/usage";
import type { Database } from "./types";
import type { BookingSource } from "@/lib/venues/bookings";
import type { Reservation } from "@/lib/venues/availability";
import type { VenueDaySession } from "@/hooks/useVenueDay";

import type { FailureKind, HealthSummary, LaunchStep } from "@/lib/launchHealth";

type CalendarWindow = { p_venue: string; p_from: string; p_to: string };

export type VenueSchema = Database & {
  public: {
    Tables: {
      group_events: { Row: { payment_order_id: string | null } };
      private_venue_sandboxes: {
        Row: { venue_id: string; owner_id: string; test_payments_enabled: boolean };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Functions: {
      record_launch_step: {
        Args: { p_visit: string; p_source: string; p_campaign: string; p_step: LaunchStep };
        Returns: boolean;
      };
      record_launch_failure: { Args: { p_kind: FailureKind; p_area: string; p_version: string }; Returns: undefined };
      platform_admin_access: { Args: { p_user_id: string }; Returns: PlatformAccess };
      admin_usage: { Args: { p_days: number }; Returns: UsageReport };
      admin_launch_health: { Args: { p_summary: boolean }; Returns: HealthSummary };
      admin_review_message_report: { Args: { p_report: string }; Returns: boolean };
      venue_my_private_bookings: { Args: Record<never, never>; Returns: BookingSource[] };
      venue_calendar_sessions: { Args: CalendarWindow; Returns: VenueDaySession[] };
      venue_checkout_holds: { Args: CalendarWindow; Returns: Reservation[] };
      can_upload_public_venue_media: { Args: { p_bucket: string; p_path: string }; Returns: boolean };
      get_venue_program_availability: {
        Args: { p_event: string };
        Returns: {
          pending_places: number;
          checkout_order_id: string | null;
          walk_in_places: number;
          viewer_desk_registration: boolean;
        };
      };
    };
  };
};
