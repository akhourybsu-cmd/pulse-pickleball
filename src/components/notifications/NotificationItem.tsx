import { useRef, useState, type MouseEvent } from "react";
import { Link } from "react-router-dom";
import { notificationPath } from "@/lib/navigation/notificationLink";
import { formatDistanceToNow } from "date-fns";
import { motion, useReducedMotion, useMotionValue, useTransform } from "framer-motion";
import {
  Trophy,
  Calendar,
  Users,
  Bell,
  Target,
  MessageCircle,
  UserPlus,
  CheckCircle,
  AlertTriangle,
  X,
  ChevronRight,
  ChevronDown,
  Loader2,
  Clock,
  Star,
  MapPin,
  UserCheck,
  CreditCard,
  AlertCircle,
  XCircle,
  FileText,
  Swords,
  Flag,
} from "lucide-react";
import { Paddle } from "@/components/layout/Paddle";
import { cn } from "@/lib/utils";
import type { Notification } from "@/hooks/useNotifications";

interface NotificationItemProps {
  notification: Notification;
  onSelect: (notification: Notification, linked: boolean) => void;
  onDismiss: (notification: Notification) => void;
  dismissing?: boolean;
  dismissDisabled?: boolean;
  disabled?: boolean;
}

// Icon mapping for different notification types
const typeIcons: Record<string, React.ElementType> = {
  // Match notifications
  match_recorded: Paddle,
  match_verification_needed: AlertTriangle,
  match_verified: CheckCircle,
  match_contested: AlertTriangle,
  match_scheduled: Calendar,
  match_starting_soon: AlertTriangle,
  match_court_assigned: MapPin,
  match_started: Swords,
  match_completed: CheckCircle,
  match_won: Trophy,
  match_lost: Flag,
  match_disputed: AlertTriangle,
  match_dispute_resolved: CheckCircle,
  match_forfeited: XCircle,
  next_match_ready: Swords,
  
  // Registration notifications — shared between round robins, open play,
  // and (when re-enabled) tournaments. Kept active because round robins
  // still surface these.
  registration_submitted: FileText,
  registration_approved: CheckCircle,
  registration_waitlisted: Clock,
  registration_rejected: XCircle,
  waitlist_promoted: Star,
  team_assigned: Users,
  partner_joined_team: UserPlus,
  partner_left_team: AlertCircle,
  registration_cancelled: XCircle,
  registration_closing_soon: Clock,
  schedule_released: FileText,

  // Check-in notifications (round-robin check-ins are still active)
  checkin_open: UserCheck,
  checkin_reminder: Bell,
  checked_in_confirmed: CheckCircle,
  checkin_missed: AlertCircle,
  weather_delay: AlertTriangle,

  // Announcements
  schedule_change: Calendar,
  venue_change: MapPin,

  // League Play — separate from open-play matches. Deep-link to
  // /player/leagues/:id which drops the player straight into their
  // league detail view.
  league_score_submitted: Target,
  league_match_verified: Trophy,
  league_match_disputed: AlertTriangle,
  league_dispute_resolved: CheckCircle,
  league_match_forfeited: Flag,

  // Tournament-specific notification icons removed during the player-only
  // beta. Tournament types still in the DB schema fall through to the
  // generic Bell icon via the typeIcons[...] || Bell fallback below.

  // Payment notifications
  payment_confirmed: CreditCard,
  payment_failed: AlertCircle,
  refund_processed: CreditCard,
  payment_reminder: CreditCard,
  
  // Community notifications
  venue_address_live: CheckCircle,
  friend_request_received: UserPlus,
  friend_request_accepted: UserCheck,
  direct_message: MessageCircle,
  group_message: MessageCircle,
  group_post_new: MessageCircle,
  group_lfg_new: Users,
  group_lfg_joined: UserPlus,
  post_comment: MessageCircle,
  
  // Achievement notifications
  badge_earned: Trophy,
  
  // Event notifications
  event_reminder: Calendar,
  event_registration_confirmed: CheckCircle,
};

const categoryIcons: Record<string, React.ElementType> = {
  matches: Paddle, leagues: Trophy, messages: MessageCircle,
  events: Calendar, community: Users, achievements: Star, bookings: MapPin,
};

const SWIPE_THRESHOLD = 80;

export function NotificationItem({ notification, onSelect, onDismiss, dismissing, dismissDisabled, disabled }: NotificationItemProps) {
  const [expanded, setExpanded] = useState(false);
  const dragged = useRef(false);
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const reveal = useTransform(x, [-SWIPE_THRESHOLD, 0], [1, 0]);
  const { category, notification_type, title, message, read, priority } = notification;
  const Icon = typeIcons[notification_type] ?? categoryIcons[category] ?? Bell;
  const date = new Date(notification.created_at);
  const path = notificationPath(notification.link, notification.metadata);

  function activate(event: MouseEvent) {
    if (disabled || (dragged.current && event.detail !== 0)) {
      event.preventDefault();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (!path) setExpanded(value => !value);
    onSelect(notification, !!path);
  }

  const body = (
    <>
      <span className="notice-symbol" aria-hidden><Icon className="h-[18px] w-[18px]" /></span>
      <span className="min-w-0">
        {!read && <span className="sr-only">Unread. </span>}
        <span className="notice-title">{title}</span>
        <span className={cn("notice-message", !expanded && "line-clamp-2")}>{message}</span>
        <span className="notice-meta">
          {!read && <span className="notice-dot" aria-hidden />}
          {Number.isFinite(date.getTime()) && (
            <time dateTime={notification.created_at}>
              {expanded ? date.toLocaleString() : formatDistanceToNow(date, { addSuffix: true })}
            </time>
          )}
          {path ? <ChevronRight aria-hidden /> : <ChevronDown aria-hidden className={expanded ? "rotate-180" : ""} />}
        </span>
      </span>
    </>
  );

  return (
    <div className="notice-row" data-category={category} data-read={read} data-priority={priority}>
      <motion.div className="notice-swipe" aria-hidden style={{ opacity: reveal }}>
        <X className="h-5 w-5" />
      </motion.div>
      <motion.div
        className="notice-content"
        drag={dismissDisabled ? false : "x"}
        dragConstraints={{ left: -SWIPE_THRESHOLD, right: 0 }}
        dragElastic={0.05}
        dragMomentum={false}
        dragSnapToOrigin
        style={{ x }}
        transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 520, damping: 38 }}
        onPointerDownCapture={() => { dragged.current = false; }}
        onDragStart={() => { dragged.current = true; }}
        onDragEnd={(_, { offset }) => {
          if (offset.x <= -SWIPE_THRESHOLD && Math.abs(offset.x) > Math.abs(offset.y)) onDismiss(notification);
        }}
      >
        {path ? (
          <Link to={path} draggable={false} className="notice-open" aria-disabled={disabled} onClick={activate}>
            {body}
          </Link>
        ) : (
          <button type="button" className="notice-open" disabled={disabled} aria-expanded={expanded} onClick={activate}>
            {body}
          </button>
        )}
        <button
          type="button"
          className="notice-dismiss"
          aria-label={`Dismiss ${title}`}
          disabled={dismissDisabled}
          onClick={event => {
            if (!dragged.current || event.detail === 0) onDismiss(notification);
          }}
        >
          {dismissing ? <Loader2 className="motion-safe:animate-spin" aria-hidden /> : <X aria-hidden />}
        </button>
      </motion.div>
    </div>
  );
}
