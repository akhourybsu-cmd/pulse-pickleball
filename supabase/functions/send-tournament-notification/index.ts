import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.50.0";
import { isServiceRoleRequest } from "../_shared/service-role-auth.ts";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface NotificationRequest {
  type: string;
  userId?: string;
  userIds?: string[];
  title: string;
  message: string;
  tournamentId?: string;
  divisionId?: string;
  matchId?: string;
  teamId?: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  action?: string;
  metadata?: Record<string, unknown>;
  /** Legacy callers can request email. Only in-app notifications are supported. */
  sendEmail?: boolean;
}

// Priority mapping for notification types
const typePriorities: Record<string, string> = {
  match_starting_soon: 'urgent',
  checkin_reminder: 'urgent',
  waitlist_promoted: 'urgent',
  tournament_cancelled: 'urgent',
  tournament_rescheduled: 'urgent',
  weather_delay: 'urgent',
  tournament_update: 'urgent',
  match_disputed: 'urgent',
  checkin_missed: 'urgent',
  payment_failed: 'urgent',
  registration_approved: 'high',
  team_assigned: 'high',
  partner_left_team: 'high',
  registration_closing_soon: 'high',
  schedule_released: 'high',
  match_court_assigned: 'high',
  match_dispute_resolved: 'high',
  match_forfeited: 'high',
  next_match_ready: 'high',
  advanced_to_next_round: 'high',
  podium_finish: 'high',
  checkin_open: 'high',
  tournament_announcement: 'high',
  schedule_change: 'high',
  venue_change: 'high',
  payment_reminder: 'high',
};

function buildNotificationLink(
  type: string,
  tournamentId?: string,
  divisionId?: string
): string {
  const base = tournamentId ? `/tournament/${tournamentId}` : '/tournaments';
  
  if (type.includes('match_') && divisionId) {
    return `${base}/division/${divisionId}`;
  }
  
  if (type === 'tournament_cancelled' || type === 'registration_cancelled') {
    return '/tournaments';
  }
  
  if (type.includes('payment_')) {
    return `${base}?tab=payment`;
  }
  
  if (type === 'registration_approved' || type === 'team_assigned') {
    return `${base}?tab=myteam`;
  }
  
  return base;
}

function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers: corsHeaders });
}

serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') return failure(405, 'Method not allowed');

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!supabaseUrl || !supabaseServiceKey) return failure(500, 'Server configuration error');
    if (!await isServiceRoleRequest(req, supabaseServiceKey, Deno.env.get('SUPABASE_SECRET_KEYS'))) {
      return failure(401, 'Unauthorized');
    }

    const body: NotificationRequest | null = await req.json().catch(() => null);
    if (!body || [body.type, body.title, body.message].some(value => typeof value !== 'string' || !value.trim())) {
      return failure(400, 'Notification type, title and message are required');
    }

    const {
      type,
      userId,
      userIds,
      title,
      message,
      tournamentId,
      divisionId,
      matchId,
      teamId,
      priority,
      action,
      metadata = {},
      sendEmail = false,
    } = body;

    if (userIds != null && !Array.isArray(userIds)) return failure(400, 'Invalid recipients');
    const recipients = userId == null ? (userIds ?? []) : [userId, ...(userIds ?? [])];
    if (recipients.some(id => typeof id !== 'string' || !id.trim())) {
      return failure(400, 'Invalid recipients');
    }
    const allUserIds = [...new Set(recipients.map(id => id.trim()))];
    if (!allUserIds.length) return failure(400, 'No users specified');

    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const link = buildNotificationLink(type, tournamentId, divisionId);
    const finalPriority = priority || typePriorities[type] || 'normal';

    // Create notifications for all users
    const notifications = allUserIds.map(uid => ({
      user_id: uid,
      notification_type: type,
      category: 'tournaments',
      priority: finalPriority,
      title,
      message,
      link,
      metadata: {
        ...metadata,
        tournament_id: tournamentId,
        division_id: divisionId,
        match_id: matchId,
        team_id: teamId,
        action,
      },
    }));

    const { data, error } = await supabase
      .from('user_notifications')
      .insert(notifications)
      .select();

    if (error) {
      console.error('Error creating notifications:', error);
      return failure(500, 'Unable to create notifications');
    }

    return Response.json({
      success: true,
      count: data?.length || 0,
      notifications: data,
      emailStatus: sendEmail ? 'unsupported' : 'not_requested',
    }, { headers: corsHeaders });
  } catch (err) {
    console.error('Error in send-tournament-notification:', err);
    return failure(500, 'Unable to create notifications');
  }
});
