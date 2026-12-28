// Venue migrations newer than the generated schema. Keep reads typed without
// inventing write access to private sandbox settings.
import type { Database } from "./types";
import type { BookingSource } from "@/lib/venues/bookings";
import type { Reservation } from "@/lib/venues/availability";
import type { VenueDaySession } from "@/hooks/useVenueDay";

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
