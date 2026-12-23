import { useLocation, useNavigate } from "react-router-dom";
import { returnContextState } from "@/lib/navigation/returnContext";
import { memo } from "react";
import {
  Users, BellOff, MoreVertical, Check, ArrowUpRight,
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
  onMarkRead,
  onToggleMute,
  onLeave,
}: {
  conversation: SocialConversation;
  onMarkRead?: (id: string) => void;
  onToggleMute: (id: string, muted: boolean) => void;
  onLeave: (id: string) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const c = conversation;
  const isGroup = c.type === "group";
  const hasUnread = c.unreadCount > 0;
  const time = conversationTime(c.lastActivityAt);

  const open = () => {
    haptic("tap");
    // Clear the shared inbox row immediately so the Social badge responds on
    // the same tap that opens a DM. The thread performs its own persistence
    // update too; this provider-level update keeps every inbox surface synced.
    if (!isGroup && hasUnread) onMarkRead?.(c.id);
    navigate(c.route, { state: returnContextState(location, 'Chats') });
  };

  return (
    <li className={cn(
      "group relative flex min-h-[76px] items-center gap-1 rounded-xl border border-transparent px-2.5 py-2 transition-colors hover:bg-muted/55 focus-within:bg-muted/55 sm:gap-3 sm:px-3",
      hasUnread && "border-primary/15 bg-primary/[0.08] hover:bg-primary/[0.13] focus-within:bg-primary/[0.13]",
    )}>
      <button
        onClick={open}
        data-chat={c.type}
        className="pulse-press flex min-h-12 min-w-0 flex-1 items-center gap-2.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:gap-3"
        type="button"
        aria-label={`Open ${isGroup ? "group" : "conversation"}: ${c.title}${hasUnread ? `, ${inboxCount(c.unreadCount)} unread messages` : ''}${c.isMuted ? ', muted' : ''}`}
      >
        <div className="relative shrink-0">
          <Avatar className={cn("h-11 w-11 sm:h-12 sm:w-12", isGroup && "rounded-2xl")}>
            <AvatarImage src={c.avatarUrl || undefined} alt="" />
            <AvatarFallback className={cn("bg-muted font-display text-xs font-semibold text-foreground", (isGroup || hasUnread) && "bg-primary/15")}>
              {isGroup ? <Users className="h-5 w-5" /> : initials(c.title)}
            </AvatarFallback>
          </Avatar>
          {isGroup && c.avatarUrl && <span aria-hidden className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-card bg-muted text-foreground"><Users className="h-3 w-3" /></span>}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className={cn(
                "text-[15px] truncate leading-5 tracking-[-0.01em]",
                hasUnread ? "font-semibold text-foreground" : "font-medium text-foreground/90",
              )}>
                {c.title}
              </p>
              {c.isMuted && (
                <BellOff className="h-3 w-3 shrink-0 text-muted-foreground" aria-hidden />
              )}
            </div>
          </div>
          {c.lastMessagePreview ? (
            <p className={cn(
              "text-[13px] leading-5 truncate mt-1",
              hasUnread ? "text-foreground/80" : "text-muted-foreground",
            )}>
              {c.lastMessagePreview}
            </p>
          ) : (
            <p className="text-[13px] text-muted-foreground mt-1">
              {isGroup ? "Start the conversation" : "Send your first message"}
            </p>
          )}
        </div>
      </button>

      <div className="flex shrink-0 flex-col items-end">
        <time dateTime={time.iso} title={time.full} className="pr-1 text-[11px] tabular-nums text-muted-foreground sm:pr-2">{time.short}</time>
        <div className="flex items-center gap-1">
        {hasUnread && <Badge aria-hidden className="h-5 min-w-5 justify-center rounded-full border-0 bg-primary px-1.5 text-[10px] text-[#1b1d21]">{inboxCount(c.unreadCount)}</Badge>}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-11 w-11 rounded-xl text-muted-foreground hover:text-foreground"
              aria-label={`Actions for ${c.title}`}
              onClick={(e) => e.stopPropagation()}
            >
              <MoreVertical className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            {isGroup ? (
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
        </div>
      </div>
    </li>
  );
});
