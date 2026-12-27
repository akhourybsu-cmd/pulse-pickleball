import { useLocation, useNavigate } from "react-router-dom";
import { returnContextState } from "@/lib/navigation/returnContext";
import { memo } from "react";
import {
  Users, MessagesSquare, BellOff, MoreHorizontal, Check, ArrowUpRight,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import type { SocialConversation } from "@/lib/social/inbox";
import { inboxCount } from "@/lib/social/inbox";
import { conversationTime } from "@/lib/social/conversationTime";

const initials = (n: string) =>
  (n || "U").split(" ").map((s) => s[0]).join("").toUpperCase().slice(0, 2);

/**
 * One row in the unified Social inbox — renders a direct message or a group
 * chat from the same normalized `SocialConversation`. Tapping the row opens
 * the conversation; the overflow menu carries per-type actions (DMs can be
 * marked read / muted / left; groups link to their Community page).
 */
export const ConversationRow = memo(function ConversationRow({
  conversation,
  showCircleLabel = true,
  onMarkRead,
  onToggleMute,
  onCircleSettings,
  onLeave,
}: {
  conversation: SocialConversation;
  showCircleLabel?: boolean;
  onMarkRead?: (id: string) => void;
  onToggleMute: (id: string, muted: boolean) => void;
  onLeave: (id: string) => void;
  onCircleSettings?: (circle: SocialConversation) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const c = conversation;
  const isGroup = c.type === "group";
  const hasUnread = c.unreadCount > 0;
  const time = conversationTime(c.lastActivityAt);

  const open = () => {
    haptic("tap");
    // The visible thread advances its own cursor after the messages load.
    navigate(c.route, { state: returnContextState(location, 'Chats') });
  };

  return (
    <li className="conversation-row group relative flex items-center rounded-2xl transition-colors hover:bg-muted/55 focus-within:bg-muted/55">
      <button
        onClick={open}
        data-chat={c.isCircle ? "circle" : c.type}
        className="pulse-press flex min-h-[78px] min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 pl-1 text-left sm:pl-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:gap-3"
        type="button"
        aria-label={`Open ${c.isCircle ? "circle" : isGroup ? "group" : "conversation"}: ${c.title}${hasUnread ? `, ${inboxCount(c.unreadCount)} unread messages` : ''}${c.isMuted ? ', muted' : ''}`}
      >
        <div className="relative shrink-0">
          <Avatar className={cn("h-12 w-12 ring-1 ring-inset ring-foreground/5", isGroup && "rounded-2xl")}>
            <AvatarImage src={c.avatarUrl || undefined} alt="" className="object-cover" />
            <AvatarFallback className={cn("font-display text-sm font-semibold",
              c.isCircle ? "rounded-2xl bg-primary/25 text-foreground" : isGroup ? "rounded-2xl bg-teal-500/15 text-teal-800 dark:text-teal-200"
                : "bg-primary/20 text-foreground")}>
              {initials(c.title)}
            </AvatarFallback>
          </Avatar>
          {isGroup && (
            <span aria-hidden className="absolute -bottom-1 -right-1 flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-background bg-teal-800 text-white dark:bg-teal-200 dark:text-teal-950">
              {c.isCircle ? <MessagesSquare className="h-3 w-3" /> : <Users className="h-3 w-3" />}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className={cn("truncate text-base leading-5 tracking-tight", hasUnread ? "font-bold" : "font-semibold")}>
              {c.title}
            </p>
            {c.isCircle && showCircleLabel && <span className="hidden shrink-0 rounded-full bg-primary/20 min-[375px]:inline-flex px-2 py-0.5 text-[10px] font-semibold">Circle</span>}
            {c.isMuted && <BellOff className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />}
            <time dateTime={time.iso} title={time.full} className="ml-auto shrink-0 pl-1 text-[11px] tabular-nums text-muted-foreground sm:text-xs">
              {time.short}
            </time>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <p className={cn("min-w-0 flex-1 truncate text-sm leading-5", hasUnread ? "font-medium text-foreground" : "text-muted-foreground")}>
              {c.lastMessagePreview || (c.isCircle && c.participantCount ? `${c.participantCount} ${c.participantCount === 1 ? "player" : "players"} · Start the chat` : isGroup ? "Start the conversation" : "Send your first message")}
            </p>
            {hasUnread && (
              <Badge key={c.unreadCount} aria-hidden className="h-5 min-w-5 justify-center rounded-full border-0 bg-primary px-1.5 text-[11px] font-bold tabular-nums text-[#1b1d21] motion-safe:animate-in motion-safe:zoom-in-90">
                {inboxCount(c.unreadCount)}
              </Badge>
            )}
          </div>
        </div>
      </button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-11 w-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
            aria-label={`Actions for ${c.title}`}
            onClick={(e) => e.stopPropagation()}
          >
            <MoreHorizontal className="h-[18px] w-[18px]" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {c.isCircle ? (
            <>
              <DropdownMenuItem onClick={() => navigate(c.route + "?members=1", { state: returnContextState(location, "Chats") })}>
                <Users className="mr-2 h-4 w-4" /> Circle members
              </DropdownMenuItem>
              {onCircleSettings && <DropdownMenuItem onClick={() => onCircleSettings(c)}>
                <BellOff className="mr-2 h-4 w-4" /> Notifications
              </DropdownMenuItem>}
            </>
          ) : isGroup ? (
            <DropdownMenuItem
              onClick={() => navigate(`/player/community/group/${c.relatedCommunityId ?? c.id}`, { state: returnContextState(location, 'Chats') })}
            >
              <ArrowUpRight className="h-4 w-4 mr-2" /> View group
            </DropdownMenuItem>
          ) : (
            <>
              <DropdownMenuItem disabled={!hasUnread} onClick={() => onMarkRead?.(c.id)}>
                <Check className="h-4 w-4 mr-2" /> Mark as read
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onToggleMute(c.id, !c.isMuted)}>
                <BellOff className="h-4 w-4 mr-2" />
                {c.isMuted ? "Unmute" : "Mute"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onLeave(c.id)}
                className="text-destructive focus:text-destructive"
              >
                Leave conversation
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
});
