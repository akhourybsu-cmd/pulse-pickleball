export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          admin_user_id: string
          created_at: string
          details: Json | null
          id: string
          ip_address: string | null
          resource_id: string | null
          resource_type: string
          user_agent: string | null
        }
        Insert: {
          action: string
          admin_user_id: string
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: string | null
          resource_id?: string | null
          resource_type: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          admin_user_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: string | null
          resource_id?: string | null
          resource_type?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      badges: {
        Row: {
          category: string
          code: string
          created_at: string | null
          description: string
          icon: string | null
          id: string
          name: string
          tier: number | null
        }
        Insert: {
          category: string
          code: string
          created_at?: string | null
          description: string
          icon?: string | null
          id?: string
          name: string
          tier?: number | null
        }
        Update: {
          category?: string
          code?: string
          created_at?: string | null
          description?: string
          icon?: string | null
          id?: string
          name?: string
          tier?: number | null
        }
        Relationships: []
      }
      biometric_analytics: {
        Row: {
          created_at: string
          device_info: Json | null
          error_type: string | null
          event_type: string
          id: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          device_info?: Json | null
          error_type?: string | null
          event_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          device_info?: Json | null
          error_type?: string | null
          event_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      biometric_credentials: {
        Row: {
          created_at: string
          credential_id: string
          device_name: string
          id: string
          last_used_at: string | null
          public_key: string
          user_id: string
        }
        Insert: {
          created_at?: string
          credential_id: string
          device_name: string
          id?: string
          last_used_at?: string | null
          public_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          device_name?: string
          id?: string
          last_used_at?: string | null
          public_key?: string
          user_id?: string
        }
        Relationships: []
      }
      calendar_event_registrations: {
        Row: {
          created_at: string
          event_id: string
          id: string
          registered_at: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          registered_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          registered_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "calendar_event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "calendar_events"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_events: {
        Row: {
          capacity: number | null
          court_number: number
          created_at: string | null
          current_registrations: number | null
          description: string | null
          end_time: string
          event_type: string
          facility_id: string
          id: string
          instructor: string | null
          price: number | null
          rental_status: string | null
          series_id: string | null
          skill_level: string | null
          start_time: string
          title: string
          updated_at: string | null
        }
        Insert: {
          capacity?: number | null
          court_number: number
          created_at?: string | null
          current_registrations?: number | null
          description?: string | null
          end_time: string
          event_type: string
          facility_id: string
          id?: string
          instructor?: string | null
          price?: number | null
          rental_status?: string | null
          series_id?: string | null
          skill_level?: string | null
          start_time: string
          title: string
          updated_at?: string | null
        }
        Update: {
          capacity?: number | null
          court_number?: number
          created_at?: string | null
          current_registrations?: number | null
          description?: string | null
          end_time?: string
          event_type?: string
          facility_id?: string
          id?: string
          instructor?: string | null
          price?: number | null
          rental_status?: string | null
          series_id?: string | null
          skill_level?: string | null
          start_time?: string
          title?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      channel_messages: {
        Row: {
          body: string
          channel_id: string
          created_at: string
          id: number
          thread_id: number | null
          user_id: string
        }
        Insert: {
          body: string
          channel_id: string
          created_at?: string
          id?: number
          thread_id?: number | null
          user_id: string
        }
        Update: {
          body?: string
          channel_id?: string
          created_at?: string
          id?: number
          thread_id?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "channel_messages_channel_id_fkey"
            columns: ["channel_id"]
            isOneToOne: false
            referencedRelation: "court_channels"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "channel_messages_thread_id_fkey"
            columns: ["thread_id"]
            isOneToOne: false
            referencedRelation: "channel_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      check_ins: {
        Row: {
          checked_in_at: string | null
          id: string
          last_activity: string | null
          player_id: string
          session_id: string
          status: string
        }
        Insert: {
          checked_in_at?: string | null
          id?: string
          last_activity?: string | null
          player_id: string
          session_id: string
          status?: string
        }
        Update: {
          checked_in_at?: string | null
          id?: string
          last_activity?: string | null
          player_id?: string
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_ins_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_ins_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      citi_event_attendees: {
        Row: {
          checkin_timestamp: string | null
          event_id: string
          id: string
          joined_at: string
          promoted_at: string | null
          status: string
          user_id: string
        }
        Insert: {
          checkin_timestamp?: string | null
          event_id: string
          id?: string
          joined_at?: string
          promoted_at?: string | null
          status: string
          user_id: string
        }
        Update: {
          checkin_timestamp?: string | null
          event_id?: string
          id?: string
          joined_at?: string
          promoted_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "citi_event_attendees_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "citi_events"
            referencedColumns: ["id"]
          },
        ]
      }
      citi_events: {
        Row: {
          court_id: string
          created_at: string
          created_by: string
          description: string | null
          end_time: string
          id: string
          is_published: boolean
          max_players: number
          price_label: string | null
          skill_tag: string | null
          start_time: string
          title: string
          updated_at: string
          waitlist_enabled: boolean
          waitlist_max: number | null
        }
        Insert: {
          court_id: string
          created_at?: string
          created_by: string
          description?: string | null
          end_time: string
          id?: string
          is_published?: boolean
          max_players: number
          price_label?: string | null
          skill_tag?: string | null
          start_time: string
          title: string
          updated_at?: string
          waitlist_enabled?: boolean
          waitlist_max?: number | null
        }
        Update: {
          court_id?: string
          created_at?: string
          created_by?: string
          description?: string | null
          end_time?: string
          id?: string
          is_published?: boolean
          max_players?: number
          price_label?: string | null
          skill_tag?: string | null
          start_time?: string
          title?: string
          updated_at?: string
          waitlist_enabled?: boolean
          waitlist_max?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "citi_events_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
        ]
      }
      contested_matches: {
        Row: {
          contested_at: string
          contested_by: string
          id: string
          match_id: string
          reason: string | null
          resolved: boolean | null
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          contested_at?: string
          contested_by: string
          id?: string
          match_id: string
          reason?: string | null
          resolved?: boolean | null
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          contested_at?: string
          contested_by?: string
          id?: string
          match_id?: string
          reason?: string | null
          resolved?: boolean | null
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "contested_matches_contested_by_fkey"
            columns: ["contested_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contested_matches_contested_by_fkey"
            columns: ["contested_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contested_matches_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contested_matches_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contested_matches_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      conversation_participants: {
        Row: {
          conversation_id: string
          id: string
          is_muted: boolean
          joined_at: string
          last_read_at: string
          left_at: string | null
          user_id: string
        }
        Insert: {
          conversation_id: string
          id?: string
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string
          left_at?: string | null
          user_id: string
        }
        Update: {
          conversation_id?: string
          id?: string
          is_muted?: boolean
          joined_at?: string
          last_read_at?: string
          left_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "conversation_participants_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      conversations: {
        Row: {
          created_at: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      court_channels: {
        Row: {
          court_id: string
          created_at: string
          id: string
        }
        Insert: {
          court_id: string
          created_at?: string
          id?: string
        }
        Update: {
          court_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "court_channels_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: true
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
        ]
      }
      court_checkins: {
        Row: {
          checked_out_at: string | null
          court_id: string
          created_at: string
          ends_at: string
          id: string
          user_id: string
        }
        Insert: {
          checked_out_at?: string | null
          court_id: string
          created_at?: string
          ends_at: string
          id?: string
          user_id: string
        }
        Update: {
          checked_out_at?: string | null
          court_id?: string
          created_at?: string
          ends_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "court_checkins_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_checkins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_checkins_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      court_post_comments: {
        Row: {
          author_user_id: string
          content: string
          created_at: string
          id: string
          parent_comment_id: string | null
          post_id: string
          updated_at: string
        }
        Insert: {
          author_user_id: string
          content: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          post_id: string
          updated_at?: string
        }
        Update: {
          author_user_id?: string
          content?: string
          created_at?: string
          id?: string
          parent_comment_id?: string | null
          post_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "court_post_comments_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_comments_author_user_id_fkey"
            columns: ["author_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "court_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "court_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      court_post_participants: {
        Row: {
          comment: string | null
          id: string
          joined_at: string
          post_id: string
          user_id: string
        }
        Insert: {
          comment?: string | null
          id?: string
          joined_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          comment?: string | null
          id?: string
          joined_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "court_post_participants_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "court_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_participants_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      court_post_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "court_post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "court_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_post_reactions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      court_posts: {
        Row: {
          content: string
          court_id: string
          created_at: string
          expires_at: string | null
          id: string
          last_activity_at: string | null
          lfg_format: string | null
          lfg_skill_max: number | null
          lfg_skill_min: number | null
          max_players: number | null
          pinned: boolean | null
          session_date: string | null
          session_time: string | null
          status: string
          title: string
          type: string | null
          updated_at: string
          user_id: string
          viewed_participants_count: number | null
        }
        Insert: {
          content: string
          court_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          last_activity_at?: string | null
          lfg_format?: string | null
          lfg_skill_max?: number | null
          lfg_skill_min?: number | null
          max_players?: number | null
          pinned?: boolean | null
          session_date?: string | null
          session_time?: string | null
          status?: string
          title: string
          type?: string | null
          updated_at?: string
          user_id: string
          viewed_participants_count?: number | null
        }
        Update: {
          content?: string
          court_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          last_activity_at?: string | null
          lfg_format?: string | null
          lfg_skill_max?: number | null
          lfg_skill_min?: number | null
          max_players?: number | null
          pinned?: boolean | null
          session_date?: string | null
          session_time?: string | null
          status?: string
          title?: string
          type?: string | null
          updated_at?: string
          user_id?: string
          viewed_participants_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "court_posts_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "court_posts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      courts: {
        Row: {
          citi_admins: string[] | null
          city: string
          created_at: string
          id: string
          location: string
          name: string
          state: string
          updated_at: string
        }
        Insert: {
          citi_admins?: string[] | null
          city: string
          created_at?: string
          id?: string
          location: string
          name: string
          state: string
          updated_at?: string
        }
        Update: {
          citi_admins?: string[] | null
          city?: string
          created_at?: string
          id?: string
          location?: string
          name?: string
          state?: string
          updated_at?: string
        }
        Relationships: []
      }
      device_tokens: {
        Row: {
          created_at: string
          id: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      direct_messages: {
        Row: {
          client_id: string | null
          content: string
          conversation_id: string
          created_at: string
          id: string
          sender_id: string
        }
        Insert: {
          client_id?: string | null
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          sender_id: string
        }
        Update: {
          client_id?: string | null
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "direct_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      event_instruction: {
        Row: {
          coach_id: string | null
          created_at: string | null
          equipment_provided: boolean | null
          event_id: string
          focus_areas: string[] | null
          id: string
          instructor_id: string | null
          instructor_name: string | null
          updated_at: string | null
        }
        Insert: {
          coach_id?: string | null
          created_at?: string | null
          equipment_provided?: boolean | null
          event_id: string
          focus_areas?: string[] | null
          id?: string
          instructor_id?: string | null
          instructor_name?: string | null
          updated_at?: string | null
        }
        Update: {
          coach_id?: string | null
          created_at?: string | null
          equipment_provided?: boolean | null
          event_id?: string
          focus_areas?: string[] | null
          id?: string
          instructor_id?: string | null
          instructor_name?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_instruction_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "venue_coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_instruction_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "venue_coaches_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_instruction_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "unified_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_instruction_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "v_browse_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          auto_expired: boolean | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          event_id: string
          id: string
          notes: string | null
          promoted_at: string | null
          promotion_deadline: string | null
          promotion_notified_at: string | null
          registered_at: string | null
          status: string
          team_id: string | null
          team_role: string | null
          user_id: string
          waitlist_position: number | null
        }
        Insert: {
          auto_expired?: boolean | null
          cancelled_at?: string | null
          checked_in_at?: string | null
          confirmed_at?: string | null
          event_id: string
          id?: string
          notes?: string | null
          promoted_at?: string | null
          promotion_deadline?: string | null
          promotion_notified_at?: string | null
          registered_at?: string | null
          status?: string
          team_id?: string | null
          team_role?: string | null
          user_id: string
          waitlist_position?: number | null
        }
        Update: {
          auto_expired?: boolean | null
          cancelled_at?: string | null
          checked_in_at?: string | null
          confirmed_at?: string | null
          event_id?: string
          id?: string
          notes?: string | null
          promoted_at?: string | null
          promotion_deadline?: string | null
          promotion_notified_at?: string | null
          registered_at?: string | null
          status?: string
          team_id?: string | null
          team_role?: string | null
          user_id?: string
          waitlist_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "unified_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "v_browse_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_reminders_sent: {
        Row: {
          event_id: string
          event_type: string
          id: string
          sent_at: string
          user_id: string
        }
        Insert: {
          event_id: string
          event_type: string
          id?: string
          sent_at?: string
          user_id: string
        }
        Update: {
          event_id?: string
          event_type?: string
          id?: string
          sent_at?: string
          user_id?: string
        }
        Relationships: []
      }
      event_round_robin: {
        Row: {
          completed_at: string | null
          created_at: string | null
          current_round: number | null
          event_id: string
          format: string | null
          games_per_player: number | null
          id: string
          num_courts: number
          num_rounds: number | null
          registration_deadline: string | null
          registration_mode: string | null
          updated_at: string | null
          void_reason: string | null
          voided: boolean | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string | null
          current_round?: number | null
          event_id: string
          format?: string | null
          games_per_player?: number | null
          id?: string
          num_courts?: number
          num_rounds?: number | null
          registration_deadline?: string | null
          registration_mode?: string | null
          updated_at?: string | null
          void_reason?: string | null
          voided?: boolean | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string | null
          current_round?: number | null
          event_id?: string
          format?: string | null
          games_per_player?: number | null
          id?: string
          num_courts?: number
          num_rounds?: number | null
          registration_deadline?: string | null
          registration_mode?: string | null
          updated_at?: string | null
          void_reason?: string | null
          voided?: boolean | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_round_robin_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "unified_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_round_robin_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "v_browse_events"
            referencedColumns: ["id"]
          },
        ]
      }
      event_tournament: {
        Row: {
          created_at: string | null
          divisions_count: number | null
          event_id: string
          id: string
          payment_status: string | null
          public_view_enabled: boolean | null
          registration_close_date: string | null
          registration_enabled: boolean | null
          registration_fee: number | null
          registration_open_date: string | null
          stripe_checkout_session_id: string | null
          updated_at: string | null
        }
        Insert: {
          created_at?: string | null
          divisions_count?: number | null
          event_id: string
          id?: string
          payment_status?: string | null
          public_view_enabled?: boolean | null
          registration_close_date?: string | null
          registration_enabled?: boolean | null
          registration_fee?: number | null
          registration_open_date?: string | null
          stripe_checkout_session_id?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          divisions_count?: number | null
          event_id?: string
          id?: string
          payment_status?: string | null
          public_view_enabled?: boolean | null
          registration_close_date?: string | null
          registration_enabled?: boolean | null
          registration_fee?: number | null
          registration_open_date?: string | null
          stripe_checkout_session_id?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "event_tournament_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "unified_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_tournament_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "v_browse_events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          created_at: string | null
          end_time: string | null
          event_date: string | null
          id: string
          location: string | null
          name: string
          num_courts: number | null
          organizer_id: string
          other_location: string | null
          points_to: number | null
          rating_eligible: boolean | null
          rating_type: string | null
          start_time: string | null
          status: string | null
          updated_at: string | null
          visibility: string | null
          win_by_2: boolean | null
        }
        Insert: {
          created_at?: string | null
          end_time?: string | null
          event_date?: string | null
          id?: string
          location?: string | null
          name: string
          num_courts?: number | null
          organizer_id: string
          other_location?: string | null
          points_to?: number | null
          rating_eligible?: boolean | null
          rating_type?: string | null
          start_time?: string | null
          status?: string | null
          updated_at?: string | null
          visibility?: string | null
          win_by_2?: boolean | null
        }
        Update: {
          created_at?: string | null
          end_time?: string | null
          event_date?: string | null
          id?: string
          location?: string | null
          name?: string
          num_courts?: number | null
          organizer_id?: string
          other_location?: string | null
          points_to?: number | null
          rating_eligible?: boolean | null
          rating_type?: string | null
          start_time?: string | null
          status?: string | null
          updated_at?: string | null
          visibility?: string | null
          win_by_2?: boolean | null
        }
        Relationships: []
      }
      feature_entitlements: {
        Row: {
          created_at: string
          enabled: boolean
          feature_key: string
          id: string
          limit_value: number | null
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          feature_key: string
          id?: string
          limit_value?: number | null
          tier: Database["public"]["Enums"]["subscription_tier"]
        }
        Update: {
          created_at?: string
          enabled?: boolean
          feature_key?: string
          id?: string
          limit_value?: number | null
          tier?: Database["public"]["Enums"]["subscription_tier"]
        }
        Relationships: []
      }
      financial_transactions: {
        Row: {
          amount_cents: number
          created_at: string | null
          created_by: string | null
          currency: string | null
          event_id: string | null
          failure_reason: string | null
          id: string
          metadata: Json | null
          notes: string | null
          registration_id: string | null
          status: string
          stripe_payment_intent_id: string | null
          stripe_payout_id: string | null
          stripe_refund_id: string | null
          stripe_transfer_id: string | null
          transaction_type: string
          updated_at: string | null
          user_id: string | null
          venue_id: string | null
        }
        Insert: {
          amount_cents: number
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          event_id?: string | null
          failure_reason?: string | null
          id?: string
          metadata?: Json | null
          notes?: string | null
          registration_id?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_payout_id?: string | null
          stripe_refund_id?: string | null
          stripe_transfer_id?: string | null
          transaction_type: string
          updated_at?: string | null
          user_id?: string | null
          venue_id?: string | null
        }
        Update: {
          amount_cents?: number
          created_at?: string | null
          created_by?: string | null
          currency?: string | null
          event_id?: string | null
          failure_reason?: string | null
          id?: string
          metadata?: Json | null
          notes?: string | null
          registration_id?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          stripe_payout_id?: string | null
          stripe_refund_id?: string | null
          stripe_transfer_id?: string | null
          transaction_type?: string
          updated_at?: string | null
          user_id?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "financial_transactions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "unified_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_transactions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "v_browse_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_transactions_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      friend_suggestion_dismissals: {
        Row: {
          created_at: string
          dismissed_user_id: string
          id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dismissed_user_id: string
          id?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dismissed_user_id?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      friendships: {
        Row: {
          accepted_at: string | null
          created_at: string
          friend_id: string
          id: string
          status: string
          user_id: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          friend_id: string
          id?: string
          status?: string
          user_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          friend_id?: string
          id?: string
          status?: string
          user_id?: string
        }
        Relationships: []
      }
      group_audit_log: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          group_id: string
          id: string
          metadata: Json | null
          new_role: string | null
          new_status: string | null
          old_role: string | null
          old_status: string | null
          target_user_id: string | null
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          group_id: string
          id?: string
          metadata?: Json | null
          new_role?: string | null
          new_status?: string | null
          old_role?: string | null
          old_status?: string | null
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          group_id?: string
          id?: string
          metadata?: Json | null
          new_role?: string | null
          new_status?: string | null
          old_role?: string | null
          old_status?: string | null
          target_user_id?: string | null
        }
        Relationships: []
      }
      group_event_rsvps: {
        Row: {
          created_at: string | null
          event_id: string
          id: string
          status: string
          updated_at: string | null
          user_id: string
          waitlist_position: number | null
        }
        Insert: {
          created_at?: string | null
          event_id: string
          id?: string
          status?: string
          updated_at?: string | null
          user_id: string
          waitlist_position?: number | null
        }
        Update: {
          created_at?: string | null
          event_id?: string
          id?: string
          status?: string
          updated_at?: string | null
          user_id?: string
          waitlist_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "group_event_rsvps_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "group_events"
            referencedColumns: ["id"]
          },
        ]
      }
      group_events: {
        Row: {
          price_cents: number
          currency: string
          registration_paused: boolean
          registration_closes_at?: string | null
          cancellation_policy?: string | null
          canceled_at?: string | null
          cancellation_reason?: string | null
          capacity: number | null
          court_id: string | null
          created_at: string | null
          created_by: string
          custom_location: string | null
          description: string | null
          end_time: string | null
          event_format: string
          group_id: string
          id: string
          is_recurring: boolean | null
          location_type: string | null
          parent_event_id: string | null
          recurring_rule: string | null
          rotation_style: string | null
          rr_courts: number | null
          rr_games_per_player: number | null
          series_id: string | null
          skill_level_max: number | null
          skill_level_min: number | null
          start_time: string
          title: string
          updated_at: string | null
          venue_court_id: string | null
          venue_id: string | null
          waitlist_enabled: boolean
          waitlist_limit: number | null
        }
        Insert: {
          price_cents?: number
          currency?: string
          registration_paused?: boolean
          registration_closes_at?: string | null
          cancellation_policy?: string | null
          canceled_at?: string | null
          cancellation_reason?: string | null
          capacity?: number | null
          court_id?: string | null
          created_at?: string | null
          created_by: string
          custom_location?: string | null
          description?: string | null
          end_time?: string | null
          event_format?: string
          group_id: string
          id?: string
          is_recurring?: boolean | null
          location_type?: string | null
          parent_event_id?: string | null
          recurring_rule?: string | null
          rotation_style?: string | null
          rr_courts?: number | null
          rr_games_per_player?: number | null
          series_id?: string | null
          skill_level_max?: number | null
          skill_level_min?: number | null
          start_time: string
          title: string
          updated_at?: string | null
          venue_court_id?: string | null
          venue_id?: string | null
          waitlist_enabled?: boolean
          waitlist_limit?: number | null
        }
        Update: {
          price_cents?: number
          currency?: string
          registration_paused?: boolean
          registration_closes_at?: string | null
          cancellation_policy?: string | null
          canceled_at?: string | null
          cancellation_reason?: string | null
          capacity?: number | null
          court_id?: string | null
          created_at?: string | null
          created_by?: string
          custom_location?: string | null
          description?: string | null
          end_time?: string | null
          event_format?: string
          group_id?: string
          id?: string
          is_recurring?: boolean | null
          location_type?: string | null
          parent_event_id?: string | null
          recurring_rule?: string | null
          rotation_style?: string | null
          rr_courts?: number | null
          rr_games_per_player?: number | null
          series_id?: string | null
          skill_level_max?: number | null
          skill_level_min?: number | null
          start_time?: string
          title?: string
          updated_at?: string | null
          venue_court_id?: string | null
          venue_id?: string | null
          waitlist_enabled?: boolean
          waitlist_limit?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "group_events_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_parent_event_id_fkey"
            columns: ["parent_event_id"]
            isOneToOne: false
            referencedRelation: "group_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_venue_court_id_fkey"
            columns: ["venue_court_id"]
            isOneToOne: false
            referencedRelation: "venue_courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      group_files: {
        Row: {
          created_at: string | null
          file_name: string
          file_size: number | null
          file_type: string | null
          file_url: string
          group_id: string
          id: string
          uploader_id: string
        }
        Insert: {
          created_at?: string | null
          file_name: string
          file_size?: number | null
          file_type?: string | null
          file_url: string
          group_id: string
          id?: string
          uploader_id: string
        }
        Update: {
          created_at?: string | null
          file_name?: string
          file_size?: number | null
          file_type?: string | null
          file_url?: string
          group_id?: string
          id?: string
          uploader_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_files_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_invites: {
        Row: {
          created_at: string | null
          created_by: string
          expires_at: string | null
          group_id: string
          id: string
          invite_code: string | null
          uses_remaining: number | null
        }
        Insert: {
          created_at?: string | null
          created_by: string
          expires_at?: string | null
          group_id: string
          id?: string
          invite_code?: string | null
          uses_remaining?: number | null
        }
        Update: {
          created_at?: string | null
          created_by?: string
          expires_at?: string | null
          group_id?: string
          id?: string
          invite_code?: string | null
          uses_remaining?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "group_invites_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          display_order: number | null
          group_id: string
          id: string
          joined_at: string | null
          last_chat_read_at: string | null
          last_read_at: string | null
          role: Database["public"]["Enums"]["group_role"]
          status: string
          user_id: string
        }
        Insert: {
          display_order?: number | null
          group_id: string
          id?: string
          joined_at?: string | null
          last_chat_read_at?: string | null
          last_read_at?: string | null
          role?: Database["public"]["Enums"]["group_role"]
          status?: string
          user_id: string
        }
        Update: {
          display_order?: number | null
          group_id?: string
          id?: string
          joined_at?: string | null
          last_chat_read_at?: string | null
          last_read_at?: string | null
          role?: Database["public"]["Enums"]["group_role"]
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          message_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          emoji: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      group_messages: {
        Row: {
          client_id: string | null
          content: string
          created_at: string | null
          edited_at: string | null
          group_id: string
          id: string
          image_url: string | null
          is_pinned: boolean
          pinned_at: string | null
          pinned_by: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          client_id?: string | null
          content: string
          created_at?: string | null
          edited_at?: string | null
          group_id: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          pinned_at?: string | null
          pinned_by?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          client_id?: string | null
          content?: string
          created_at?: string | null
          edited_at?: string | null
          group_id?: string
          id?: string
          image_url?: string | null
          is_pinned?: boolean
          pinned_at?: string | null
          pinned_by?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_notification_prefs: {
        Row: {
          announcements: boolean
          chat: boolean
          events: boolean
          group_id: string
          muted_all: boolean
          posts: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          announcements?: boolean
          chat?: boolean
          events?: boolean
          group_id: string
          muted_all?: boolean
          posts?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          announcements?: boolean
          chat?: boolean
          events?: boolean
          group_id?: string
          muted_all?: boolean
          posts?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_notification_prefs_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_poll_votes: {
        Row: {
          created_at: string
          id: string
          option_idx: number
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          option_idx: number
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          option_idx?: number
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_poll_votes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "group_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      group_post_comments: {
        Row: {
          content: string
          created_at: string | null
          id: string
          parent_comment_id: string | null
          post_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          content: string
          created_at?: string | null
          id?: string
          parent_comment_id?: string | null
          post_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string | null
          id?: string
          parent_comment_id?: string | null
          post_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "group_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "group_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      group_post_participants: {
        Row: {
          created_at: string | null
          id: string
          post_id: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          post_id: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          post_id?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_post_participants_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "group_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      group_post_reactions: {
        Row: {
          created_at: string | null
          emoji: string
          id: string
          post_id: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          emoji: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          emoji?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "group_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      group_posts: {
        Row: {
          approval_status: string
          content: string | null
          created_at: string | null
          group_id: string
          id: string
          image_url: string | null
          last_activity_at: string | null
          max_players: number | null
          pinned: boolean | null
          poll_options: Json | null
          round_robin_event_id: string | null
          session_date: string | null
          session_time: string | null
          title: string | null
          type: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          approval_status?: string
          content?: string | null
          created_at?: string | null
          group_id: string
          id?: string
          image_url?: string | null
          last_activity_at?: string | null
          max_players?: number | null
          pinned?: boolean | null
          poll_options?: Json | null
          round_robin_event_id?: string | null
          session_date?: string | null
          session_time?: string | null
          title?: string | null
          type?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          approval_status?: string
          content?: string | null
          created_at?: string | null
          group_id?: string
          id?: string
          image_url?: string | null
          last_activity_at?: string | null
          max_players?: number | null
          pinned?: boolean | null
          poll_options?: Json | null
          round_robin_event_id?: string | null
          session_date?: string | null
          session_time?: string | null
          title?: string | null
          type?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_posts_round_robin_event_id_fkey"
            columns: ["round_robin_event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          city: string | null
          state: string | null
          court_id: string | null
          cover_url: string | null
          created_at: string | null
          created_by: string
          description: string | null
          icon_url: string | null
          id: string
          invite_code: string | null
          invite_code_expires_at: string | null
          is_circle: boolean
          is_venue_verified: boolean | null
          join_method: Database["public"]["Enums"]["group_join_method"]
          member_count: number | null
          name: string
          settings: Json | null
          type: Database["public"]["Enums"]["group_type"]
          updated_at: string | null
          venue_id: string | null
          visibility: Database["public"]["Enums"]["group_visibility"]
        }
        Insert: {
          city?: string | null
          state?: string | null
          court_id?: string | null
          cover_url?: string | null
          created_at?: string | null
          created_by: string
          description?: string | null
          icon_url?: string | null
          id?: string
          invite_code?: string | null
          invite_code_expires_at?: string | null
          is_circle?: boolean
          is_venue_verified?: boolean | null
          join_method?: Database["public"]["Enums"]["group_join_method"]
          member_count?: number | null
          name: string
          settings?: Json | null
          type?: Database["public"]["Enums"]["group_type"]
          updated_at?: string | null
          venue_id?: string | null
          visibility?: Database["public"]["Enums"]["group_visibility"]
        }
        Update: {
          city?: string | null
          state?: string | null
          court_id?: string | null
          cover_url?: string | null
          created_at?: string | null
          created_by?: string
          description?: string | null
          icon_url?: string | null
          id?: string
          invite_code?: string | null
          invite_code_expires_at?: string | null
          is_circle?: boolean
          is_venue_verified?: boolean | null
          join_method?: Database["public"]["Enums"]["group_join_method"]
          member_count?: number | null
          name?: string
          settings?: Json | null
          type?: Database["public"]["Enums"]["group_type"]
          updated_at?: string | null
          venue_id?: string | null
          visibility?: Database["public"]["Enums"]["group_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "groups_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "groups_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_claim_invites: {
        Row: {
          email_attempted_at: string | null
          email_queued_at: string | null
          accepted_at: string | null
          accepted_by_user_id: string | null
          created_at: string
          created_by: string
          expires_at: string
          guest_player_id: string
          id: string
          invited_email: string | null
          requires_approval: boolean
          status: string
          token: string
          updated_at: string
        }
        Insert: {
          email_attempted_at?: string | null
          email_queued_at?: string | null
          accepted_at?: string | null
          accepted_by_user_id?: string | null
          created_at?: string
          created_by: string
          expires_at?: string
          guest_player_id: string
          id?: string
          invited_email?: string | null
          requires_approval?: boolean
          status?: string
          token: string
          updated_at?: string
        }
        Update: {
          email_attempted_at?: string | null
          email_queued_at?: string | null
          accepted_at?: string | null
          accepted_by_user_id?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          guest_player_id?: string
          id?: string
          invited_email?: string | null
          requires_approval?: boolean
          status?: string
          token?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_claim_invites_guest_player_id_fkey"
            columns: ["guest_player_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_match_players: {
        Row: {
          created_at: string | null
          display_name: string
          id: string
          match_id: string
          notes: string | null
          team: number
        }
        Insert: {
          created_at?: string | null
          display_name: string
          id?: string
          match_id: string
          notes?: string | null
          team: number
        }
        Update: {
          created_at?: string | null
          display_name?: string
          id?: string
          match_id?: string
          notes?: string | null
          team?: number
        }
        Relationships: [
          {
            foreignKeyName: "guest_match_players_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_player_notes: {
        Row: {
          guest_player_id: string
          note: string
        }
        Insert: {
          guest_player_id: string
          note: string
        }
        Update: {
          guest_player_id?: string
          note?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_player_notes_guest_player_id_fkey"
            columns: ["guest_player_id"]
            isOneToOne: true
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
        ]
      }
      guest_players: {
        Row: {
          archived_at: string | null
          created_at: string
          created_by: string
          display_name: string
          email: string | null
          gender: string | null
          group_id: string | null
          id: string
          linked_at: string | null
          linked_user_id: string | null
          phone: string | null
          skill_estimate: number | null
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          created_by: string
          display_name: string
          email?: string | null
          gender?: string | null
          group_id?: string | null
          id?: string
          linked_at?: string | null
          linked_user_id?: string | null
          phone?: string | null
          skill_estimate?: number | null
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          created_by?: string
          display_name?: string
          email?: string | null
          gender?: string | null
          group_id?: string | null
          id?: string
          linked_at?: string | null
          linked_user_id?: string | null
          phone?: string | null
          skill_estimate?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "guest_players_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_players_linked_user_id_fkey"
            columns: ["linked_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guest_players_linked_user_id_fkey"
            columns: ["linked_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_batch_groups: {
        Row: {
          batch_id: string
          court_number: number | null
          created_at: string
          group_index: number
          id: string
          player_ids: string[]
          wave: number
        }
        Insert: {
          batch_id: string
          court_number?: number | null
          created_at?: string
          group_index: number
          id?: string
          player_ids: string[]
          wave?: number
        }
        Update: {
          batch_id?: string
          court_number?: number | null
          created_at?: string
          group_index?: number
          id?: string
          player_ids?: string[]
          wave?: number
        }
        Relationships: [
          {
            foreignKeyName: "ladder_batch_groups_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ladder_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_batches: {
        Row: {
          batch_number: number
          court_waves: number
          created_at: string
          finalized_at: string | null
          id: string
          idempotency_key: string
          league_id: string
          result_snapshot_id: string | null
          schedule_version: number
          season_id: string
          session_id: string | null
          start_snapshot_id: string
          status: string
          updated_at: string
          week_number: number
        }
        Insert: {
          batch_number: number
          court_waves?: number
          created_at?: string
          finalized_at?: string | null
          id?: string
          idempotency_key: string
          league_id: string
          result_snapshot_id?: string | null
          schedule_version?: number
          season_id: string
          session_id?: string | null
          start_snapshot_id: string
          status?: string
          updated_at?: string
          week_number: number
        }
        Update: {
          batch_number?: number
          court_waves?: number
          created_at?: string
          finalized_at?: string | null
          id?: string
          idempotency_key?: string
          league_id?: string
          result_snapshot_id?: string | null
          schedule_version?: number
          season_id?: string
          session_id?: string | null
          start_snapshot_id?: string
          status?: string
          updated_at?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "ladder_batches_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_batches_result_snapshot_id_fkey"
            columns: ["result_snapshot_id"]
            isOneToOne: false
            referencedRelation: "ladder_snapshots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_batches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_batches_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "league_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_batches_start_snapshot_id_fkey"
            columns: ["start_snapshot_id"]
            isOneToOne: false
            referencedRelation: "ladder_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_movements: {
        Row: {
          batch_id: string
          capped: string | null
          created_at: string
          direction: string
          finish_position: number
          group_id: string
          id: string
          losses: number
          player_id: string
          points_against: number
          points_for: number
          start_position: number
          wins: number
        }
        Insert: {
          batch_id: string
          capped?: string | null
          created_at?: string
          direction: string
          finish_position: number
          group_id: string
          id?: string
          losses?: number
          player_id: string
          points_against?: number
          points_for?: number
          start_position: number
          wins?: number
        }
        Update: {
          batch_id?: string
          capped?: string | null
          created_at?: string
          direction?: string
          finish_position?: number
          group_id?: string
          id?: string
          losses?: number
          player_id?: string
          points_against?: number
          points_for?: number
          start_position?: number
          wins?: number
        }
        Relationships: [
          {
            foreignKeyName: "ladder_movements_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ladder_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_movements_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ladder_batch_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_movements_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_movements_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_settings: {
        Row: {
          auto_advance: boolean
          batches_per_week: number
          court_count: number
          created_at: string
          id: string
          initial_order_source: string
          league_id: string
          movement_rule: string
          scoring_format: string
          season_id: string
          self_report_scoring: boolean
          status: string
          tiebreakers: Json
          total_weeks: number | null
          updated_at: string
        }
        Insert: {
          auto_advance?: boolean
          batches_per_week?: number
          court_count?: number
          created_at?: string
          id?: string
          initial_order_source?: string
          league_id: string
          movement_rule?: string
          scoring_format?: string
          season_id: string
          self_report_scoring?: boolean
          status?: string
          tiebreakers?: Json
          total_weeks?: number | null
          updated_at?: string
        }
        Update: {
          auto_advance?: boolean
          batches_per_week?: number
          court_count?: number
          created_at?: string
          id?: string
          initial_order_source?: string
          league_id?: string
          movement_rule?: string
          scoring_format?: string
          season_id?: string
          self_report_scoring?: boolean
          status?: string
          tiebreakers?: Json
          total_weeks?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "ladder_settings_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_settings_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: true
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_snapshots: {
        Row: {
          batch_number: number
          created_at: string
          finalized_at: string | null
          id: string
          idempotency_key: string
          kind: string
          league_id: string
          player_ids: string[]
          reason: string | null
          schedule_version: number
          season_id: string
          source_snapshot_id: string | null
          week_number: number
        }
        Insert: {
          batch_number: number
          created_at?: string
          finalized_at?: string | null
          id?: string
          idempotency_key: string
          kind?: string
          league_id: string
          player_ids: string[]
          reason?: string | null
          schedule_version?: number
          season_id: string
          source_snapshot_id?: string | null
          week_number: number
        }
        Update: {
          batch_number?: number
          created_at?: string
          finalized_at?: string | null
          id?: string
          idempotency_key?: string
          kind?: string
          league_id?: string
          player_ids?: string[]
          reason?: string | null
          schedule_version?: number
          season_id?: string
          source_snapshot_id?: string | null
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "ladder_snapshots_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_snapshots_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_snapshots_source_snapshot_id_fkey"
            columns: ["source_snapshot_id"]
            isOneToOne: false
            referencedRelation: "ladder_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_sub_requests: {
        Row: {
          assigned_sub_id: string | null
          created_at: string
          id: string
          league_id: string
          note: string | null
          player_id: string
          resolved_at: string | null
          resolved_by: string | null
          season_id: string
          session_id: string
          status: string
          updated_at: string
          week_number: number
        }
        Insert: {
          assigned_sub_id?: string | null
          created_at?: string
          id?: string
          league_id: string
          note?: string | null
          player_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          season_id: string
          session_id: string
          status?: string
          updated_at?: string
          week_number: number
        }
        Update: {
          assigned_sub_id?: string | null
          created_at?: string
          id?: string
          league_id?: string
          note?: string | null
          player_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          season_id?: string
          session_id?: string
          status?: string
          updated_at?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "ladder_sub_requests_assigned_sub_id_fkey"
            columns: ["assigned_sub_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_assigned_sub_id_fkey"
            columns: ["assigned_sub_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_sub_requests_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "league_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_tiebreaks: {
        Row: {
          batch_id: string
          boundaries: string[]
          court_number: number | null
          created_at: string
          group_id: string
          id: string
          league_id: string
          resolved_at: string | null
          resolved_by: string | null
          resolved_order: string[] | null
          season_id: string
          tied_player_ids: string[]
        }
        Insert: {
          batch_id: string
          boundaries?: string[]
          court_number?: number | null
          created_at?: string
          group_id: string
          id?: string
          league_id: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_order?: string[] | null
          season_id: string
          tied_player_ids: string[]
        }
        Update: {
          batch_id?: string
          boundaries?: string[]
          court_number?: number | null
          created_at?: string
          group_id?: string
          id?: string
          league_id?: string
          resolved_at?: string | null
          resolved_by?: string | null
          resolved_order?: string[] | null
          season_id?: string
          tied_player_ids?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "ladder_tiebreaks_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "ladder_batches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_tiebreaks_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "ladder_batch_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_tiebreaks_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_tiebreaks_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_tiebreaks_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_tiebreaks_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      ladder_week_sitouts: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          league_id: string
          note: string | null
          player_id: string
          season_id: string
          week_number: number
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          league_id: string
          note?: string | null
          player_id: string
          season_id: string
          week_number: number
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          league_id?: string
          note?: string | null
          player_id?: string
          season_id?: string
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "ladder_week_sitouts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_week_sitouts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_week_sitouts_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_week_sitouts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_week_sitouts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ladder_week_sitouts_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      league_audit_log: {
        Row: {
          action: string
          actor_user_id: string
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          league_id: string | null
          new_value: Json | null
          old_value: Json | null
          season_id: string | null
        }
        Insert: {
          action: string
          actor_user_id: string
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          league_id?: string | null
          new_value?: Json | null
          old_value?: Json | null
          season_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          league_id?: string | null
          new_value?: Json | null
          old_value?: Json | null
          season_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "league_audit_log_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_audit_log_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_audit_log_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_audit_log_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      league_match_substitutions: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          in_player_id: string
          league_id: string
          match_id: string
          note: string | null
          out_player_id: string
          season_id: string
          slot: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          in_player_id: string
          league_id: string
          match_id: string
          note?: string | null
          out_player_id: string
          season_id: string
          slot: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          in_player_id?: string
          league_id?: string
          match_id?: string
          note?: string | null
          out_player_id?: string
          season_id?: string
          slot?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_match_substitutions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_in_player_id_fkey"
            columns: ["in_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_in_player_id_fkey"
            columns: ["in_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "league_matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_out_player_id_fkey"
            columns: ["out_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_out_player_id_fkey"
            columns: ["out_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_match_substitutions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      league_matches: {
        Row: {
          court_number: number | null
          created_at: string
          dispute_reason: string | null
          division_id: string | null
          forfeit_winner_team_id: string | null
          id: string
          ladder_batch_group_id: string | null
          ladder_game_number: number | null
          league_id: string
          linked_match_id: string | null
          player_a_id: string | null
          player_b_id: string | null
          player_c_id: string | null
          player_d_id: string | null
          rating_status: string
          scheduled_time: string | null
          score_submitted_at: string | null
          score_submitted_by: string | null
          season_id: string
          session_id: string | null
          status: string
          team_a_id: string | null
          team_a_score: number | null
          team_b_id: string | null
          team_b_score: number | null
          updated_at: string
          verified_by: string[]
        }
        Insert: {
          court_number?: number | null
          created_at?: string
          dispute_reason?: string | null
          division_id?: string | null
          forfeit_winner_team_id?: string | null
          id?: string
          ladder_batch_group_id?: string | null
          ladder_game_number?: number | null
          league_id: string
          linked_match_id?: string | null
          player_a_id?: string | null
          player_b_id?: string | null
          player_c_id?: string | null
          player_d_id?: string | null
          rating_status?: string
          scheduled_time?: string | null
          score_submitted_at?: string | null
          score_submitted_by?: string | null
          season_id: string
          session_id?: string | null
          status?: string
          team_a_id?: string | null
          team_a_score?: number | null
          team_b_id?: string | null
          team_b_score?: number | null
          updated_at?: string
          verified_by?: string[]
        }
        Update: {
          court_number?: number | null
          created_at?: string
          dispute_reason?: string | null
          division_id?: string | null
          forfeit_winner_team_id?: string | null
          id?: string
          ladder_batch_group_id?: string | null
          ladder_game_number?: number | null
          league_id?: string
          linked_match_id?: string | null
          player_a_id?: string | null
          player_b_id?: string | null
          player_c_id?: string | null
          player_d_id?: string | null
          rating_status?: string
          scheduled_time?: string | null
          score_submitted_at?: string | null
          score_submitted_by?: string | null
          season_id?: string
          session_id?: string | null
          status?: string
          team_a_id?: string | null
          team_a_score?: number | null
          team_b_id?: string | null
          team_b_score?: number | null
          updated_at?: string
          verified_by?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "league_matches_forfeit_winner_team_id_fkey"
            columns: ["forfeit_winner_team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_ladder_batch_group_id_fkey"
            columns: ["ladder_batch_group_id"]
            isOneToOne: false
            referencedRelation: "ladder_batch_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_linked_match_id_fkey"
            columns: ["linked_match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_a_id_fkey"
            columns: ["player_a_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_a_id_fkey"
            columns: ["player_a_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_b_id_fkey"
            columns: ["player_b_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_b_id_fkey"
            columns: ["player_b_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_c_id_fkey"
            columns: ["player_c_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_c_id_fkey"
            columns: ["player_c_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_d_id_fkey"
            columns: ["player_d_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_player_d_id_fkey"
            columns: ["player_d_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_score_submitted_by_fkey"
            columns: ["score_submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_score_submitted_by_fkey"
            columns: ["score_submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "league_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_team_a_id_fkey"
            columns: ["team_a_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_matches_team_b_id_fkey"
            columns: ["team_b_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      league_members: {
        Row: {
          created_at: string
          division_id: string | null
          id: string
          joined_at: string
          league_id: string
          role: string
          season_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          division_id?: string | null
          id?: string
          joined_at?: string
          league_id: string
          role?: string
          season_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          division_id?: string | null
          id?: string
          joined_at?: string
          league_id?: string
          role?: string
          season_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_members_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_members_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      league_seasons: {
        Row: {
          created_at: string
          end_date: string | null
          id: string
          league_id: string
          name: string
          registration_deadline: string | null
          start_date: string | null
          status: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          end_date?: string | null
          id?: string
          league_id: string
          name: string
          registration_deadline?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          end_date?: string | null
          id?: string
          league_id?: string
          name?: string
          registration_deadline?: string | null
          start_date?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_seasons_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      league_sessions: {
        Row: {
          capacity: number | null
          court_count: number | null
          created_at: string
          division_id: string | null
          end_time: string | null
          id: string
          league_id: string
          location: string | null
          name: string
          scheduled_date: string | null
          season_id: string
          start_time: string | null
          status: string
          updated_at: string
          week_number: number | null
        }
        Insert: {
          capacity?: number | null
          court_count?: number | null
          created_at?: string
          division_id?: string | null
          end_time?: string | null
          id?: string
          league_id: string
          location?: string | null
          name: string
          scheduled_date?: string | null
          season_id: string
          start_time?: string | null
          status?: string
          updated_at?: string
          week_number?: number | null
        }
        Update: {
          capacity?: number | null
          court_count?: number | null
          created_at?: string
          division_id?: string | null
          end_time?: string | null
          id?: string
          league_id?: string
          location?: string | null
          name?: string
          scheduled_date?: string | null
          season_id?: string
          start_time?: string | null
          status?: string
          updated_at?: string
          week_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "league_sessions_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_sessions_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      league_skill_eligibility: {
        Row: {
          accept_self_assessment: boolean
          accepted_sources: string[]
          allow_organizer_approval: boolean
          allow_playing_down: boolean
          allow_playing_up: boolean
          created_at: string
          enabled: boolean
          league_id: string
          max_level: number | null
          min_confidence: number
          min_level: number | null
          provisional_policy: string
          updated_at: string
        }
        Insert: {
          accept_self_assessment?: boolean
          accepted_sources?: string[]
          allow_organizer_approval?: boolean
          allow_playing_down?: boolean
          allow_playing_up?: boolean
          created_at?: string
          enabled?: boolean
          league_id: string
          max_level?: number | null
          min_confidence?: number
          min_level?: number | null
          provisional_policy?: string
          updated_at?: string
        }
        Update: {
          accept_self_assessment?: boolean
          accepted_sources?: string[]
          allow_organizer_approval?: boolean
          allow_playing_down?: boolean
          allow_playing_up?: boolean
          created_at?: string
          enabled?: boolean
          league_id?: string
          max_level?: number | null
          min_confidence?: number
          min_level?: number | null
          provisional_policy?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_skill_eligibility_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: true
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
        ]
      }
      league_slot_purchases: {
        Row: {
          amount_cents: number | null
          created_at: string
          currency: string | null
          fulfilled_at: string | null
          id: string
          slots_granted: number
          status: string
          stripe_customer_id: string | null
          stripe_session_id: string
          user_id: string
        }
        Insert: {
          amount_cents?: number | null
          created_at?: string
          currency?: string | null
          fulfilled_at?: string | null
          id?: string
          slots_granted?: number
          status?: string
          stripe_customer_id?: string | null
          stripe_session_id: string
          user_id: string
        }
        Update: {
          amount_cents?: number | null
          created_at?: string
          currency?: string | null
          fulfilled_at?: string | null
          id?: string
          slots_granted?: number
          status?: string
          stripe_customer_id?: string | null
          stripe_session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_slot_purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_slot_purchases_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      league_substitutes: {
        Row: {
          created_at: string
          division_id: string | null
          id: string
          league_id: string
          notes: string | null
          season_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          division_id?: string | null
          id?: string
          league_id: string
          notes?: string | null
          season_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          division_id?: string | null
          id?: string
          league_id?: string
          notes?: string | null
          season_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_substitutes_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_substitutes_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_substitutes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_substitutes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      league_team_members: {
        Row: {
          created_at: string
          id: string
          role: string
          status: string
          team_id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: string
          status?: string
          team_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: string
          status?: string
          team_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_team_members_team_id_fkey"
            columns: ["team_id"]
            isOneToOne: false
            referencedRelation: "league_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_team_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      league_teams: {
        Row: {
          captain_user_id: string | null
          created_at: string
          division_id: string | null
          id: string
          league_id: string
          name: string
          season_id: string
          status: string
          updated_at: string
        }
        Insert: {
          captain_user_id?: string | null
          created_at?: string
          division_id?: string | null
          id?: string
          league_id: string
          name: string
          season_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          captain_user_id?: string | null
          created_at?: string
          division_id?: string | null
          id?: string
          league_id?: string
          name?: string
          season_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "league_teams_captain_user_id_fkey"
            columns: ["captain_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_teams_captain_user_id_fkey"
            columns: ["captain_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_teams_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "league_teams_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "league_seasons"
            referencedColumns: ["id"]
          },
        ]
      }
      leagues: {
        Row: {
          branding: Json
          community_id: string | null
          created_at: string
          created_by: string
          description: string | null
          guests_allowed: boolean
          id: string
          invite_code: string | null
          league_type: string
          location: string | null
          name: string
          rating_eligible: boolean
          skill_max: number | null
          skill_min: number | null
          status: string
          updated_at: string
          visibility: string
        }
        Insert: {
          branding?: Json
          community_id?: string | null
          created_at?: string
          created_by: string
          description?: string | null
          guests_allowed?: boolean
          id?: string
          invite_code?: string | null
          league_type?: string
          location?: string | null
          name: string
          rating_eligible?: boolean
          skill_max?: number | null
          skill_min?: number | null
          status?: string
          updated_at?: string
          visibility?: string
        }
        Update: {
          branding?: Json
          community_id?: string | null
          created_at?: string
          created_by?: string
          description?: string | null
          guests_allowed?: boolean
          id?: string
          invite_code?: string | null
          league_type?: string
          location?: string | null
          name?: string
          rating_eligible?: boolean
          skill_max?: number | null
          skill_min?: number | null
          status?: string
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "leagues_community_id_fkey"
            columns: ["community_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leagues_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_posts: {
        Row: {
          capacity: number
          court_id: string
          created_at: string
          created_by: string
          ends_at: string
          format: string
          id: string
          intensity: string
          notes: string | null
          starts_at: string
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          capacity?: number
          court_id: string
          created_at?: string
          created_by: string
          ends_at: string
          format?: string
          id?: string
          intensity?: string
          notes?: string | null
          starts_at: string
          status?: string
          title?: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          court_id?: string
          created_at?: string
          created_by?: string
          ends_at?: string
          format?: string
          id?: string
          intensity?: string
          notes?: string | null
          starts_at?: string
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "lfg_posts_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lfg_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lfg_posts_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      lfg_rsvps: {
        Row: {
          created_at: string
          id: string
          lfg_id: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          lfg_id: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          lfg_id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lfg_rsvps_lfg_id_fkey"
            columns: ["lfg_id"]
            isOneToOne: false
            referencedRelation: "lfg_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lfg_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lfg_rsvps_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      match_approvals: {
        Row: {
          approved: boolean | null
          approved_at: string | null
          created_at: string
          id: string
          match_id: string
          player_id: string
        }
        Insert: {
          approved?: boolean | null
          approved_at?: string | null
          created_at?: string
          id?: string
          match_id: string
          player_id: string
        }
        Update: {
          approved?: boolean | null
          approved_at?: string | null
          created_at?: string
          id?: string
          match_id?: string
          player_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "match_approvals_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_approvals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_approvals_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      match_edits: {
        Row: {
          changes: Json
          created_at: string | null
          edited_at: string
          editor_id: string
          id: string
          match_id: string
          reason: string | null
        }
        Insert: {
          changes: Json
          created_at?: string | null
          edited_at?: string
          editor_id: string
          id?: string
          match_id: string
          reason?: string | null
        }
        Update: {
          changes?: Json
          created_at?: string | null
          edited_at?: string
          editor_id?: string
          id?: string
          match_id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_edits_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
        ]
      }
      match_issues: {
        Row: {
          created_at: string
          details: string | null
          id: string
          issue_type: string
          match_id: string
          reported_by: string
          resolved: boolean | null
          resolved_at: string | null
          resolved_by: string | null
        }
        Insert: {
          created_at?: string
          details?: string | null
          id?: string
          issue_type: string
          match_id: string
          reported_by: string
          resolved?: boolean | null
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Update: {
          created_at?: string
          details?: string | null
          id?: string
          issue_type?: string
          match_id?: string
          reported_by?: string
          resolved?: boolean | null
          resolved_at?: string | null
          resolved_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "match_issues_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_issues_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_issues_reported_by_fkey"
            columns: ["reported_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_issues_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_issues_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      match_participants: {
        Row: {
          created_at: string | null
          guest_player_id: string | null
          id: string
          match_id: string
          player_id: string | null
          rating_after: number | null
          rating_before: number | null
          rating_change: number | null
          team: number
        }
        Insert: {
          created_at?: string | null
          guest_player_id?: string | null
          id?: string
          match_id: string
          player_id?: string | null
          rating_after?: number | null
          rating_before?: number | null
          rating_change?: number | null
          team: number
        }
        Update: {
          created_at?: string | null
          guest_player_id?: string | null
          id?: string
          match_id?: string
          player_id?: string | null
          rating_after?: number | null
          rating_before?: number | null
          rating_change?: number | null
          team?: number
        }
        Relationships: [
          {
            foreignKeyName: "match_participants_guest_player_id_fkey"
            columns: ["guest_player_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_participants_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      match_tickets: {
        Row: {
          completed_at: string | null
          court_number: number
          created_at: string | null
          id: string
          match_id: string | null
          session_id: string
          started_at: string | null
          status: string
          team1_player1_id: string
          team1_player2_id: string
          team1_score: number | null
          team2_player1_id: string
          team2_player2_id: string
          team2_score: number | null
        }
        Insert: {
          completed_at?: string | null
          court_number: number
          created_at?: string | null
          id?: string
          match_id?: string | null
          session_id: string
          started_at?: string | null
          status?: string
          team1_player1_id: string
          team1_player2_id: string
          team1_score?: number | null
          team2_player1_id: string
          team2_player2_id: string
          team2_score?: number | null
        }
        Update: {
          completed_at?: string | null
          court_number?: number
          created_at?: string | null
          id?: string
          match_id?: string | null
          session_id?: string
          started_at?: string | null
          status?: string
          team1_player1_id?: string
          team1_player2_id?: string
          team1_score?: number | null
          team2_player1_id?: string
          team2_player2_id?: string
          team2_score?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "match_tickets_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team1_player1_id_fkey"
            columns: ["team1_player1_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team1_player1_id_fkey"
            columns: ["team1_player1_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team1_player2_id_fkey"
            columns: ["team1_player2_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team1_player2_id_fkey"
            columns: ["team1_player2_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team2_player1_id_fkey"
            columns: ["team2_player1_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team2_player1_id_fkey"
            columns: ["team2_player1_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team2_player2_id_fkey"
            columns: ["team2_player2_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "match_tickets_team2_player2_id_fkey"
            columns: ["team2_player2_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      matches: {
        Row: {
          count_for_rating: boolean | null
          court_id: string | null
          court_no: number | null
          created_at: string | null
          created_by: string
          event_court_number: number | null
          event_id: string | null
          id: string
          match_date: string
          match_format: string | null
          match_type: string | null
          other_location: string | null
          rating_eligible: boolean | null
          round_no: number | null
          round_number: string | null
          source: string | null
          status: string | null
          team1_score: number
          team2_score: number
          updated_at: string | null
          verification_status: string | null
          verified_by: string[] | null
          void_reason: string | null
          voided: boolean | null
          voided_at: string | null
          voided_by: string | null
          week_start: string | null
        }
        Insert: {
          count_for_rating?: boolean | null
          court_id?: string | null
          court_no?: number | null
          created_at?: string | null
          created_by: string
          event_court_number?: number | null
          event_id?: string | null
          id?: string
          match_date: string
          match_format?: string | null
          match_type?: string | null
          other_location?: string | null
          rating_eligible?: boolean | null
          round_no?: number | null
          round_number?: string | null
          source?: string | null
          status?: string | null
          team1_score: number
          team2_score: number
          updated_at?: string | null
          verification_status?: string | null
          verified_by?: string[] | null
          void_reason?: string | null
          voided?: boolean | null
          voided_at?: string | null
          voided_by?: string | null
          week_start?: string | null
        }
        Update: {
          count_for_rating?: boolean | null
          court_id?: string | null
          court_no?: number | null
          created_at?: string | null
          created_by?: string
          event_court_number?: number | null
          event_id?: string | null
          id?: string
          match_date?: string
          match_format?: string | null
          match_type?: string | null
          other_location?: string | null
          rating_eligible?: boolean | null
          round_no?: number | null
          round_number?: string | null
          source?: string | null
          status?: string | null
          team1_score?: number
          team2_score?: number
          updated_at?: string | null
          verification_status?: string | null
          verified_by?: string[] | null
          void_reason?: string | null
          voided?: boolean | null
          voided_at?: string | null
          voided_by?: string | null
          week_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "matches_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "matches_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      message_reports: {
        Row: {
          conversation_id: string | null
          created_at: string
          details: string | null
          id: string
          message_id: string | null
          reason: string
          reported_user_id: string
          reporter_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
        }
        Insert: {
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason: string
          reported_user_id: string
          reporter_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Update: {
          conversation_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          message_id?: string | null
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reports_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_reports_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "direct_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      mfa_verification_codes: {
        Row: {
          code: string
          created_at: string
          expires_at: string
          id: string
          method: string
          used: boolean
          user_id: string
        }
        Insert: {
          code: string
          created_at?: string
          expires_at: string
          id?: string
          method: string
          used?: boolean
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          expires_at?: string
          id?: string
          method?: string
          used?: boolean
          user_id?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          category: string
          created_at: string
          email_enabled: boolean
          id: string
          in_app_enabled: boolean
          push_enabled: boolean
          quiet_hours_end: string | null
          quiet_hours_start: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          category: string
          created_at?: string
          email_enabled?: boolean
          id?: string
          in_app_enabled?: boolean
          push_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          email_enabled?: boolean
          id?: string
          in_app_enabled?: boolean
          push_enabled?: boolean
          quiet_hours_end?: string | null
          quiet_hours_start?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      player_badges: {
        Row: {
          badge_id: string
          earned_at: string | null
          id: string
          player_id: string
          progress: Json | null
        }
        Insert: {
          badge_id: string
          earned_at?: string | null
          id?: string
          player_id: string
          progress?: Json | null
        }
        Update: {
          badge_id?: string
          earned_at?: string | null
          id?: string
          player_id?: string
          progress?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "player_badges_badge_id_fkey"
            columns: ["badge_id"]
            isOneToOne: false
            referencedRelation: "badges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_badges_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_badges_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      player_favorite_venues: {
        Row: {
          created_at: string
          id: string
          user_id: string
          venue_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          user_id: string
          venue_id: string
        }
        Update: {
          created_at?: string
          id?: string
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_favorite_venues_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      player_skill_profiles: {
        Row: {
          handedness: string | null
          last_reviewed_at: string | null
          observed_at: string | null
          observed_level: number | null
          performance_level_reference: number | null
          player_id: string
          preferred_display_source: string
          preferred_side: string | null
          provisional_status: boolean
          self_assessed_at: string | null
          self_assessed_band: string | null
          self_assessed_level: number | null
          self_assessment_confidence: number | null
          updated_at: string
          visibility: string
        }
        Insert: {
          handedness?: string | null
          last_reviewed_at?: string | null
          observed_at?: string | null
          observed_level?: number | null
          performance_level_reference?: number | null
          player_id: string
          preferred_display_source?: string
          preferred_side?: string | null
          provisional_status?: boolean
          self_assessed_at?: string | null
          self_assessed_band?: string | null
          self_assessed_level?: number | null
          self_assessment_confidence?: number | null
          updated_at?: string
          visibility?: string
        }
        Update: {
          handedness?: string | null
          last_reviewed_at?: string | null
          observed_at?: string | null
          observed_level?: number | null
          performance_level_reference?: number | null
          player_id?: string
          preferred_display_source?: string
          preferred_side?: string | null
          provisional_status?: boolean
          self_assessed_at?: string | null
          self_assessed_band?: string | null
          self_assessed_level?: number | null
          self_assessment_confidence?: number | null
          updated_at?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "player_skill_profiles_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_skill_profiles_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: true
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      player_skill_scores: {
        Row: {
          attempt_id: string
          confidence_score: number | null
          created_at: string
          display_score: number | null
          evidence_count: number | null
          id: string
          player_id: string
          raw_score: number | null
          score_key: string
          score_type: string
          scoring_details: Json | null
        }
        Insert: {
          attempt_id: string
          confidence_score?: number | null
          created_at?: string
          display_score?: number | null
          evidence_count?: number | null
          id?: string
          player_id: string
          raw_score?: number | null
          score_key: string
          score_type: string
          scoring_details?: Json | null
        }
        Update: {
          attempt_id?: string
          confidence_score?: number | null
          created_at?: string
          display_score?: number | null
          evidence_count?: number | null
          id?: string
          player_id?: string
          raw_score?: number | null
          score_key?: string
          score_type?: string
          scoring_details?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "player_skill_scores_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "skill_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_skill_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "player_skill_scores_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          accessibility_needs: string | null
          additional_league_slots: number
          avatar_url: string | null
          avg_opponent_rating: number | null
          biometric_enabled: boolean | null
          created_at: string | null
          current_rating: number | null
          date_of_birth: string | null
          discoverable_by_location: boolean
          display_name: string | null
          dupr_rating: number | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          first_name: string | null
          full_name: string
          gender: string | null
          handedness: string | null
          handle: string
          id: string
          initial_self_rating: number | null
          is_test_account: boolean | null
          last_name: string | null
          last_rating_update: string | null
          location_lat: number | null
          location_lng: number | null
          location_name: string | null
          location_place_id: string | null
          location_public: boolean | null
          location_updated_at: string | null
          losses: number | null
          mfa_method: string | null
          name_locked: boolean
          notify_badges_email: boolean | null
          notify_badges_push: boolean | null
          notify_badges_sms: boolean | null
          notify_score_email: boolean | null
          notify_score_push: boolean | null
          notify_score_sms: boolean | null
          notify_weekly_digest: boolean | null
          paddle_brand: string | null
          paddle_model: string | null
          partner_preferences: string | null
          phone_number: string | null
          phonetic_name: string | null
          placed_rating: number | null
          placement_completed_at: string | null
          placement_model_version: number | null
          play_side: string | null
          player_state: Database["public"]["Enums"]["player_state"] | null
          pronouns: string | null
          shirt_size: string | null
          skill_level_self: string | null
          state: string | null
          total_matches: number | null
          total_points_against: number | null
          total_points_for: number | null
          town: string | null
          tutorial_completed: boolean
          updated_at: string | null
          week_start_date: string | null
          week_start_rating: number | null
          wins: number | null
        }
        Insert: {
          accessibility_needs?: string | null
          additional_league_slots?: number
          avatar_url?: string | null
          avg_opponent_rating?: number | null
          biometric_enabled?: boolean | null
          created_at?: string | null
          current_rating?: number | null
          date_of_birth?: string | null
          discoverable_by_location?: boolean
          display_name?: string | null
          dupr_rating?: number | null
          email: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string | null
          full_name: string
          gender?: string | null
          handedness?: string | null
          handle: string
          id: string
          initial_self_rating?: number | null
          is_test_account?: boolean | null
          last_name?: string | null
          last_rating_update?: string | null
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          location_place_id?: string | null
          location_public?: boolean | null
          location_updated_at?: string | null
          losses?: number | null
          mfa_method?: string | null
          name_locked?: boolean
          notify_badges_email?: boolean | null
          notify_badges_push?: boolean | null
          notify_badges_sms?: boolean | null
          notify_score_email?: boolean | null
          notify_score_push?: boolean | null
          notify_score_sms?: boolean | null
          notify_weekly_digest?: boolean | null
          paddle_brand?: string | null
          paddle_model?: string | null
          partner_preferences?: string | null
          phone_number?: string | null
          phonetic_name?: string | null
          placed_rating?: number | null
          placement_completed_at?: string | null
          placement_model_version?: number | null
          play_side?: string | null
          player_state?: Database["public"]["Enums"]["player_state"] | null
          pronouns?: string | null
          shirt_size?: string | null
          skill_level_self?: string | null
          state?: string | null
          total_matches?: number | null
          total_points_against?: number | null
          total_points_for?: number | null
          town?: string | null
          tutorial_completed?: boolean
          updated_at?: string | null
          week_start_date?: string | null
          week_start_rating?: number | null
          wins?: number | null
        }
        Update: {
          accessibility_needs?: string | null
          additional_league_slots?: number
          avatar_url?: string | null
          avg_opponent_rating?: number | null
          biometric_enabled?: boolean | null
          created_at?: string | null
          current_rating?: number | null
          date_of_birth?: string | null
          discoverable_by_location?: boolean
          display_name?: string | null
          dupr_rating?: number | null
          email?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string | null
          full_name?: string
          gender?: string | null
          handedness?: string | null
          handle?: string
          id?: string
          initial_self_rating?: number | null
          is_test_account?: boolean | null
          last_name?: string | null
          last_rating_update?: string | null
          location_lat?: number | null
          location_lng?: number | null
          location_name?: string | null
          location_place_id?: string | null
          location_public?: boolean | null
          location_updated_at?: string | null
          losses?: number | null
          mfa_method?: string | null
          name_locked?: boolean
          notify_badges_email?: boolean | null
          notify_badges_push?: boolean | null
          notify_badges_sms?: boolean | null
          notify_score_email?: boolean | null
          notify_score_push?: boolean | null
          notify_score_sms?: boolean | null
          notify_weekly_digest?: boolean | null
          paddle_brand?: string | null
          paddle_model?: string | null
          partner_preferences?: string | null
          phone_number?: string | null
          phonetic_name?: string | null
          placed_rating?: number | null
          placement_completed_at?: string | null
          placement_model_version?: number | null
          play_side?: string | null
          player_state?: Database["public"]["Enums"]["player_state"] | null
          pronouns?: string | null
          shirt_size?: string | null
          skill_level_self?: string | null
          state?: string | null
          total_matches?: number | null
          total_points_against?: number | null
          total_points_for?: number | null
          town?: string | null
          tutorial_completed?: boolean
          updated_at?: string | null
          week_start_date?: string | null
          week_start_rating?: number | null
          wins?: number | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      queue_entries: {
        Row: {
          box_number: number | null
          games_played: number | null
          id: string
          joined_at: string | null
          player_id: string
          priority: number | null
          session_id: string
          status: string
        }
        Insert: {
          box_number?: number | null
          games_played?: number | null
          id?: string
          joined_at?: string | null
          player_id: string
          priority?: number | null
          session_id: string
          status?: string
        }
        Update: {
          box_number?: number | null
          games_played?: number | null
          id?: string
          joined_at?: string | null
          player_id?: string
          priority?: number | null
          session_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "queue_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_entries_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "queue_entries_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      rating_parameters: {
        Row: {
          clamp_max: number
          clamp_min: number
          created_at: string
          id: string
          inactivity_days: number
          k_format_doubles: number
          k_format_singles: number
          k_ladder: number
          k_league: number
          k_playoffs: number
          mean_rating: number
          mov_cap: number
          placement_enabled: boolean
          placement_matches: number
          placement_model_version: number
          placement_prior_weight: number
          placement_team_result_constant: number
          placing_opponent_elo_multiplier: number
          points_per_game: number
          provisional_bonus: number
          provisional_matches: number
          regress_coeff: number
          reliability_established: number
          reliability_placing: number
          reliability_provisional: number
          tau: number
          updated_at: string
        }
        Insert: {
          clamp_max?: number
          clamp_min?: number
          created_at?: string
          id?: string
          inactivity_days?: number
          k_format_doubles?: number
          k_format_singles?: number
          k_ladder?: number
          k_league?: number
          k_playoffs?: number
          mean_rating?: number
          mov_cap?: number
          placement_enabled?: boolean
          placement_matches?: number
          placement_model_version?: number
          placement_prior_weight?: number
          placement_team_result_constant?: number
          placing_opponent_elo_multiplier?: number
          points_per_game?: number
          provisional_bonus?: number
          provisional_matches?: number
          regress_coeff?: number
          reliability_established?: number
          reliability_placing?: number
          reliability_provisional?: number
          tau?: number
          updated_at?: string
        }
        Update: {
          clamp_max?: number
          clamp_min?: number
          created_at?: string
          id?: string
          inactivity_days?: number
          k_format_doubles?: number
          k_format_singles?: number
          k_ladder?: number
          k_league?: number
          k_playoffs?: number
          mean_rating?: number
          mov_cap?: number
          placement_enabled?: boolean
          placement_matches?: number
          placement_model_version?: number
          placement_prior_weight?: number
          placement_team_result_constant?: number
          placing_opponent_elo_multiplier?: number
          points_per_game?: number
          provisional_bonus?: number
          provisional_matches?: number
          regress_coeff?: number
          reliability_established?: number
          reliability_placing?: number
          reliability_provisional?: number
          tau?: number
          updated_at?: string
        }
        Relationships: []
      }
      round_robin_audit: {
        Row: {
          change_type: string
          changes: Json
          created_at: string
          edited_at: string
          editor_id: string
          event_id: string
          id: string
          reason: string | null
        }
        Insert: {
          change_type: string
          changes: Json
          created_at?: string
          edited_at?: string
          editor_id: string
          event_id: string
          id?: string
          reason?: string | null
        }
        Update: {
          change_type?: string
          changes?: Json
          created_at?: string
          edited_at?: string
          editor_id?: string
          event_id?: string
          id?: string
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_audit_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_audit_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_audit_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
        ]
      }
      round_robin_events: {
        Row: {
          equal_games: boolean
          allow_guests: boolean
          completed_at: string | null
          created_at: string
          current_round: number | null
          date: string
          format: string
          games_per_player: number | null
          group_id: string | null
          group_visibility: string
          id: string
          invite_code: string | null
          is_published: boolean | null
          location: string | null
          max_players: number | null
          name: string
          notes: string | null
          num_courts: number
          num_rounds: number
          organizer_id: string
          rating_eligible: boolean
          rating_exclusion_reason: string | null
          rating_type: Database["public"]["Enums"]["rating_type"]
          registration_deadline: string | null
          registration_mode: string | null
          schedule_version: number
          start_time: string | null
          status: Database["public"]["Enums"]["round_robin_status"]
          updated_at: string
          venue_id: string | null
          void_reason: string | null
          voided: boolean | null
          voided_at: string | null
          voided_by: string | null
        }
        Insert: {
          equal_games?: boolean
          allow_guests?: boolean
          completed_at?: string | null
          created_at?: string
          current_round?: number | null
          date?: string
          format?: string
          games_per_player?: number | null
          group_id?: string | null
          group_visibility?: string
          id?: string
          invite_code?: string | null
          is_published?: boolean | null
          location?: string | null
          max_players?: number | null
          name: string
          notes?: string | null
          num_courts: number
          num_rounds: number
          organizer_id: string
          rating_eligible?: boolean
          rating_exclusion_reason?: string | null
          rating_type?: Database["public"]["Enums"]["rating_type"]
          registration_deadline?: string | null
          registration_mode?: string | null
          schedule_version?: number
          start_time?: string | null
          status?: Database["public"]["Enums"]["round_robin_status"]
          updated_at?: string
          venue_id?: string | null
          void_reason?: string | null
          voided?: boolean | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Update: {
          equal_games?: boolean
          allow_guests?: boolean
          completed_at?: string | null
          created_at?: string
          current_round?: number | null
          date?: string
          format?: string
          games_per_player?: number | null
          group_id?: string | null
          group_visibility?: string
          id?: string
          invite_code?: string | null
          is_published?: boolean | null
          location?: string | null
          max_players?: number | null
          name?: string
          notes?: string | null
          num_courts?: number
          num_rounds?: number
          organizer_id?: string
          rating_eligible?: boolean
          rating_exclusion_reason?: string | null
          rating_type?: Database["public"]["Enums"]["rating_type"]
          registration_deadline?: string | null
          registration_mode?: string | null
          schedule_version?: number
          start_time?: string | null
          status?: Database["public"]["Enums"]["round_robin_status"]
          updated_at?: string
          venue_id?: string | null
          void_reason?: string | null
          voided?: boolean | null
          voided_at?: string | null
          voided_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_events_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      round_robin_players: {
        Row: {
          active: boolean
          bye_count: number
          effective_round: number | null
          event_id: string
          guest_name: string | null
          guest_player_id: string | null
          id: string
          joined_at: string
          player_id: string | null
          registration_status: string | null
          replaced_participant_id: string | null
          replacement_participant_id: string | null
          schedule_first_eligible_round: number | null
          schedule_game_credit: number
          status: Database["public"]["Enums"]["rr_participant_status"]
          updated_at: string
          updated_by: string | null
          withdrawal_reason: string | null
          withdrawn_at: string | null
        }
        Insert: {
          active?: boolean
          bye_count?: number
          effective_round?: number | null
          event_id: string
          guest_name?: string | null
          guest_player_id?: string | null
          id?: string
          joined_at?: string
          player_id?: string | null
          registration_status?: string | null
          replaced_participant_id?: string | null
          replacement_participant_id?: string | null
          schedule_first_eligible_round?: number | null
          schedule_game_credit?: number
          status?: Database["public"]["Enums"]["rr_participant_status"]
          updated_at?: string
          updated_by?: string | null
          withdrawal_reason?: string | null
          withdrawn_at?: string | null
        }
        Update: {
          active?: boolean
          bye_count?: number
          effective_round?: number | null
          event_id?: string
          guest_name?: string | null
          guest_player_id?: string | null
          id?: string
          joined_at?: string
          player_id?: string | null
          registration_status?: string | null
          replaced_participant_id?: string | null
          replacement_participant_id?: string | null
          schedule_first_eligible_round?: number | null
          schedule_game_credit?: number
          status?: Database["public"]["Enums"]["rr_participant_status"]
          updated_at?: string
          updated_by?: string | null
          withdrawal_reason?: string | null
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_players_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_players_guest_player_id_fkey"
            columns: ["guest_player_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_players_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_players_replaced_participant_id_fkey"
            columns: ["replaced_participant_id"]
            isOneToOne: false
            referencedRelation: "round_robin_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_players_replacement_participant_id_fkey"
            columns: ["replacement_participant_id"]
            isOneToOne: false
            referencedRelation: "round_robin_players"
            referencedColumns: ["id"]
          },
        ]
      }
      round_robin_schedule: {
        Row: {
          a1_guest_id: string | null
          a1_player_id: string | null
          a2_guest_id: string | null
          a2_player_id: string | null
          abandoned: boolean
          abandoned_at: string | null
          abandoned_reason: string | null
          b1_guest_id: string | null
          b1_player_id: string | null
          b2_guest_id: string | null
          b2_player_id: string | null
          court_no: number
          created_at: string
          event_id: string
          id: string
          is_bye: boolean
          locked_at: string | null
          match_id: string | null
          original_schedule_id: string | null
          round_no: number
          superseded_by_schedule_id: string | null
          supersedes_schedule_id: string | null
          team1_score: number | null
          team2_score: number | null
          voided_at: string | null
          voided_reason: string | null
        }
        Insert: {
          a1_guest_id?: string | null
          a1_player_id?: string | null
          a2_guest_id?: string | null
          a2_player_id?: string | null
          abandoned?: boolean
          abandoned_at?: string | null
          abandoned_reason?: string | null
          b1_guest_id?: string | null
          b1_player_id?: string | null
          b2_guest_id?: string | null
          b2_player_id?: string | null
          court_no: number
          created_at?: string
          event_id: string
          id?: string
          is_bye?: boolean
          locked_at?: string | null
          match_id?: string | null
          original_schedule_id?: string | null
          round_no: number
          superseded_by_schedule_id?: string | null
          supersedes_schedule_id?: string | null
          team1_score?: number | null
          team2_score?: number | null
          voided_at?: string | null
          voided_reason?: string | null
        }
        Update: {
          a1_guest_id?: string | null
          a1_player_id?: string | null
          a2_guest_id?: string | null
          a2_player_id?: string | null
          abandoned?: boolean
          abandoned_at?: string | null
          abandoned_reason?: string | null
          b1_guest_id?: string | null
          b1_player_id?: string | null
          b2_guest_id?: string | null
          b2_player_id?: string | null
          court_no?: number
          created_at?: string
          event_id?: string
          id?: string
          is_bye?: boolean
          locked_at?: string | null
          match_id?: string | null
          original_schedule_id?: string | null
          round_no?: number
          superseded_by_schedule_id?: string | null
          supersedes_schedule_id?: string | null
          team1_score?: number | null
          team2_score?: number | null
          voided_at?: string | null
          voided_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_schedule_a1_guest_id_fkey"
            columns: ["a1_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a1_player_id_fkey"
            columns: ["a1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a1_player_id_fkey"
            columns: ["a1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a2_guest_id_fkey"
            columns: ["a2_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a2_player_id_fkey"
            columns: ["a2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a2_player_id_fkey"
            columns: ["a2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b1_guest_id_fkey"
            columns: ["b1_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b1_player_id_fkey"
            columns: ["b1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b1_player_id_fkey"
            columns: ["b1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b2_guest_id_fkey"
            columns: ["b2_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b2_player_id_fkey"
            columns: ["b2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b2_player_id_fkey"
            columns: ["b2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_original_schedule_id_fkey"
            columns: ["original_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_original_schedule_id_fkey"
            columns: ["original_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule_counted"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_superseded_by_schedule_id_fkey"
            columns: ["superseded_by_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_superseded_by_schedule_id_fkey"
            columns: ["superseded_by_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule_counted"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_supersedes_schedule_id_fkey"
            columns: ["supersedes_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_supersedes_schedule_id_fkey"
            columns: ["supersedes_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule_counted"
            referencedColumns: ["id"]
          },
        ]
      }
      rpc_rate_limit_log: {
        Row: {
          action: string
          attempted_at: string
          caller_id: string | null
          id: number
        }
        Insert: {
          action: string
          attempted_at?: string
          caller_id?: string | null
          id?: number
        }
        Update: {
          action?: string
          attempted_at?: string
          caller_id?: string | null
          id?: number
        }
        Relationships: []
      }
      rr_participant_mutation_requests: {
        Row: {
          action: string
          actor_id: string
          completed_at: string | null
          created_at: string
          error_code: string | null
          event_id: string
          input_hash: string
          request_id: string
          response: Json | null
          schedule_version_after: number | null
          schedule_version_before: number | null
          status: string
        }
        Insert: {
          action: string
          actor_id: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          event_id: string
          input_hash: string
          request_id: string
          response?: Json | null
          schedule_version_after?: number | null
          schedule_version_before?: number | null
          status: string
        }
        Update: {
          action?: string
          actor_id?: string
          completed_at?: string | null
          created_at?: string
          error_code?: string | null
          event_id?: string
          input_hash?: string
          request_id?: string
          response?: Json | null
          schedule_version_after?: number | null
          schedule_version_before?: number | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "rr_participant_mutation_requests_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
        ]
      }
      sessions: {
        Row: {
          court_id: string
          created_at: string | null
          created_by: string
          end_time: string | null
          id: string
          match_type: string
          name: string
          num_courts: number
          qr_join_url: string | null
          session_date: string
          start_time: string
          status: string
          updated_at: string | null
        }
        Insert: {
          court_id: string
          created_at?: string | null
          created_by: string
          end_time?: string | null
          id?: string
          match_type?: string
          name: string
          num_courts?: number
          qr_join_url?: string | null
          session_date?: string
          start_time: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          court_id?: string
          created_at?: string | null
          created_by?: string
          end_time?: string | null
          id?: string
          match_type?: string
          name?: string
          num_courts?: number
          qr_join_url?: string | null
          session_date?: string
          start_time?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sessions_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_assessment_attempts: {
        Row: {
          assessment_type: string
          assessment_version: number
          completed_at: string | null
          confidence_label: string | null
          confidence_score: number | null
          created_at: string
          display_band: string | null
          estimated_level_display: number | null
          estimated_level_raw: number | null
          id: string
          last_activity_at: string
          lower_bound: number | null
          player_id: string
          primary_style: string | null
          scoring_model_version: number | null
          scoring_snapshot: Json | null
          secondary_style: string | null
          started_at: string
          status: string
          updated_at: string
          upper_bound: number | null
        }
        Insert: {
          assessment_type?: string
          assessment_version: number
          completed_at?: string | null
          confidence_label?: string | null
          confidence_score?: number | null
          created_at?: string
          display_band?: string | null
          estimated_level_display?: number | null
          estimated_level_raw?: number | null
          id?: string
          last_activity_at?: string
          lower_bound?: number | null
          player_id: string
          primary_style?: string | null
          scoring_model_version?: number | null
          scoring_snapshot?: Json | null
          secondary_style?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          upper_bound?: number | null
        }
        Update: {
          assessment_type?: string
          assessment_version?: number
          completed_at?: string | null
          confidence_label?: string | null
          confidence_score?: number | null
          created_at?: string
          display_band?: string | null
          estimated_level_display?: number | null
          estimated_level_raw?: number | null
          id?: string
          last_activity_at?: string
          lower_bound?: number | null
          player_id?: string
          primary_style?: string | null
          scoring_model_version?: number | null
          scoring_snapshot?: Json | null
          secondary_style?: string | null
          started_at?: string
          status?: string
          updated_at?: string
          upper_bound?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "skill_assessment_attempts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_assessment_attempts_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_assessment_items: {
        Row: {
          adaptive_rules: Json | null
          anchor_level: number
          assessment_version: number
          contradiction_group: string | null
          created_at: string
          dimension: string | null
          display_order: number
          domain: string
          id: string
          is_active: boolean
          is_essential: boolean
          item_key: string
          item_weight: number
          phase: string
          prerequisite_rules: Json | null
          question_text: string
          response_type: string
          subskill: string
          updated_at: string
        }
        Insert: {
          adaptive_rules?: Json | null
          anchor_level: number
          assessment_version?: number
          contradiction_group?: string | null
          created_at?: string
          dimension?: string | null
          display_order?: number
          domain: string
          id?: string
          is_active?: boolean
          is_essential?: boolean
          item_key: string
          item_weight?: number
          phase?: string
          prerequisite_rules?: Json | null
          question_text: string
          response_type?: string
          subskill: string
          updated_at?: string
        }
        Update: {
          adaptive_rules?: Json | null
          anchor_level?: number
          assessment_version?: number
          contradiction_group?: string | null
          created_at?: string
          dimension?: string | null
          display_order?: number
          domain?: string
          id?: string
          is_active?: boolean
          is_essential?: boolean
          item_key?: string
          item_weight?: number
          phase?: string
          prerequisite_rules?: Json | null
          question_text?: string
          response_type?: string
          subskill?: string
          updated_at?: string
        }
        Relationships: []
      }
      skill_assessment_responses: {
        Row: {
          attempt_id: string
          created_at: string
          id: string
          item_id: string | null
          item_key: string
          response_key: string
          response_time_ms: number | null
          response_value: number | null
          updated_at: string
          was_skipped: boolean
        }
        Insert: {
          attempt_id: string
          created_at?: string
          id?: string
          item_id?: string | null
          item_key: string
          response_key: string
          response_time_ms?: number | null
          response_value?: number | null
          updated_at?: string
          was_skipped?: boolean
        }
        Update: {
          attempt_id?: string
          created_at?: string
          id?: string
          item_id?: string | null
          item_key?: string
          response_key?: string
          response_time_ms?: number | null
          response_value?: number | null
          updated_at?: string
          was_skipped?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "skill_assessment_responses_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "skill_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_assessment_responses_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "skill_assessment_items"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_evidence: {
        Row: {
          confidence_value: number | null
          created_at: string
          evidence_type: string
          expires_at: string | null
          id: string
          level_value: number | null
          notes: string | null
          player_id: string
          source_id: string | null
          submitted_by: string | null
        }
        Insert: {
          confidence_value?: number | null
          created_at?: string
          evidence_type: string
          expires_at?: string | null
          id?: string
          level_value?: number | null
          notes?: string | null
          player_id: string
          source_id?: string | null
          submitted_by?: string | null
        }
        Update: {
          confidence_value?: number | null
          created_at?: string
          evidence_type?: string
          expires_at?: string | null
          id?: string
          level_value?: number | null
          notes?: string | null
          player_id?: string
          source_id?: string | null
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "skill_evidence_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_evidence_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_evidence_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_evidence_submitted_by_fkey"
            columns: ["submitted_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_organizer_reviews: {
        Row: {
          attempt_id: string | null
          created_at: string
          id: string
          league_id: string
          note: string | null
          player_id: string
          review_status: string
          reviewer_id: string
        }
        Insert: {
          attempt_id?: string | null
          created_at?: string
          id?: string
          league_id: string
          note?: string | null
          player_id: string
          review_status: string
          reviewer_id: string
        }
        Update: {
          attempt_id?: string | null
          created_at?: string
          id?: string
          league_id?: string
          note?: string | null
          player_id?: string
          review_status?: string
          reviewer_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skill_organizer_reviews_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "skill_assessment_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_organizer_reviews_league_id_fkey"
            columns: ["league_id"]
            isOneToOne: false
            referencedRelation: "leagues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_organizer_reviews_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_organizer_reviews_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_organizer_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_organizer_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      skill_overrides: {
        Row: {
          created_at: string
          created_by: string
          expires_at: string | null
          id: string
          organization_id: string | null
          override_level: number | null
          player_id: string
          previous_level: number | null
          reason: string | null
        }
        Insert: {
          created_at?: string
          created_by: string
          expires_at?: string | null
          id?: string
          organization_id?: string | null
          override_level?: number | null
          player_id: string
          previous_level?: number | null
          reason?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string
          expires_at?: string | null
          id?: string
          organization_id?: string | null
          override_level?: number | null
          player_id?: string
          previous_level?: number | null
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "skill_overrides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_overrides_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skill_overrides_player_id_fkey"
            columns: ["player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tournament_customization: {
        Row: {
          about_image_url: string | null
          about_markdown: string | null
          conduct_policy: string | null
          created_at: string
          event_id: string
          extra_notes: string | null
          hero_image_url: string | null
          hero_overlay_color: string | null
          id: string
          is_published: boolean
          last_updated_by: string | null
          liability_policy: string | null
          map_embed: string | null
          organizer_contact_email: string | null
          organizer_contact_name: string | null
          organizer_message: string | null
          organizer_phone: string | null
          organizer_preferred_contact: string | null
          organizer_social_links: Json | null
          policies_text: string | null
          refund_policy: string | null
          sponsors: Json | null
          tagline: string | null
          theme_accent: string | null
          updated_at: string
          venue_details: Json | null
          venue_photo_url: string | null
          weather_policy: string | null
        }
        Insert: {
          about_image_url?: string | null
          about_markdown?: string | null
          conduct_policy?: string | null
          created_at?: string
          event_id: string
          extra_notes?: string | null
          hero_image_url?: string | null
          hero_overlay_color?: string | null
          id?: string
          is_published?: boolean
          last_updated_by?: string | null
          liability_policy?: string | null
          map_embed?: string | null
          organizer_contact_email?: string | null
          organizer_contact_name?: string | null
          organizer_message?: string | null
          organizer_phone?: string | null
          organizer_preferred_contact?: string | null
          organizer_social_links?: Json | null
          policies_text?: string | null
          refund_policy?: string | null
          sponsors?: Json | null
          tagline?: string | null
          theme_accent?: string | null
          updated_at?: string
          venue_details?: Json | null
          venue_photo_url?: string | null
          weather_policy?: string | null
        }
        Update: {
          about_image_url?: string | null
          about_markdown?: string | null
          conduct_policy?: string | null
          created_at?: string
          event_id?: string
          extra_notes?: string | null
          hero_image_url?: string | null
          hero_overlay_color?: string | null
          id?: string
          is_published?: boolean
          last_updated_by?: string | null
          liability_policy?: string | null
          map_embed?: string | null
          organizer_contact_email?: string | null
          organizer_contact_name?: string | null
          organizer_message?: string | null
          organizer_phone?: string | null
          organizer_preferred_contact?: string | null
          organizer_social_links?: Json | null
          policies_text?: string | null
          refund_policy?: string | null
          sponsors?: Json | null
          tagline?: string | null
          theme_accent?: string | null
          updated_at?: string
          venue_details?: Json | null
          venue_photo_url?: string | null
          weather_policy?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_customization_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "tournaments_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_customization_last_updated_by_fkey"
            columns: ["last_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_customization_last_updated_by_fkey"
            columns: ["last_updated_by"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_email_templates: {
        Row: {
          body_template: string
          created_at: string | null
          enabled: boolean | null
          event_id: string
          id: string
          subject: string
          type: string
          updated_at: string | null
        }
        Insert: {
          body_template: string
          created_at?: string | null
          enabled?: boolean | null
          event_id: string
          id?: string
          subject: string
          type: string
          updated_at?: string | null
        }
        Update: {
          body_template?: string
          created_at?: string | null
          enabled?: boolean | null
          event_id?: string
          id?: string
          subject?: string
          type?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_email_templates_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "tournaments_events"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_event_settings: {
        Row: {
          age_determination_date: string | null
          allow_player_score_entry: boolean | null
          allow_same_format_multiple: boolean | null
          auto_email_court_assignment: boolean | null
          auto_email_on_payment: boolean | null
          auto_email_on_register: boolean | null
          check_in_window_hours: number | null
          court_transition_minutes: number | null
          created_at: string | null
          default_match_duration: number | null
          event_id: string | null
          id: string
          max_events_per_day: number | null
          max_events_per_player: number | null
          require_emergency_contact: boolean | null
          require_full_address: boolean | null
          require_match_ready_confirm: boolean | null
          require_partner_account: boolean | null
          score_auto_confirm_minutes: number | null
          sms_enabled: boolean | null
          updated_at: string | null
        }
        Insert: {
          age_determination_date?: string | null
          allow_player_score_entry?: boolean | null
          allow_same_format_multiple?: boolean | null
          auto_email_court_assignment?: boolean | null
          auto_email_on_payment?: boolean | null
          auto_email_on_register?: boolean | null
          check_in_window_hours?: number | null
          court_transition_minutes?: number | null
          created_at?: string | null
          default_match_duration?: number | null
          event_id?: string | null
          id?: string
          max_events_per_day?: number | null
          max_events_per_player?: number | null
          require_emergency_contact?: boolean | null
          require_full_address?: boolean | null
          require_match_ready_confirm?: boolean | null
          require_partner_account?: boolean | null
          score_auto_confirm_minutes?: number | null
          sms_enabled?: boolean | null
          updated_at?: string | null
        }
        Update: {
          age_determination_date?: string | null
          allow_player_score_entry?: boolean | null
          allow_same_format_multiple?: boolean | null
          auto_email_court_assignment?: boolean | null
          auto_email_on_payment?: boolean | null
          auto_email_on_register?: boolean | null
          check_in_window_hours?: number | null
          court_transition_minutes?: number | null
          created_at?: string | null
          default_match_duration?: number | null
          event_id?: string | null
          id?: string
          max_events_per_day?: number | null
          max_events_per_player?: number | null
          require_emergency_contact?: boolean | null
          require_full_address?: boolean | null
          require_match_ready_confirm?: boolean | null
          require_partner_account?: boolean | null
          score_auto_confirm_minutes?: number | null
          sms_enabled?: boolean | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "tournament_event_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "tournaments_events"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_registration_notifications: {
        Row: {
          id: string
          notification_type: string
          payload: Json | null
          registration_id: string
          sent_at: string
          to_email: string
        }
        Insert: {
          id?: string
          notification_type: string
          payload?: Json | null
          registration_id: string
          sent_at?: string
          to_email: string
        }
        Update: {
          id?: string
          notification_type?: string
          payload?: Json | null
          registration_id?: string
          sent_at?: string
          to_email?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_registration_notifications_registration_id_fkey"
            columns: ["registration_id"]
            isOneToOne: false
            referencedRelation: "tournament_registrations"
            referencedColumns: ["id"]
          },
        ]
      }
      tournament_registrations: {
        Row: {
          additional_info: Json | null
          captain_user_id: string
          check_in_notes: string | null
          checked_in_at: string | null
          created_at: string
          division_id: string
          event_id: string
          id: string
          notes: string | null
          partner_user_id: string | null
          payment_status: Database["public"]["Enums"]["payment_status"]
          registration_date: string
          status: Database["public"]["Enums"]["registration_status"]
          team_name: string
          updated_at: string
        }
        Insert: {
          additional_info?: Json | null
          captain_user_id: string
          check_in_notes?: string | null
          checked_in_at?: string | null
          created_at?: string
          division_id: string
          event_id: string
          id?: string
          notes?: string | null
          partner_user_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          registration_date?: string
          status?: Database["public"]["Enums"]["registration_status"]
          team_name: string
          updated_at?: string
        }
        Update: {
          additional_info?: Json | null
          captain_user_id?: string
          check_in_notes?: string | null
          checked_in_at?: string | null
          created_at?: string
          division_id?: string
          event_id?: string
          id?: string
          notes?: string | null
          partner_user_id?: string | null
          payment_status?: Database["public"]["Enums"]["payment_status"]
          registration_date?: string
          status?: Database["public"]["Enums"]["registration_status"]
          team_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournament_registrations_captain_user_id_fkey"
            columns: ["captain_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_captain_user_id_fkey"
            columns: ["captain_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournaments_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "tournaments_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_partner_user_id_fkey"
            columns: ["partner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournament_registrations_partner_user_id_fkey"
            columns: ["partner_user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments_courts: {
        Row: {
          available: boolean
          court_name: string | null
          court_number: number
          created_at: string
          event_id: string
          id: string
        }
        Insert: {
          available?: boolean
          court_name?: string | null
          court_number: number
          created_at?: string
          event_id: string
          id?: string
        }
        Update: {
          available?: boolean
          court_name?: string | null
          court_number?: number
          created_at?: string
          event_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_courts_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "tournaments_events"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments_divisions: {
        Row: {
          advancers_per_pool: number | null
          pool_count: number | null
          age_group: string | null
          age_max: number | null
          age_min: number | null
          created_at: string
          description: string | null
          early_bird_deadline: string | null
          early_bird_fee: number | null
          estimated_match_duration: number | null
          event_id: string
          format: string
          gender: string | null
          id: string
          max_teams: number | null
          min_teams: number | null
          name: string
          play_type: string | null
          registration_fee: number | null
          scheduled_day: number | null
          scheduled_start_time: string | null
          scoring_ruleset_id: string | null
          skill_level_max: number | null
          skill_level_min: number | null
          status: Database["public"]["Enums"]["division_status"]
          updated_at: string
        }
        Insert: {
          advancers_per_pool?: number | null
          pool_count?: number | null
          age_group?: string | null
          age_max?: number | null
          age_min?: number | null
          created_at?: string
          description?: string | null
          early_bird_deadline?: string | null
          early_bird_fee?: number | null
          estimated_match_duration?: number | null
          event_id: string
          format?: string
          gender?: string | null
          id?: string
          max_teams?: number | null
          min_teams?: number | null
          name: string
          play_type?: string | null
          registration_fee?: number | null
          scheduled_day?: number | null
          scheduled_start_time?: string | null
          scoring_ruleset_id?: string | null
          skill_level_max?: number | null
          skill_level_min?: number | null
          status?: Database["public"]["Enums"]["division_status"]
          updated_at?: string
        }
        Update: {
          advancers_per_pool?: number | null
          pool_count?: number | null
          age_group?: string | null
          age_max?: number | null
          age_min?: number | null
          created_at?: string
          description?: string | null
          early_bird_deadline?: string | null
          early_bird_fee?: number | null
          estimated_match_duration?: number | null
          event_id?: string
          format?: string
          gender?: string | null
          id?: string
          max_teams?: number | null
          min_teams?: number | null
          name?: string
          play_type?: string | null
          registration_fee?: number | null
          scheduled_day?: number | null
          scheduled_start_time?: string | null
          scoring_ruleset_id?: string | null
          skill_level_max?: number | null
          skill_level_min?: number | null
          status?: Database["public"]["Enums"]["division_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_divisions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "tournaments_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_divisions_scoring_ruleset_id_fkey"
            columns: ["scoring_ruleset_id"]
            isOneToOne: false
            referencedRelation: "tournaments_scoring_rulesets"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments_events: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          divisions_count: number | null
          end_date: string
          external_registration_url: string | null
          id: string
          is_public: boolean | null
          location: string | null
          name: string
          paid_at: string | null
          paid_divisions_count: number | null
          payment_status: string | null
          public_view_enabled: boolean
          registration_close_date: string | null
          registration_enabled: boolean | null
          registration_fee: number | null
          registration_open_date: string | null
          slug: string | null
          start_date: string
          status: Database["public"]["Enums"]["tournament_status"]
          stripe_checkout_session_id: string | null
          updated_at: string
          venue_id: string | null
          visibility:
            | Database["public"]["Enums"]["tournament_visibility"]
            | null
          waitlist_enabled: boolean | null
        }
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          divisions_count?: number | null
          end_date: string
          external_registration_url?: string | null
          id?: string
          is_public?: boolean | null
          location?: string | null
          name: string
          paid_at?: string | null
          paid_divisions_count?: number | null
          payment_status?: string | null
          public_view_enabled?: boolean
          registration_close_date?: string | null
          registration_enabled?: boolean | null
          registration_fee?: number | null
          registration_open_date?: string | null
          slug?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["tournament_status"]
          stripe_checkout_session_id?: string | null
          updated_at?: string
          venue_id?: string | null
          visibility?:
            | Database["public"]["Enums"]["tournament_visibility"]
            | null
          waitlist_enabled?: boolean | null
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          divisions_count?: number | null
          end_date?: string
          external_registration_url?: string | null
          id?: string
          is_public?: boolean | null
          location?: string | null
          name?: string
          paid_at?: string | null
          paid_divisions_count?: number | null
          payment_status?: string | null
          public_view_enabled?: boolean
          registration_close_date?: string | null
          registration_enabled?: boolean | null
          registration_fee?: number | null
          registration_open_date?: string | null
          slug?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["tournament_status"]
          stripe_checkout_session_id?: string | null
          updated_at?: string
          venue_id?: string | null
          visibility?:
            | Database["public"]["Enums"]["tournament_visibility"]
            | null
          waitlist_enabled?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments_matches: {
        Row: {
          pool: string | null
          actual_duration_minutes: number | null
          auto_confirmed: boolean | null
          bracket: string | null
          completed_at: string | null
          court_id: string | null
          created_at: string
          dispute_notes: string | null
          dispute_resolved_at: string | null
          dispute_resolved_by: string | null
          disputed: boolean | null
          division_id: string
          forfeit_reason: string | null
          forfeit_team_id: string | null
          id: string
          match_number: number
          notes: string | null
          opponent_confirmed: boolean | null
          opponent_confirmed_at: string | null
          player_score_submitted_at: string | null
          player_score_submitted_by: string | null
          round_number: number
          scheduled_time: string | null
          score_edited_at: string | null
          score_edited_by: string | null
          started_at: string | null
          status: string
          team1_id: string | null
          team1_score: number | null
          team2_id: string | null
          team2_score: number | null
          updated_at: string
        }
        Insert: {
          pool?: string | null
          actual_duration_minutes?: number | null
          auto_confirmed?: boolean | null
          bracket?: string | null
          completed_at?: string | null
          court_id?: string | null
          created_at?: string
          dispute_notes?: string | null
          dispute_resolved_at?: string | null
          dispute_resolved_by?: string | null
          disputed?: boolean | null
          division_id: string
          forfeit_reason?: string | null
          forfeit_team_id?: string | null
          id?: string
          match_number: number
          notes?: string | null
          opponent_confirmed?: boolean | null
          opponent_confirmed_at?: string | null
          player_score_submitted_at?: string | null
          player_score_submitted_by?: string | null
          round_number: number
          scheduled_time?: string | null
          score_edited_at?: string | null
          score_edited_by?: string | null
          started_at?: string | null
          status?: string
          team1_id?: string | null
          team1_score?: number | null
          team2_id?: string | null
          team2_score?: number | null
          updated_at?: string
        }
        Update: {
          pool?: string | null
          actual_duration_minutes?: number | null
          auto_confirmed?: boolean | null
          bracket?: string | null
          completed_at?: string | null
          court_id?: string | null
          created_at?: string
          dispute_notes?: string | null
          dispute_resolved_at?: string | null
          dispute_resolved_by?: string | null
          disputed?: boolean | null
          division_id?: string
          forfeit_reason?: string | null
          forfeit_team_id?: string | null
          id?: string
          match_number?: number
          notes?: string | null
          opponent_confirmed?: boolean | null
          opponent_confirmed_at?: string | null
          player_score_submitted_at?: string | null
          player_score_submitted_by?: string | null
          round_number?: number
          scheduled_time?: string | null
          score_edited_at?: string | null
          score_edited_by?: string | null
          started_at?: string | null
          status?: string
          team1_id?: string | null
          team1_score?: number | null
          team2_id?: string | null
          team2_score?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_matches_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "tournaments_courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_matches_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournaments_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_matches_forfeit_team_id_fkey"
            columns: ["forfeit_team_id"]
            isOneToOne: false
            referencedRelation: "tournaments_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_matches_team1_id_fkey"
            columns: ["team1_id"]
            isOneToOne: false
            referencedRelation: "tournaments_teams"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_matches_team2_id_fkey"
            columns: ["team2_id"]
            isOneToOne: false
            referencedRelation: "tournaments_teams"
            referencedColumns: ["id"]
          },
        ]
      }
      tournaments_scoring_rulesets: {
        Row: {
          best_of: number
          created_at: string
          description: string | null
          games_to: number
          id: string
          name: string
          win_by_2: boolean
        }
        Insert: {
          best_of?: number
          created_at?: string
          description?: string | null
          games_to?: number
          id?: string
          name: string
          win_by_2?: boolean
        }
        Update: {
          best_of?: number
          created_at?: string
          description?: string | null
          games_to?: number
          id?: string
          name?: string
          win_by_2?: boolean
        }
        Relationships: []
      }
      tournaments_teams: {
        Row: {
          pool: string | null
          created_at: string
          division_id: string
          id: string
          player1_id: string | null
          player2_id: string | null
          seed_locked: boolean | null
          seed_number: number | null
          seed_source: string | null
          team_name: string
          updated_at: string
        }
        Insert: {
          pool?: string | null
          created_at?: string
          division_id: string
          id?: string
          player1_id?: string | null
          player2_id?: string | null
          seed_locked?: boolean | null
          seed_number?: number | null
          seed_source?: string | null
          team_name: string
          updated_at?: string
        }
        Update: {
          pool?: string | null
          created_at?: string
          division_id?: string
          id?: string
          player1_id?: string | null
          player2_id?: string | null
          seed_locked?: boolean | null
          seed_number?: number | null
          seed_source?: string | null
          team_name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tournaments_teams_division_id_fkey"
            columns: ["division_id"]
            isOneToOne: false
            referencedRelation: "tournaments_divisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_teams_player1_id_fkey"
            columns: ["player1_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_teams_player1_id_fkey"
            columns: ["player1_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_teams_player2_id_fkey"
            columns: ["player2_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tournaments_teams_player2_id_fkey"
            columns: ["player2_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      unified_events: {
        Row: {
          court_id: string | null
          created_at: string | null
          created_by: string
          current_participants: number | null
          description: string | null
          end_time: string | null
          event_type: string
          host_court_id: string | null
          host_group_id: string | null
          host_type: string
          host_user_id: string | null
          host_venue_id: string | null
          id: string
          is_published: boolean | null
          is_recurring: boolean | null
          legacy_id: string | null
          legacy_table: string | null
          location_address: string | null
          location_name: string | null
          location_type: string | null
          max_participants: number | null
          notes: string | null
          price: number | null
          price_label: string | null
          rating_eligible: boolean | null
          rating_type: string | null
          recurrence_rule: string | null
          series_id: string | null
          skill_level: string | null
          skill_level_max: number | null
          skill_level_min: number | null
          start_time: string
          status: string | null
          timezone: string | null
          title: string
          updated_at: string | null
          venue_id: string | null
          visibility: string | null
          waitlist_enabled: boolean | null
          waitlist_max: number | null
        }
        Insert: {
          court_id?: string | null
          created_at?: string | null
          created_by: string
          current_participants?: number | null
          description?: string | null
          end_time?: string | null
          event_type: string
          host_court_id?: string | null
          host_group_id?: string | null
          host_type: string
          host_user_id?: string | null
          host_venue_id?: string | null
          id?: string
          is_published?: boolean | null
          is_recurring?: boolean | null
          legacy_id?: string | null
          legacy_table?: string | null
          location_address?: string | null
          location_name?: string | null
          location_type?: string | null
          max_participants?: number | null
          notes?: string | null
          price?: number | null
          price_label?: string | null
          rating_eligible?: boolean | null
          rating_type?: string | null
          recurrence_rule?: string | null
          series_id?: string | null
          skill_level?: string | null
          skill_level_max?: number | null
          skill_level_min?: number | null
          start_time: string
          status?: string | null
          timezone?: string | null
          title: string
          updated_at?: string | null
          venue_id?: string | null
          visibility?: string | null
          waitlist_enabled?: boolean | null
          waitlist_max?: number | null
        }
        Update: {
          court_id?: string | null
          created_at?: string | null
          created_by?: string
          current_participants?: number | null
          description?: string | null
          end_time?: string | null
          event_type?: string
          host_court_id?: string | null
          host_group_id?: string | null
          host_type?: string
          host_user_id?: string | null
          host_venue_id?: string | null
          id?: string
          is_published?: boolean | null
          is_recurring?: boolean | null
          legacy_id?: string | null
          legacy_table?: string | null
          location_address?: string | null
          location_name?: string | null
          location_type?: string | null
          max_participants?: number | null
          notes?: string | null
          price?: number | null
          price_label?: string | null
          rating_eligible?: boolean | null
          rating_type?: string | null
          recurrence_rule?: string | null
          series_id?: string | null
          skill_level?: string | null
          skill_level_max?: number | null
          skill_level_min?: number | null
          start_time?: string
          status?: string | null
          timezone?: string | null
          title?: string
          updated_at?: string | null
          venue_id?: string | null
          visibility?: string | null
          waitlist_enabled?: boolean | null
          waitlist_max?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "unified_events_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_host_court_id_fkey"
            columns: ["host_court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_host_group_id_fkey"
            columns: ["host_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_host_venue_id_fkey"
            columns: ["host_venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      user_availability: {
        Row: {
          created_at: string | null
          day_of_week: number
          end_time: string
          id: string
          start_time: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          day_of_week: number
          end_time: string
          id?: string
          start_time: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          day_of_week?: number
          end_time?: string
          id?: string
          start_time?: string
          user_id?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
          id: string
          reason: string | null
        }
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
          id?: string
          reason?: string | null
        }
        Relationships: []
      }
      user_court_prefs: {
        Row: {
          court_id: string
          created_at: string
          hidden_until: string | null
          id: string
          updated_at: string
          user_id: string
        }
        Insert: {
          court_id: string
          created_at?: string
          hidden_until?: string | null
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          court_id?: string
          created_at?: string
          hidden_until?: string | null
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_court_prefs_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
        ]
      }
      user_messaging_prefs: {
        Row: {
          created_at: string
          dm_privacy: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          dm_privacy?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dm_privacy?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_notifications: {
        Row: {
          actor_id: string | null
          category: string | null
          created_at: string
          event_id: string | null
          event_type: string | null
          dismissed_at: string | null
          expires_at: string | null
          id: string
          link: string | null
          message: string
          metadata: Json | null
          notification_type: string
          priority: string | null
          read: boolean
          title: string
          user_id: string
        }
        Insert: {
          actor_id?: string | null
          category?: string | null
          created_at?: string
          event_id?: string | null
          event_type?: string | null
          dismissed_at?: string | null
          expires_at?: string | null
          id?: string
          link?: string | null
          message: string
          metadata?: Json | null
          notification_type: string
          priority?: string | null
          read?: boolean
          title: string
          user_id: string
        }
        Update: {
          actor_id?: string | null
          category?: string | null
          created_at?: string
          event_id?: string | null
          event_type?: string | null
          dismissed_at?: string | null
          expires_at?: string | null
          id?: string
          link?: string | null
          message?: string
          metadata?: Json | null
          notification_type?: string
          priority?: string | null
          read?: boolean
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_notifications_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      user_recent_locations: {
        Row: {
          city: string | null
          created_at: string | null
          id: string
          name: string
          state: string | null
          use_count: number | null
          used_at: string | null
          user_id: string
        }
        Insert: {
          city?: string | null
          created_at?: string | null
          id?: string
          name: string
          state?: string | null
          use_count?: number | null
          used_at?: string | null
          user_id: string
        }
        Update: {
          city?: string | null
          created_at?: string | null
          id?: string
          name?: string
          state?: string | null
          use_count?: number | null
          used_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_recent_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_recent_locations_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      venue_announcements: {
        Row: {
          channels: string[] | null
          created_at: string | null
          created_by: string
          id: string
          message: string
          recipient_count: number | null
          scheduled_for: string | null
          sent_at: string | null
          target_audience: string | null
          title: string
          updated_at: string | null
          venue_id: string
        }
        Insert: {
          channels?: string[] | null
          created_at?: string | null
          created_by: string
          id?: string
          message: string
          recipient_count?: number | null
          scheduled_for?: string | null
          sent_at?: string | null
          target_audience?: string | null
          title: string
          updated_at?: string | null
          venue_id: string
        }
        Update: {
          channels?: string[] | null
          created_at?: string | null
          created_by?: string
          id?: string
          message?: string
          recipient_count?: number | null
          scheduled_for?: string | null
          sent_at?: string | null
          target_audience?: string | null
          title?: string
          updated_at?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_announcements_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_bookings: {
        Row: {
          court_id: string
          created_at: string
          customer_email: string | null
          customer_name: string
          customer_phone: string | null
          end_time: string
          id: string
          notes: string | null
          start_time: string
          status: string
          total_price: number | null
          updated_at: string
          user_id: string | null
          venue_id: string
        }
        Insert: {
          court_id: string
          created_at?: string
          customer_email?: string | null
          customer_name: string
          customer_phone?: string | null
          end_time: string
          id?: string
          notes?: string | null
          start_time: string
          status?: string
          total_price?: number | null
          updated_at?: string
          user_id?: string | null
          venue_id: string
        }
        Update: {
          court_id?: string
          created_at?: string
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string | null
          end_time?: string
          id?: string
          notes?: string | null
          start_time?: string
          status?: string
          total_price?: number | null
          updated_at?: string
          user_id?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_bookings_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "venue_courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_bookings_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_coaches: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string
          email: string | null
          hourly_rate: number | null
          id: string
          is_active: boolean | null
          name: string
          phone: string | null
          specialties: string[] | null
          updated_at: string
          user_id: string | null
          venue_id: string
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean | null
          name: string
          phone?: string | null
          specialties?: string[] | null
          updated_at?: string
          user_id?: string | null
          venue_id: string
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string
          email?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean | null
          name?: string
          phone?: string | null
          specialties?: string[] | null
          updated_at?: string
          user_id?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_coaches_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_courts: {
        Row: {
          court_number: number
          court_type: string | null
          created_at: string | null
          hourly_rate: number | null
          id: string
          is_active: boolean | null
          is_premium: boolean | null
          linked_court_id: string | null
          name: string
          notes: string | null
          premium_fee: number | null
          surface_type: string | null
          updated_at: string | null
          venue_id: string
        }
        Insert: {
          court_number: number
          court_type?: string | null
          created_at?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean | null
          is_premium?: boolean | null
          linked_court_id?: string | null
          name: string
          notes?: string | null
          premium_fee?: number | null
          surface_type?: string | null
          updated_at?: string | null
          venue_id: string
        }
        Update: {
          court_number?: number
          court_type?: string | null
          created_at?: string | null
          hourly_rate?: number | null
          id?: string
          is_active?: boolean | null
          is_premium?: boolean | null
          linked_court_id?: string | null
          name?: string
          notes?: string | null
          premium_fee?: number | null
          surface_type?: string | null
          updated_at?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_courts_linked_court_id_fkey"
            columns: ["linked_court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_courts_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_event_registrations: {
        Row: {
          cancelled_at: string | null
          created_at: string
          event_id: string
          id: string
          notes: string | null
          registered_at: string
          status: string
          updated_at: string
          user_id: string
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          event_id: string
          id?: string
          notes?: string | null
          registered_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          event_id?: string
          id?: string
          notes?: string | null
          registered_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "venue_events"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_events: {
        Row: {
          created_at: string
          created_by: string | null
          current_participants: number | null
          description: string | null
          end_time: string
          event_type: string
          id: string
          is_published: boolean | null
          max_participants: number | null
          price: number | null
          round_robin_event_id: string | null
          skill_level: string | null
          start_time: string
          title: string
          updated_at: string
          venue_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          current_participants?: number | null
          description?: string | null
          end_time: string
          event_type?: string
          id?: string
          is_published?: boolean | null
          max_participants?: number | null
          price?: number | null
          round_robin_event_id?: string | null
          skill_level?: string | null
          start_time: string
          title: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          current_participants?: number | null
          description?: string | null
          end_time?: string
          event_type?: string
          id?: string
          is_published?: boolean | null
          max_participants?: number | null
          price?: number | null
          round_robin_event_id?: string | null
          skill_level?: string | null
          start_time?: string
          title?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_events_round_robin_event_id_fkey"
            columns: ["round_robin_event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_facility_details: {
        Row: {
          amenity_food_nearby: boolean | null
          amenity_parking: boolean | null
          amenity_pro_shop: boolean | null
          amenity_restrooms: boolean | null
          amenity_seating: boolean | null
          amenity_water: boolean | null
          beginner_friendly: boolean | null
          climate_controlled: boolean | null
          court_count: number | null
          has_lighting: boolean | null
          location_type:
            | Database["public"]["Enums"]["court_location_type"]
            | null
          offers_open_play: boolean | null
          open_play_notes: string | null
          programs_notes: string | null
          surface_type: Database["public"]["Enums"]["court_surface_type"] | null
          updated_at: string | null
          venue_id: string
        }
        Insert: {
          amenity_food_nearby?: boolean | null
          amenity_parking?: boolean | null
          amenity_pro_shop?: boolean | null
          amenity_restrooms?: boolean | null
          amenity_seating?: boolean | null
          amenity_water?: boolean | null
          beginner_friendly?: boolean | null
          climate_controlled?: boolean | null
          court_count?: number | null
          has_lighting?: boolean | null
          location_type?:
            | Database["public"]["Enums"]["court_location_type"]
            | null
          offers_open_play?: boolean | null
          open_play_notes?: string | null
          programs_notes?: string | null
          surface_type?:
            | Database["public"]["Enums"]["court_surface_type"]
            | null
          updated_at?: string | null
          venue_id: string
        }
        Update: {
          amenity_food_nearby?: boolean | null
          amenity_parking?: boolean | null
          amenity_pro_shop?: boolean | null
          amenity_restrooms?: boolean | null
          amenity_seating?: boolean | null
          amenity_water?: boolean | null
          beginner_friendly?: boolean | null
          climate_controlled?: boolean | null
          court_count?: number | null
          has_lighting?: boolean | null
          location_type?:
            | Database["public"]["Enums"]["court_location_type"]
            | null
          offers_open_play?: boolean | null
          open_play_notes?: string | null
          programs_notes?: string | null
          surface_type?:
            | Database["public"]["Enums"]["court_surface_type"]
            | null
          updated_at?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_facility_details_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: true
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_followers: {
        Row: {
          followed_at: string | null
          id: string
          notify_announcements: boolean | null
          notify_new_events: boolean | null
          notify_schedule_changes: boolean | null
          user_id: string
          venue_id: string
        }
        Insert: {
          followed_at?: string | null
          id?: string
          notify_announcements?: boolean | null
          notify_new_events?: boolean | null
          notify_schedule_changes?: boolean | null
          user_id: string
          venue_id: string
        }
        Update: {
          followed_at?: string | null
          id?: string
          notify_announcements?: boolean | null
          notify_new_events?: boolean | null
          notify_schedule_changes?: boolean | null
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_followers_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_inquiries: {
        Row: {
          city: string | null
          contact_name: string
          converted_venue_id: string | null
          court_count: string | null
          created_at: string
          current_booking_method: string | null
          current_setup: string | null
          email: string
          event_volume: string | null
          facility_type: string | null
          id: string
          intent: string | null
          message: string | null
          phone: string | null
          primary_goals: string[] | null
          referral_source: string | null
          state: string | null
          status: string
          timeline: string | null
          updated_at: string
          venue_name: string
          venue_type: string | null
        }
        Insert: {
          city?: string | null
          contact_name: string
          converted_venue_id?: string | null
          court_count?: string | null
          created_at?: string
          current_booking_method?: string | null
          current_setup?: string | null
          email: string
          event_volume?: string | null
          facility_type?: string | null
          id?: string
          intent?: string | null
          message?: string | null
          phone?: string | null
          primary_goals?: string[] | null
          referral_source?: string | null
          state?: string | null
          status?: string
          timeline?: string | null
          updated_at?: string
          venue_name: string
          venue_type?: string | null
        }
        Update: {
          city?: string | null
          contact_name?: string
          converted_venue_id?: string | null
          court_count?: string | null
          created_at?: string
          current_booking_method?: string | null
          current_setup?: string | null
          email?: string
          event_volume?: string | null
          facility_type?: string | null
          id?: string
          intent?: string | null
          message?: string | null
          phone?: string | null
          primary_goals?: string[] | null
          referral_source?: string | null
          state?: string | null
          status?: string
          timeline?: string | null
          updated_at?: string
          venue_name?: string
          venue_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_inquiries_converted_venue_id_fkey"
            columns: ["converted_venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_lessons: {
        Row: {
          coach_id: string
          court_id: string | null
          created_at: string
          current_students: number | null
          description: string | null
          end_time: string
          id: string
          lesson_type: string
          max_students: number | null
          price: number | null
          start_time: string
          status: string
          title: string
          updated_at: string
          venue_id: string
        }
        Insert: {
          coach_id: string
          court_id?: string | null
          created_at?: string
          current_students?: number | null
          description?: string | null
          end_time: string
          id?: string
          lesson_type?: string
          max_students?: number | null
          price?: number | null
          start_time: string
          status?: string
          title: string
          updated_at?: string
          venue_id: string
        }
        Update: {
          coach_id?: string
          court_id?: string | null
          created_at?: string
          current_students?: number | null
          description?: string | null
          end_time?: string
          id?: string
          lesson_type?: string
          max_students?: number | null
          price?: number | null
          start_time?: string
          status?: string
          title?: string
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_lessons_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "venue_coaches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_lessons_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "venue_coaches_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_lessons_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "venue_courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_lessons_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_media: {
        Row: {
          caption: string | null
          created_at: string | null
          id: string
          media_type: string | null
          media_url: string
          sort_order: number | null
          venue_id: string
        }
        Insert: {
          caption?: string | null
          created_at?: string | null
          id?: string
          media_type?: string | null
          media_url: string
          sort_order?: number | null
          venue_id: string
        }
        Update: {
          caption?: string | null
          created_at?: string | null
          id?: string
          media_type?: string | null
          media_url?: string
          sort_order?: number | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_media_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_payments: {
        Row: {
          amount_platform_fee: number
          amount_total: number
          amount_venue: number
          booking_id: string | null
          created_at: string
          currency: string
          customer_email: string | null
          customer_name: string | null
          id: string
          metadata: Json | null
          status: string
          stripe_payment_intent_id: string
          stripe_transfer_id: string | null
          updated_at: string
          venue_id: string
        }
        Insert: {
          amount_platform_fee?: number
          amount_total: number
          amount_venue: number
          booking_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          id?: string
          metadata?: Json | null
          status?: string
          stripe_payment_intent_id: string
          stripe_transfer_id?: string | null
          updated_at?: string
          venue_id: string
        }
        Update: {
          amount_platform_fee?: number
          amount_total?: number
          amount_venue?: number
          booking_id?: string | null
          created_at?: string
          currency?: string
          customer_email?: string | null
          customer_name?: string | null
          id?: string
          metadata?: Json | null
          status?: string
          stripe_payment_intent_id?: string
          stripe_transfer_id?: string | null
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "venue_bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "venue_payments_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_settings: {
        Row: {
          allow_player_posts: boolean | null
          event_sort_mode: string | null
          featured_event_id: string | null
          show_amenities: boolean | null
          show_facility_details: boolean | null
          show_gallery: boolean | null
          updated_at: string | null
          venue_id: string
        }
        Insert: {
          allow_player_posts?: boolean | null
          event_sort_mode?: string | null
          featured_event_id?: string | null
          show_amenities?: boolean | null
          show_facility_details?: boolean | null
          show_gallery?: boolean | null
          updated_at?: string | null
          venue_id: string
        }
        Update: {
          allow_player_posts?: boolean | null
          event_sort_mode?: string | null
          featured_event_id?: string | null
          show_amenities?: boolean | null
          show_facility_details?: boolean | null
          show_gallery?: boolean | null
          updated_at?: string | null
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_settings_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: true
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_staff: {
        Row: {
          accepted_at: string | null
          created_at: string
          id: string
          invited_at: string | null
          invited_by: string | null
          is_active: boolean | null
          role: Database["public"]["Enums"]["venue_role"]
          status: Database["public"]["Enums"]["membership_status"] | null
          updated_at: string
          user_id: string
          venue_id: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          is_active?: boolean | null
          role?: Database["public"]["Enums"]["venue_role"]
          status?: Database["public"]["Enums"]["membership_status"] | null
          updated_at?: string
          user_id: string
          venue_id: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          id?: string
          invited_at?: string | null
          invited_by?: string | null
          is_active?: boolean | null
          role?: Database["public"]["Enums"]["venue_role"]
          status?: Database["public"]["Enums"]["membership_status"] | null
          updated_at?: string
          user_id?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_staff_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_subscriptions: {
        Row: {
          cancel_at_period_end: boolean | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          id: string
          status: string
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          tier: Database["public"]["Enums"]["subscription_tier"]
          updated_at: string
          venue_id: string
        }
        Insert: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
          venue_id: string
        }
        Update: {
          cancel_at_period_end?: boolean | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          id?: string
          status?: string
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          tier?: Database["public"]["Enums"]["subscription_tier"]
          updated_at?: string
          venue_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "venue_subscriptions_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: true
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venues: {
        Row: {
          activation_state:
            | Database["public"]["Enums"]["venue_activation_state"]
            | null
          address: string | null
          address_line1: string | null
          address_line2: string | null
          allow_follow: boolean | null
          amenities: string[] | null
          banner_url: string | null
          city: string | null
          country: string | null
          cover_focal_point:
            | Database["public"]["Enums"]["cover_focal_point"]
            | null
          cover_image_fit: string
          cover_image_url: string | null
          created_at: string
          cta_primary_label: string | null
          cta_secondary_label: string | null
          description: string | null
          email: string | null
          facebook_url: string | null
          has_player_profile: boolean | null
          hours_of_operation: Json | null
          id: string
          instagram_url: string | null
          is_active: boolean | null
          is_published: boolean | null
          is_searchable: boolean | null
          logo_crop: Json | null
          cover_crop: Json | null
          logo_image_fit: string
          logo_shape: Database["public"]["Enums"]["venue_logo_shape"] | null
          logo_url: string | null
          name: string
          onboarding_completed: boolean | null
          onboarding_step: string | null
          owner_id: string | null
          phone: string | null
          platform_fee_percent: number | null
          primary_color: string | null
          secondary_color: string | null
          accent_color: string | null
          background_color: string | null
          surface_color: string | null
          text_color: string | null
          logo_background_color: string | null
          chat_background_color: string | null
          chat_incoming_color: string | null
          chat_outgoing_color: string | null
          show_pulse_branding: boolean | null
          slug: string | null
          social_facebook: string | null
          social_instagram: string | null
          state: string | null
          status: Database["public"]["Enums"]["venue_status"] | null
          stripe_account_id: string | null
          stripe_charges_enabled: boolean | null
          stripe_onboarding_complete: boolean | null
          stripe_payouts_enabled: boolean | null
          tagline: string | null
          tiktok_url: string | null
          timezone: string | null
          updated_at: string
          venue_type: Database["public"]["Enums"]["venue_type"] | null
          verification_approved_at: string | null
          verification_approved_by: string | null
          verification_notes: string | null
          verification_requested_at: string | null
          visibility: Database["public"]["Enums"]["venue_visibility"] | null
          website: string | null
          website_url: string | null
          welcome_headline: string | null
          welcome_message: string | null
          x_url: string | null
          zip_code: string | null
        }
        Insert: {
          activation_state?:
            | Database["public"]["Enums"]["venue_activation_state"]
            | null
          address?: string | null
          address_line1?: string | null
          address_line2?: string | null
          allow_follow?: boolean | null
          amenities?: string[] | null
          banner_url?: string | null
          city?: string | null
          country?: string | null
          cover_focal_point?:
            | Database["public"]["Enums"]["cover_focal_point"]
            | null
          cover_image_fit?: string
          cover_image_url?: string | null
          created_at?: string
          cta_primary_label?: string | null
          cta_secondary_label?: string | null
          description?: string | null
          email?: string | null
          facebook_url?: string | null
          has_player_profile?: boolean | null
          hours_of_operation?: Json | null
          id?: string
          instagram_url?: string | null
          is_active?: boolean | null
          is_published?: boolean | null
          is_searchable?: boolean | null
          logo_crop?: Json | null
          cover_crop?: Json | null
          logo_image_fit?: string
          logo_shape?: Database["public"]["Enums"]["venue_logo_shape"] | null
          logo_url?: string | null
          name: string
          onboarding_completed?: boolean | null
          onboarding_step?: string | null
          owner_id?: string | null
          phone?: string | null
          platform_fee_percent?: number | null
          primary_color?: string | null
          secondary_color?: string | null
          accent_color?: string | null
          background_color?: string | null
          surface_color?: string | null
          text_color?: string | null
          logo_background_color?: string | null
          chat_background_color?: string | null
          chat_incoming_color?: string | null
          chat_outgoing_color?: string | null
          show_pulse_branding?: boolean | null
          slug?: string | null
          social_facebook?: string | null
          social_instagram?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["venue_status"] | null
          stripe_account_id?: string | null
          stripe_charges_enabled?: boolean | null
          stripe_onboarding_complete?: boolean | null
          stripe_payouts_enabled?: boolean | null
          tagline?: string | null
          tiktok_url?: string | null
          timezone?: string | null
          updated_at?: string
          venue_type?: Database["public"]["Enums"]["venue_type"] | null
          verification_approved_at?: string | null
          verification_approved_by?: string | null
          verification_notes?: string | null
          verification_requested_at?: string | null
          visibility?: Database["public"]["Enums"]["venue_visibility"] | null
          website?: string | null
          website_url?: string | null
          welcome_headline?: string | null
          welcome_message?: string | null
          x_url?: string | null
          zip_code?: string | null
        }
        Update: {
          activation_state?:
            | Database["public"]["Enums"]["venue_activation_state"]
            | null
          address?: string | null
          address_line1?: string | null
          address_line2?: string | null
          allow_follow?: boolean | null
          amenities?: string[] | null
          banner_url?: string | null
          city?: string | null
          country?: string | null
          cover_focal_point?:
            | Database["public"]["Enums"]["cover_focal_point"]
            | null
          cover_image_fit?: string
          cover_image_url?: string | null
          created_at?: string
          cta_primary_label?: string | null
          cta_secondary_label?: string | null
          description?: string | null
          email?: string | null
          facebook_url?: string | null
          has_player_profile?: boolean | null
          hours_of_operation?: Json | null
          id?: string
          instagram_url?: string | null
          is_active?: boolean | null
          is_published?: boolean | null
          is_searchable?: boolean | null
          logo_crop?: Json | null
          cover_crop?: Json | null
          logo_image_fit?: string
          logo_shape?: Database["public"]["Enums"]["venue_logo_shape"] | null
          logo_url?: string | null
          name?: string
          onboarding_completed?: boolean | null
          onboarding_step?: string | null
          owner_id?: string | null
          phone?: string | null
          platform_fee_percent?: number | null
          primary_color?: string | null
          secondary_color?: string | null
          accent_color?: string | null
          background_color?: string | null
          surface_color?: string | null
          text_color?: string | null
          logo_background_color?: string | null
          chat_background_color?: string | null
          chat_incoming_color?: string | null
          chat_outgoing_color?: string | null
          show_pulse_branding?: boolean | null
          slug?: string | null
          social_facebook?: string | null
          social_instagram?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["venue_status"] | null
          stripe_account_id?: string | null
          stripe_charges_enabled?: boolean | null
          stripe_onboarding_complete?: boolean | null
          stripe_payouts_enabled?: boolean | null
          tagline?: string | null
          tiktok_url?: string | null
          timezone?: string | null
          updated_at?: string
          venue_type?: Database["public"]["Enums"]["venue_type"] | null
          verification_approved_at?: string | null
          verification_approved_by?: string | null
          verification_notes?: string | null
          verification_requested_at?: string | null
          visibility?: Database["public"]["Enums"]["venue_visibility"] | null
          website?: string | null
          website_url?: string | null
          welcome_headline?: string | null
          welcome_message?: string | null
          x_url?: string | null
          zip_code?: string | null
        }
        Relationships: []
      }
      waitlist_settings: {
        Row: {
          auto_promote: boolean | null
          charge_on_promotion: boolean | null
          created_at: string | null
          event_id: string
          id: string
          notify_on_promotion: boolean | null
          promotion_window_hours: number | null
          updated_at: string | null
        }
        Insert: {
          auto_promote?: boolean | null
          charge_on_promotion?: boolean | null
          created_at?: string | null
          event_id: string
          id?: string
          notify_on_promotion?: boolean | null
          promotion_window_hours?: number | null
          updated_at?: string | null
        }
        Update: {
          auto_promote?: boolean | null
          charge_on_promotion?: boolean | null
          created_at?: string | null
          event_id?: string
          id?: string
          notify_on_promotion?: boolean | null
          promotion_window_hours?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "unified_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "waitlist_settings_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: true
            referencedRelation: "v_browse_events"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      profiles_public: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          current_rating: number | null
          display_name: string | null
          first_name: string | null
          full_name: string | null
          gender: string | null
          handedness: string | null
          handle: string | null
          id: string | null
          last_name: string | null
          losses: number | null
          paddle_brand: string | null
          paddle_model: string | null
          play_side: string | null
          total_matches: number | null
          wins: number | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          current_rating?: number | null
          display_name?: string | null
          first_name?: string | null
          full_name?: string | null
          gender?: string | null
          handedness?: string | null
          handle?: string | null
          id?: string | null
          last_name?: string | null
          losses?: number | null
          paddle_brand?: string | null
          paddle_model?: string | null
          play_side?: string | null
          total_matches?: number | null
          wins?: number | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          current_rating?: number | null
          display_name?: string | null
          first_name?: string | null
          full_name?: string | null
          gender?: string | null
          handedness?: string | null
          handle?: string | null
          id?: string | null
          last_name?: string | null
          losses?: number | null
          paddle_brand?: string | null
          paddle_model?: string | null
          play_side?: string | null
          total_matches?: number | null
          wins?: number | null
        }
        Relationships: []
      }
      round_robin_schedule_counted: {
        Row: {
          a1_guest_id: string | null
          a1_player_id: string | null
          a2_guest_id: string | null
          a2_player_id: string | null
          abandoned: boolean | null
          abandoned_at: string | null
          abandoned_reason: string | null
          b1_guest_id: string | null
          b1_player_id: string | null
          b2_guest_id: string | null
          b2_player_id: string | null
          court_no: number | null
          created_at: string | null
          event_id: string | null
          id: string | null
          is_bye: boolean | null
          locked_at: string | null
          match_id: string | null
          original_schedule_id: string | null
          round_no: number | null
          superseded_by_schedule_id: string | null
          supersedes_schedule_id: string | null
          team1_score: number | null
          team2_score: number | null
          voided_at: string | null
          voided_reason: string | null
        }
        Insert: {
          a1_guest_id?: string | null
          a1_player_id?: string | null
          a2_guest_id?: string | null
          a2_player_id?: string | null
          abandoned?: boolean | null
          abandoned_at?: string | null
          abandoned_reason?: string | null
          b1_guest_id?: string | null
          b1_player_id?: string | null
          b2_guest_id?: string | null
          b2_player_id?: string | null
          court_no?: number | null
          created_at?: string | null
          event_id?: string | null
          id?: string | null
          is_bye?: boolean | null
          locked_at?: string | null
          match_id?: string | null
          original_schedule_id?: string | null
          round_no?: number | null
          superseded_by_schedule_id?: string | null
          supersedes_schedule_id?: string | null
          team1_score?: number | null
          team2_score?: number | null
          voided_at?: string | null
          voided_reason?: string | null
        }
        Update: {
          a1_guest_id?: string | null
          a1_player_id?: string | null
          a2_guest_id?: string | null
          a2_player_id?: string | null
          abandoned?: boolean | null
          abandoned_at?: string | null
          abandoned_reason?: string | null
          b1_guest_id?: string | null
          b1_player_id?: string | null
          b2_guest_id?: string | null
          b2_player_id?: string | null
          court_no?: number | null
          created_at?: string | null
          event_id?: string | null
          id?: string | null
          is_bye?: boolean | null
          locked_at?: string | null
          match_id?: string | null
          original_schedule_id?: string | null
          round_no?: number | null
          superseded_by_schedule_id?: string | null
          supersedes_schedule_id?: string | null
          team1_score?: number | null
          team2_score?: number | null
          voided_at?: string | null
          voided_reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "round_robin_schedule_a1_guest_id_fkey"
            columns: ["a1_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a1_player_id_fkey"
            columns: ["a1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a1_player_id_fkey"
            columns: ["a1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a2_guest_id_fkey"
            columns: ["a2_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a2_player_id_fkey"
            columns: ["a2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_a2_player_id_fkey"
            columns: ["a2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b1_guest_id_fkey"
            columns: ["b1_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b1_player_id_fkey"
            columns: ["b1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b1_player_id_fkey"
            columns: ["b1_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b2_guest_id_fkey"
            columns: ["b2_guest_id"]
            isOneToOne: false
            referencedRelation: "guest_players"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b2_player_id_fkey"
            columns: ["b2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_b2_player_id_fkey"
            columns: ["b2_player_id"]
            isOneToOne: false
            referencedRelation: "profiles_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "round_robin_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_match_id_fkey"
            columns: ["match_id"]
            isOneToOne: false
            referencedRelation: "matches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_original_schedule_id_fkey"
            columns: ["original_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_original_schedule_id_fkey"
            columns: ["original_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule_counted"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_superseded_by_schedule_id_fkey"
            columns: ["superseded_by_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_superseded_by_schedule_id_fkey"
            columns: ["superseded_by_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule_counted"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_supersedes_schedule_id_fkey"
            columns: ["supersedes_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_robin_schedule_supersedes_schedule_id_fkey"
            columns: ["supersedes_schedule_id"]
            isOneToOne: false
            referencedRelation: "round_robin_schedule_counted"
            referencedColumns: ["id"]
          },
        ]
      }
      v_browse_events: {
        Row: {
          confirmed_count: number | null
          court_id: string | null
          created_at: string | null
          current_participants: number | null
          description: string | null
          display_location: string | null
          end_time: string | null
          event_type: string | null
          host_court_id: string | null
          host_group_id: string | null
          host_name: string | null
          host_type: string | null
          host_user_id: string | null
          host_venue_id: string | null
          id: string | null
          is_published: boolean | null
          location_address: string | null
          location_name: string | null
          location_type: string | null
          max_participants: number | null
          price: number | null
          price_label: string | null
          rating_eligible: boolean | null
          skill_level: string | null
          start_time: string | null
          status: string | null
          timezone: string | null
          title: string | null
          venue_id: string | null
          visibility: string | null
          waitlist_count: number | null
          waitlist_enabled: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "unified_events_court_id_fkey"
            columns: ["court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_host_court_id_fkey"
            columns: ["host_court_id"]
            isOneToOne: false
            referencedRelation: "courts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_host_group_id_fkey"
            columns: ["host_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_host_venue_id_fkey"
            columns: ["host_venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unified_events_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_coaches_public: {
        Row: {
          avatar_url: string | null
          bio: string | null
          created_at: string | null
          hourly_rate: number | null
          id: string | null
          is_active: boolean | null
          name: string | null
          specialties: string[] | null
          updated_at: string | null
          user_id: string | null
          venue_id: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          hourly_rate?: number | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          specialties?: string[] | null
          updated_at?: string | null
          user_id?: string | null
          venue_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          created_at?: string | null
          hourly_rate?: number | null
          id?: string | null
          is_active?: boolean | null
          name?: string | null
          specialties?: string[] | null
          updated_at?: string | null
          user_id?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_coaches_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
      venue_staff_public: {
        Row: {
          role: Database["public"]["Enums"]["venue_role"] | null
          user_id: string | null
          venue_id: string | null
        }
        Insert: {
          role?: Database["public"]["Enums"]["venue_role"] | null
          user_id?: string | null
          venue_id?: string | null
        }
        Update: {
          role?: Database["public"]["Enums"]["venue_role"] | null
          user_id?: string | null
          venue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "venue_staff_venue_id_fkey"
            columns: ["venue_id"]
            isOneToOne: false
            referencedRelation: "venues"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      patch_group_settings: { Args: { p_group_id: string; p_patch: Json }; Returns: Json }

      discover_communities: { Args: { p_search?: string; p_city?: string; p_state?: string; p_offset?: number }; Returns: Json }
      mark_community_read: { Args: { p_group_id: string }; Returns: string }

      get_venue_program_roster: {
        Args: { p_event_id: string }
        Returns: { name: string }[]
      }
      create_venue_program: {
        Args: { p_group: string; p_venue: string; p_events: Json; p_court_ids: string[] }
        Returns: Database['public']['Tables']['group_events']['Row'][]
      }
      queue_venue_address_check: { Args: { p_venue_id: string }; Returns: undefined }
      get_venue_address_setup: { Args: { p_venue_id: string }; Returns: Json }
      check_venue_address: { Args: { p_venue_id: string; p_slug: string }; Returns: Json }
      request_venue_address: { Args: { p_venue_id: string; p_slug: string }; Returns: Json }
      list_venue_address_requests: { Args: Record<PropertyKey, never>; Returns: Json[] }
      get_public_community: {
        Args: { p_group_id?: string | null; p_venue_slug?: string | null }
        Returns: Json
      }
      get_public_community_programs: {
        Args: { p_group_id: string; p_offset?: number }
        Returns: Json[]
      }
      list_public_communities: {
        Args: { p_search?: string; p_offset?: number }
        Returns: Json[]
      }
      edit_group_message: { Args: { p_message_id: string; p_content: string }; Returns: undefined }
      ensure_my_player_profile: { Args: Record<PropertyKey, never>; Returns: undefined }
      pulse_mfa_status: { Args: Record<PropertyKey, never>; Returns: Json }
      pulse_has_required_mfa: { Args: Record<PropertyKey, never>; Returns: boolean }
      pulse_issue_mfa_email: { Args: { p_user_id: string; p_session_id: string; p_challenge_id: string; p_code_hash: string; p_purpose: string }; Returns: Json }
      pulse_verify_mfa_email: { Args: { p_user_id: string; p_session_id: string; p_challenge_id: string; p_code_hash: string }; Returns: Json }
      pulse_cancel_mfa_email: { Args: { p_challenge_id: string }; Returns: undefined }
      admin_score_ladder_batch: {
        Args: { p_batch_id: string; p_scores: Json }
        Returns: number
      }
      apply_guest_link: {
        Args: { _guest_id: string; _user_id: string }
        Returns: undefined
      }
      apply_match_rating_incremental: {
        Args: { p_match_id: string }
        Returns: undefined
      }
      apply_skill_scoring_snapshot: {
        Args: { p_attempt_id: string; p_snapshot: Json }
        Returns: undefined
      }
      approve_guest_claim: { Args: { _invite_id: string }; Returns: Json }
      are_friends: { Args: { _a: string; _b: string }; Returns: boolean }
      assign_players_to_courts: {
        Args: { p_session_id: string }
        Returns: undefined
      }
      browse_league_invitations: {
        Args: never
        Returns: {
          id: string
          name: string
          description: string | null
          location: string | null
          league_type: string
          branding: Json | null
          invite_code: string | null
          registration_open: boolean
        }[]
      }
      bulk_add_league_members: {
        Args: {
          p_division_id?: string
          p_dry_run?: boolean
          p_emails?: string[]
          p_league_id: string
          p_season_id?: string
        }
        Returns: Json
      }
      calculate_pulse_rating_change:
        | {
            Args: {
              p_match_type?: string
              p_opponent_score: number
              p_opponent1_rating: number
              p_opponent2_rating: number
              p_partner_rating: number
              p_player_matches?: number
              p_player_rating: number
              p_team_score: number
              p_won: boolean
            }
            Returns: number
          }
        | {
            Args: {
              p_k_multiplier?: number
              p_match_type?: string
              p_opponent_score: number
              p_opponent1_rating: number
              p_opponent2_rating: number
              p_partner_rating: number
              p_player_matches?: number
              p_player_rating: number
              p_team_score: number
              p_won: boolean
            }
            Returns: number
          }
      calculate_rating_change: {
        Args: {
          opponent1_rating: number
          opponent2_rating: number
          partner_rating: number
          player_rating: number
          won: boolean
        }
        Returns: number
      }
      calculate_win_probability: {
        Args: {
          opponent1_rating: number
          opponent2_rating: number
          partner_rating: number
          player_rating: number
        }
        Returns: number
      }
      can_manage_round_robin: {
        Args: { p_event: string; p_user?: string }
        Returns: boolean
      }
      can_manage_tournament_division: {
        Args: { _division_id: string }
        Returns: boolean
      }
      can_view_player_skill: { Args: { p_player_id: string }; Returns: boolean }
      cancel_ladder_sub_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      cast_group_poll_vote: {
        Args: { p_option_idx: number; p_post_id: string }
        Returns: number
      }
      check_and_award_badges: {
        Args: { player_id_param: string }
        Returns: undefined
      }
      claim_guest_profile: { Args: { _token: string }; Returns: Json }
      cleanup_completed_match: {
        Args: { match_ticket_id: string }
        Returns: undefined
      }
      cleanup_expired_mfa_codes: { Args: never; Returns: undefined }
      cleanup_rpc_rate_limit_log: { Args: never; Returns: undefined }
      clear_all_match_history: { Args: never; Returns: undefined }
      clear_all_match_history_authenticated: { Args: never; Returns: undefined }
      create_league: {
        Args: {
          p_description?: string
          p_league_type?: string
          p_location?: string
          p_name: string
        }
        Returns: string
      }
      create_notification: {
        Args: {
          p_actor_id?: string
          p_category: string
          p_expires_at?: string
          p_link?: string
          p_message: string
          p_metadata?: Json
          p_notification_type: string
          p_priority?: string
          p_title: string
          p_user_id: string
        }
        Returns: string
      }
      create_venue_community: {
        Args: {
          p_city?: string
          p_description?: string
          p_join_method?: Database["public"]["Enums"]["group_join_method"]
          p_name: string
          p_state?: string
          p_venue_type?: Database["public"]["Enums"]["venue_type"]
          p_visibility?: Database["public"]["Enums"]["group_visibility"]
        }
        Returns: Json
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      delete_old_court_posts: { Args: never; Returns: undefined }
      delete_round_robin_event: {
        Args: { p_event_id: string }
        Returns: undefined
      }
      discover_players_nearby: {
        Args: { _limit?: number; _radius_km?: number }
        Returns: {
          avatar_url: string
          current_rating: number
          display_name: string
          distance_km: number
          full_name: string
          handle: string
          id: string
          location_name: string
          reason: string
        }[]
      }
      dismiss_friend_suggestion: {
        Args: { target_user_id: string }
        Returns: undefined
      }
      dispute_league_match: {
        Args: { p_match_id: string; p_reason?: string }
        Returns: undefined
      }
      enforce_rpc_rate_limit: {
        Args: {
          p_action: string
          p_max_attempts: number
          p_window_seconds: number
        }
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      enqueue_notification: {
        Args: {
          p_actor_id?: string
          p_category: string
          p_link?: string
          p_message: string
          p_metadata?: Json
          p_title: string
          p_type: string
          p_user_id: string
        }
        Returns: undefined
      }
      export_user_data: { Args: never; Returns: Json }
      finalize_stale_pending_matches: {
        Args: never
        Returns: {
          match_id: string
          new_status: string
        }[]
      }
      find_group_by_invite_code: {
        Args: { p_code: string }
        Returns: {
          cover_url: string
          description: string
          icon_url: string
          id: string
            is_expired: boolean
          join_method: string
          member_count: number
          name: string
          type: string
          visibility: string
        }[]
      }
      find_league_by_invite_code: {
        Args: { p_code: string }
        Returns: {
          description: string
          guests_allowed: boolean
          id: string
          league_type: string
          location: string
          name: string
          registration_closes_at: string
          registration_open: boolean
          visibility: string
        }[]
      }
      forfeit_league_match: {
        Args: {
          p_match_id: string
          p_reason?: string
          p_winner_team_id?: string
        }
        Returns: undefined
      }
      freeze_week_ratings: {
        Args: { target_week_start: string }
        Returns: undefined
      }
      generate_group_invite_code: { Args: never; Returns: string }
      generate_league_invite_code: { Args: never; Returns: string }
      generate_rr_invite_code: { Args: never; Returns: string }
      generate_unique_handle: { Args: { base_name: string }; Returns: string }
      get_claim_invite: {
        Args: { _token: string }
        Returns: {
          expires_at: string
          guest_display_name: string
          guest_player_id: string
          invite_id: string
          invited_email: string
          is_linked: boolean
          requires_approval: boolean
          status: string
        }[]
      }
      get_emergency_contact: {
        Args: { profile_id: string }
        Returns: {
          contact_name: string
          contact_phone: string
        }[]
      }
      get_league_creation_capacity: {
        Args: { p_user_id?: string }
        Returns: {
          is_admin: boolean
          max_leagues: number
          owned: number
          remaining: number
        }[]
      }
      get_league_season_aggregates: {
        Args: { p_league_id: string }
        Returns: {
          awaiting_confirm: number
          disputed: number
          forfeits: number
          matches: number
          members: number
          pending: number
          season_id: string
          verified: number
        }[]
      }
      get_league_skill_cards: {
        Args: { p_league_id: string }
        Returns: {
          confidence: number
          player_id: string
          preferred_side: string
          primary_style: string
          provisional_status: boolean
          review_recommended: boolean
          secondary_style: string
          self_assessed_at: string
          self_assessed_band: string
          self_assessed_level: number
        }[]
      }
      get_my_leagues_with_context: {
        Args: never
        Returns: {
          league_community_id: string
          league_created_at: string
          league_created_by: string
          league_description: string
          league_guests_allowed: boolean
          league_id: string
          league_league_type: string
          league_location: string
          league_name: string
          league_rating_eligible: boolean
          league_skill_max: number
          league_skill_min: number
          league_status: string
          league_updated_at: string
          league_visibility: string
          membership_created_at: string
          membership_id: string
          membership_joined_at: string
          membership_league_id: string
          membership_role: string
          membership_season_id: string
          membership_status: string
          membership_updated_at: string
          membership_user_id: string
          season_created_at: string
          season_end_date: string
          season_id: string
          season_league_id: string
          season_name: string
          season_registration_deadline: string
          season_start_date: string
          season_status: string
          season_updated_at: string
        }[]
      }
      get_my_upcoming_league_matches: {
        Args: { p_limit?: number }
        Returns: {
          league_branding: Json
          has_match_time: boolean
          session_date: string
          session_start_time: string
          court_number: number
          league_id: string
          league_name: string
          league_type: string
          location: string
          match_id: string
          scheduled_time: string
          season_id: string
          season_name: string
          status: string
          team_a_id: string
          team_a_name: string
          team_b_id: string
          team_b_name: string
        }[]
      }
      manage_circle_invite: {
        Args: { p_action: string; p_group_id: string }
        Returns: Json
      }
      visit_circle_invite: {
        Args: { p_join: boolean; p_token: string }
        Returns: Json
      }
      create_friend_circle: {
        Args: { p_name: string; p_friend_ids: string[] }
        Returns: string
      }
      add_circle_friends: {
        Args: { p_group_id: string; p_friend_ids: string[] }
        Returns: undefined
      }
      leave_friend_circle: {
        Args: { p_group_id: string }
        Returns: undefined
      }
      get_or_create_dm_conversation: {
        Args: { other_user_id: string }
        Returns: string
      }
      get_own_email: { Args: never; Returns: string }
      get_own_private_fields: {
        Args: { profile_id: string }
        Returns: {
          accessibility_needs: string
          partner_preferences: string
        }[]
      }
      get_partner_id: {
        Args: { match_id_param: string; player_id_param: string }
        Returns: string
      }
      get_player_recent_matches: {
        Args: { _limit?: number; _player_id: string }
        Returns: {
          court_name: string
          match_date: string
          match_id: string
          participants: Json
          player_team: number
          rating_change: number
          source: string
          status: string
          team1_score: number
          team2_score: number
          verified_count: number
        }[]
      }
      get_player_skill_card: {
        Args: { p_league_id?: string; p_player_id: string }
        Returns: {
          card: Json
          confidence_label: string
          confidence_score: number
          handedness: string
          latest_review_status: string
          lower_bound: number
          player_id: string
          preferred_side: string
          primary_style: string
          provisional_status: boolean
          review_recommended: boolean
          secondary_style: string
          self_assessed_at: string
          self_assessed_band: string
          self_assessed_level: number
          upper_bound: number
        }[]
      }
      get_profile_email: { Args: { profile_id: string }; Returns: string }
      get_user_venues: {
        Args: { _user_id: string }
        Returns: {
          role: Database["public"]["Enums"]["venue_role"]
          venue_id: string
          venue_name: string
        }[]
      }
      get_venue_follower_count: {
        Args: { p_venue_id: string }
        Returns: number
      }
      get_week_start: { Args: { match_date: string }; Returns: string }
      has_group_role: {
        Args: {
          _group_id: string
          _role: Database["public"]["Enums"]["group_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_venue_access: {
        Args: { _user_id: string; _venue_id: string }
        Returns: boolean
      }
      has_venue_role: {
        Args: {
          _role: Database["public"]["Enums"]["venue_role"]
          _user_id: string
          _venue_id: string
        }
        Returns: boolean
      }
      has_venue_tournament_role: {
        Args: { _user_id: string; _venue_id: string }
        Returns: boolean
      }
      increment_league_slots: {
        Args: { p_delta: number; p_user_id: string }
        Returns: number
      }
      insert_mfa_code: {
        Args: {
          p_code: string
          p_expires_at: string
          p_method: string
          p_user_id: string
        }
        Returns: string
      }
      is_blocked_between: { Args: { _a: string; _b: string }; Returns: boolean }
      is_conversation_participant: {
        Args: { _conversation_id: string; _user_id: string }
        Returns: boolean
      }
      is_event_participant: {
        Args: { _event_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_admin: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_group_channel_enabled: {
        Args: { p_channel: string; p_group_id: string; p_user_id: string }
        Returns: boolean
      }
      is_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_league_admin: {
        Args: { p_league_id: string; p_user_id?: string }
        Returns: boolean
      }
      is_valid_push_dispatch_secret: {
        Args: { p_secret: string }
        Returns: boolean
      }
      join_group_by_code: { Args: { p_code: string }; Returns: Json }
      join_league_by_code: {
        Args: { p_code: string; p_expected_league_id?: string }
        Returns: string
      }
      join_round_robin_by_code: {
        Args: { p_code: string }
        Returns: {
          event_id: string
          message: string
          registration_status: string
        }[]
      }
      get_round_robin_entry: {
        Args: { p_event_id: string; p_invite_code?: string }
        Returns: Json
      }
      join_round_robin_event: {
        Args: { p_event_id: string; p_invite_code?: string }
        Returns: Json
      }
      ladder_finalize_batch: {
        Args: { p_batch_id: string; p_plan: Json }
        Returns: Json
      }
      ladder_generate_batch: {
        Args: { p_plan: Json; p_season_id: string; p_start_snapshot_id: string }
        Returns: Json
      }
      ladder_generate_first_batch: {
        Args: { p_plan: Json; p_season_id: string }
        Returns: Json
      }
      ladder_reopen_batch: {
        Args: { p_batch_id: string; p_force?: boolean }
        Returns: Json
      }
      ladder_replace_player: {
        Args: {
          p_in_user_id: string
          p_out_user_id: string
          p_season_id: string
        }
        Returns: Json
      }
      league_match_participant_user_ids: {
        Args: { p_exclude_user?: string; p_match_id: string }
        Returns: {
          user_id: string
        }[]
      }
      log_admin_action: {
        Args: {
          p_action: string
          p_details?: Json
          p_resource_id?: string
          p_resource_type: string
        }
        Returns: string
      }
      log_league_action: {
        Args: {
          p_action: string
          p_entity_id: string
          p_entity_type: string
          p_league_id: string
          p_new_value?: Json
          p_old_value?: Json
          p_season_id: string
        }
        Returns: string
      }
      lookup_player_by_handle: {
        Args: { _handle: string }
        Returns: {
          avatar_url: string
          current_rating: number
          display_name: string
          full_name: string
          handle: string
          id: string
        }[]
      }
      manage_venue_staff: {
        Args: {
          p_action: string
          p_role?: Database["public"]["Enums"]["venue_role"]
          p_user_id: string
          p_venue_id: string
        }
        Returns: Json
      }
      archive_guest_player: {
        Args: { _guest_id: string; _archived: boolean }
        Returns: Json
      }
      create_guest_claim_invite: {
        Args: { _guest_id: string; _email: string | null; _request_id: string }
        Returns: Json
      }
      revoke_guest_claim_invite: {
        Args: { _invite_id: string }
        Returns: Json
      }
      my_round_robin_registrations: {
        Args: { _include_inactive?: boolean }
        Returns: { event_id: string }[]
      }
      merge_guest_players: {
        Args: { _keep_id: string; _remove_id: string }
        Returns: Json
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      normalize_invite_code: { Args: { p_code: string }; Returns: string }
      notif_actor_name: { Args: { p_user_id: string }; Returns: string }
      notif_preview: { Args: { p_text: string }; Returns: string }
      nudge_match_opponents: {
        Args: { p_match_id: string }
        Returns: {
          notified_user_id: string
        }[]
      }
      placement_forces_full_recalc: {
        Args: { p_match_id: string }
        Returns: boolean
      }
      player_can_view_league: {
        Args: { p_league_id: string }
        Returns: boolean
      }
      player_is_in_ladder_group: {
        Args: { p_group_id: string }
        Returns: boolean
      }
      player_is_in_league_match: {
        Args: { p_match_id: string }
        Returns: boolean
      }
      player_is_on_team: { Args: { p_team_id: string }; Returns: boolean }
      preview_round_robin_by_code: {
        Args: { p_code: string }
        Returns: {
          already_joined: boolean
          current_players: number
          event_date: string
          event_id: string
          event_name: string
          event_start_time: string
          event_status: Database["public"]["Enums"]["round_robin_status"]
          max_players: number
          num_courts: number
          num_rounds: number
          organizer_avatar_url: string
          organizer_name: string
          registration_deadline: string
        }[]
      }
      promote_from_waitlist: { Args: { p_event_id: string }; Returns: string }
      promote_group_event_waitlist: {
        Args: { p_event_id: string }
        Returns: number
      }
      pulse_participant_reliability: {
        Args: { p_count: number }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recalculate_all_player_stats: { Args: never; Returns: undefined }
      recalculate_all_ratings: { Args: never; Returns: undefined }
      recalculate_all_ratings_authenticated: { Args: never; Returns: undefined }
      recalculate_player_stats: {
        Args: { p_player_id: string }
        Returns: undefined
      }
      recent_play_partners: {
        Args: { _limit?: number }
        Returns: {
          avatar_url: string
          current_rating: number
          display_name: string
          full_name: string
          handle: string
          id: string
          last_played_at: string
          reason: string
        }[]
      }
      confirm_pending_match_score: {
        Args: {
          p_match_id: string
          p_player_id: string
          p_team: number
          p_team1_score: number
          p_team2_score: number
        }
        Returns: string
      }
      register_free_play_event: {
        Args: { p_event_id: string; p_user_id: string; p_waitlist: boolean }
        Returns: string
      }
      record_casual_match: {
        Args: {
          p_format: string
          p_location: string | null
          p_match_date: string
          p_rating_eligible: boolean
          p_slots: Json
          p_team1_score: number
          p_team2_score: number
        }
        Returns: string
      }
      record_ladder_tiebreak: {
        Args: { p_group_id: string; p_ordered_ids: string[] }
        Returns: Json
      }
      record_skill_review: {
        Args: {
          p_attempt_id?: string
          p_league_id: string
          p_note?: string
          p_player_id: string
          p_review_status: string
        }
        Returns: string
      }
      regenerate_group_invite_code: {
        Args: { p_group_id: string; p_ttl_hours?: number }
        Returns: Json
      }
      request_ladder_sub: {
        Args: { p_note?: string; p_season_id: string; p_session_id: string }
        Returns: Json
      }
      resolve_ladder_sub_request: {
        Args: {
          p_assigned_sub_id?: string
          p_note?: string
          p_request_id: string
          p_resolution: string
        }
        Returns: Json
      }
      resolve_league_match_dispute: {
        Args: {
          p_match_id: string
          p_note?: string
          p_team_a_score: number
          p_team_b_score: number
        }
        Returns: undefined
      }
      resolved_profile_name: { Args: { p_user_id: string }; Returns: string }
      rr_withdraw_registration: {
        Args: { p_event_id: string; p_expected_registration: string }
        Returns: boolean
      }
      rr_start_event: {
        Args: { p_event_id: string; p_expected_version: number }
        Returns: Json
      }
      rr_update_event_settings: {
        Args: { p_event_id: string; p_expected_version: number; p_updates: Json }
        Returns: boolean
      }
      rr_remove_match_result: {
        Args: { p_schedule_id: string; p_expected_version: number; p_action: string; p_expected_match_id: string | null; p_expected_team1_score: number | null; p_expected_team2_score: number | null }
        Returns: boolean
      }
      rr_complete_event: {
        Args: { p_event_id: string; p_expected_version: number; p_expected_unscored: number }
        Returns: Json
      }
      rr_save_match_score: {
        Args: {
          p_schedule_id: string
          p_team1_score: number
          p_team2_score: number
          p_expected_schedule_version: number
          p_expected_match_id: string | null
          p_expected_team1_score: number | null
          p_expected_team2_score: number | null
        }
        Returns: string
      }
      rr_close_round: {
        Args: { p_event_id: string; p_expected_round: number }
        Returns: number
      }
      rr_kiosk_participants: {
        Args: { _event_id: string }
        Returns: {
          active: boolean
          is_guest: boolean
          name: string
          participant_id: string
        }[]
      }
      rr_kiosk_participant_names: {
        Args: { _event_id: string }
        Returns: {
          is_guest: boolean
          name: string
          participant_id: string
        }[]
      }
      rr_manage_participant: {
        Args: {
          p_action: string
          p_active_match_resolution?: Json
          p_event_id: string
          p_expected_version?: number
          p_plan?: Json
          p_plan_hash?: string
          p_player_id: string
          p_preview_only?: boolean
          p_reason?: string
          p_regen_mode?: string
          p_request_id: string
          p_substitute?: Json
        }
        Returns: Json
      }
      rr_edit_schedule: {
        Args: {
          p_action: string
          p_event_id: string
          p_expected_version: number
          p_match_id: string
          p_new_court_no?: number | null
          p_reason?: string | null
          p_request_id: string
          p_second_match_id?: string | null
        }
        Returns: Json
      }
      rr_plan_participant_change: {
        Args: {
          p_action: string
          p_event_id: string
          p_participant_id: string
          p_substitute_id: string
        }
        Returns: Json
      }
      rr_substitute_round: {
        Args: {
          p_event_id: string
          p_expected_version: number
          p_original_roster_id: string
          p_reason?: string | null
          p_replacement_guest_id?: string | null
          p_replacement_player_id?: string | null
          p_request_id: string
          p_round_no: number
        }
        Returns: Json
      }
      schedule_ladder_week: {
        Args: {
          p_capacity?: number
          p_court_count?: number
          p_end_time?: string
          p_league_id: string
          p_location?: string
          p_scheduled_date?: string
          p_season_id: string
          p_start_time?: string
          p_week_number: number
        }
        Returns: Json
      }
      search_connectable_users: {
        Args: { _query: string }
        Returns: {
          avatar_url: string
          current_rating: number
          display_name: string
          full_name: string
          handle: string
          id: string
          reason: string
        }[]
      }
      send_friend_request: { Args: { p_friend_id: string }; Returns: string }
      block_player: { Args: { p_user_id: string; p_reason?: string }; Returns: undefined }
      set_group_event_rsvp: {
        Args: { p_event_id: string; p_status: string }
        Returns: string
      }
      set_group_message_pin: {
        Args: { p_message_id: string; p_pinned: boolean }
        Returns: undefined
      }
      set_group_notification_pref: {
        Args: { p_channel: string; p_enabled: boolean; p_group_id: string }
        Returns: undefined
      }
      set_ladder_week_sitout: {
        Args: {
          p_note?: string
          p_player_id: string
          p_season_id: string
          p_sitting: boolean
          p_week_number: number
        }
        Returns: Json
      }
      slugify_name: { Args: { input: string }; Returns: string }
      apply_league_match_review: {
        Args: {
          p_action: string
          p_expected_updated_at: string
          p_match_id: string
          p_reason?: string | null
          p_team_a_score?: number | null
          p_team_b_score?: number | null
          p_winner_team_id?: string | null
        }
        Returns: boolean
      }
      submit_league_match_score: {
        Args: {
          p_match_id: string
          p_team_a_score: number
          p_team_b_score: number
        }
        Returns: undefined
      }
      submit_rr_match_score: {
        Args: {
          p_schedule_id: string
          p_expected_schedule_version?: number
          p_team1_score: number
          p_team2_score: number
        }
        Returns: string
      }
      suggest_friends: {
        Args: never
        Returns: {
          avatar_url: string
          current_rating: number
          display_name: string
          full_name: string
          handle: string
          id: string
          reason: string
          weight: number
        }[]
      }
      swap_league_match_player: {
        Args: {
          p_match_id: string
          p_new_player_id: string
          p_note?: string
          p_slot: string
        }
        Returns: undefined
      }
      swap_league_week_player:
        | {
            Args: {
              p_in_player_id: string
              p_league_id: string
              p_note?: string
              p_out_player_id: string
              p_season_id: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_batch_id?: string
              p_in_player_id: string
              p_league_id: string
              p_note?: string
              p_out_player_id: string
              p_season_id: string
            }
            Returns: Json
          }
      sync_league_season_statuses: {
        Args: { p_league_id: string }
        Returns: Json
      }
      toggle_group_message_reaction: {
        Args: { p_emoji: string; p_message_id: string }
        Returns: boolean
      }
      transfer_group_ownership: {
        Args: { p_group_id: string; p_new_owner_id: string }
        Returns: Json
      }
      unschedule_ladder_week: {
        Args: { p_season_id: string; p_week_number: number }
        Returns: Json
      }
      user_created_match: {
        Args: { match_id_param: string; user_id_param: string }
        Returns: boolean
      }
      user_in_match: {
        Args: { match_id_param: string; user_id_param: string }
        Returns: boolean
      }
      verify_and_use_mfa_code: {
        Args: { p_code: string; p_method: string; p_user_id: string }
        Returns: boolean
      }
      verify_league_match: { Args: { p_match_id: string }; Returns: undefined }
      verify_match: {
        Args: { p_match_id: string }
        Returns: {
          count_for_rating: boolean | null
          court_id: string | null
          court_no: number | null
          created_at: string | null
          created_by: string
          event_court_number: number | null
          event_id: string | null
          id: string
          match_date: string
          match_format: string | null
          match_type: string | null
          other_location: string | null
          rating_eligible: boolean | null
          round_no: number | null
          round_number: string | null
          source: string | null
          status: string | null
          team1_score: number
          team2_score: number
          updated_at: string | null
          verification_status: string | null
          verified_by: string[] | null
          void_reason: string | null
          voided: boolean | null
          voided_at: string | null
          voided_by: string | null
          week_start: string | null
        }
        SetofOptions: {
          from: "*"
          to: "matches"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      void_round_robin_event: {
        Args: { p_event_id: string; p_reason?: string }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
      court_location_type: "indoor" | "outdoor" | "mixed"
      court_surface_type: "hard" | "wood" | "sport_court" | "clay" | "other"
      cover_focal_point: "top" | "center"
      division_status: "draft" | "active" | "completed"
      group_join_method: "open" | "request_to_join" | "invite_only"
      group_role: "owner" | "moderator" | "member"
      group_type:
        | "crew"
        | "league"
        | "open_play"
        | "venue_official"
        | "tournament"
        | "club"
      group_visibility: "public" | "unlisted" | "private"
      match_source:
        | "manual"
        | "round_robin"
        | "tournament"
        | "league"
        | "import"
      membership_status: "active" | "invited" | "pending"
      payment_status: "unpaid" | "paid" | "refunded"
      player_state: "onboarding" | "active" | "inactive"
      rating_type: "ladder" | "league" | "playoffs" | "casual"
      registration_status: "pending" | "confirmed" | "waitlisted" | "cancelled"
      round_robin_status: "draft" | "live" | "completed" | "voided"
      rr_participant_status:
        | "active"
        | "withdrawn"
        | "injured"
        | "removed"
        | "replaced"
      subscription_tier: "free" | "plus" | "pro" | "enterprise"
      tournament_status:
        | "draft"
        | "upcoming"
        | "live"
        | "completed"
        | "cancelled"
      tournament_visibility: "public" | "unlisted" | "private"
      venue_activation_state:
        | "claimed"
        | "pending_verification"
        | "pending"
        | "active"
        | "suspended"
      venue_logo_shape: "circle" | "square"
      venue_role: "owner" | "manager" | "staff" | "organizer"
      venue_status: "draft" | "published"
      venue_type:
        | "recreation_center"
        | "private_club"
        | "public_courts"
        | "tournament_organizer"
        | "other"
      venue_visibility: "public" | "unlisted"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      court_location_type: ["indoor", "outdoor", "mixed"],
      court_surface_type: ["hard", "wood", "sport_court", "clay", "other"],
      cover_focal_point: ["top", "center"],
      division_status: ["draft", "active", "completed"],
      group_join_method: ["open", "request_to_join", "invite_only"],
      group_role: ["owner", "moderator", "member"],
      group_type: [
        "crew",
        "league",
        "open_play",
        "venue_official",
        "tournament",
        "club",
      ],
      group_visibility: ["public", "unlisted", "private"],
      match_source: ["manual", "round_robin", "tournament", "league", "import"],
      membership_status: ["active", "invited", "pending"],
      payment_status: ["unpaid", "paid", "refunded"],
      player_state: ["onboarding", "active", "inactive"],
      rating_type: ["ladder", "league", "playoffs", "casual"],
      registration_status: ["pending", "confirmed", "waitlisted", "cancelled"],
      round_robin_status: ["draft", "live", "completed", "voided"],
      rr_participant_status: [
        "active",
        "withdrawn",
        "injured",
        "removed",
        "replaced",
      ],
      subscription_tier: ["free", "plus", "pro", "enterprise"],
      tournament_status: [
        "draft",
        "upcoming",
        "live",
        "completed",
        "cancelled",
      ],
      tournament_visibility: ["public", "unlisted", "private"],
      venue_activation_state: [
        "claimed",
        "pending_verification",
        "pending",
        "active",
        "suspended",
      ],
      venue_logo_shape: ["circle", "square"],
      venue_role: ["owner", "manager", "staff", "organizer"],
      venue_status: ["draft", "published"],
      venue_type: [
        "recreation_center",
        "private_club",
        "public_courts",
        "tournament_organizer",
        "other",
      ],
      venue_visibility: ["public", "unlisted"],
    },
  },
} as const
