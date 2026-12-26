import { memo, useState, useRef, useEffect } from 'react';
import { StaffBadge } from '@/components/venue/StaffBadge';
import { useNavigate } from 'react-router-dom';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';
import { motion, useReducedMotion } from 'framer-motion';
import { MoreVertical, Pin, Pencil, Trash2, Check, X, RefreshCw, SmilePlus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { outgoingBubble, incomingBubble } from '@/lib/chat/bubbleStyles';
import { MessageReactions } from './MessageReactions';
import type { GroupMessage } from '@/hooks/useGroupChat';

const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

function linkifyContent(content: string) {
  const parts = content.split(URL_RE);
  if (parts.length === 1) return content;
  return parts.map((part, index) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={`${part}-${index}`}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="break-all underline underline-offset-2"
        onClick={(event) => event.stopPropagation()}
      >
        {part}
      </a>
    ) : part,
  );
}

interface ChatMessageProps {
  message: GroupMessage;
  isOwn: boolean;
  showAvatar: boolean;
  /** First bubble of an incoming sender run. */
  showHeader?: boolean;
  /** Last bubble of a sender's run — gets the iMessage-style tail. */
  isLastInGroup?: boolean;
  showDateSeparator?: boolean;
  previousMessageDate?: Date | string;
  animateEntry?: boolean;
  /** Roles that gate Pin in the dropdown — only shown when true. */
  canPin?: boolean;
  isFirstUnread?: boolean;
  onReactionAdd?: (messageId: string, emoji: string) => void;
  onEdit?: (messageId: string, content: string) => Promise<void>;
  onDelete?: (messageId: string) => void;
  onTogglePin?: (messageId: string, pinned: boolean) => void;
  onImageClick?: (url: string) => void;
  /** Re-fire a failed send for an own optimistic row. */
  onRetry?: (clientId: string) => void;
}

function getDateSeparatorText(date: Date): string {
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'EEEE, MMMM d');
}

export const ChatMessage = memo(function ChatMessage({
  message,
  isOwn,
  showAvatar,
  showHeader = false,
  isLastInGroup = true,
  showDateSeparator,
  previousMessageDate,
  animateEntry = true,
  canPin,
  isFirstUnread,
  onReactionAdd,
  onEdit,
  onDelete,
  onTogglePin,
  onImageClick,
  onRetry,
}: ChatMessageProps) {
  const reduceMotion = useReducedMotion();
  const [showReactions, setShowReactions] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [saving, setSaving] = useState(false);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (editing) {
      const field = editRef.current;
      field?.focus();
      field?.setSelectionRange(field.value.length, field.value.length);
    }
  }, [editing]);

  const messageDate = new Date(message.created_at);
  const shouldShowSeparator = showDateSeparator ||
    (previousMessageDate && !isSameDay(new Date(previousMessageDate), messageDate));

  const initials = (message.profile?.display_name || message.profile?.full_name || 'U')
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const displayName = message.profile?.display_name || message.profile?.full_name || 'Someone';
  const senderLabel = isOwn ? 'You' : displayName;
  const wasEdited = !!message.edited_at;

  const handleSaveEdit = async () => {
    const next = draft.trim();
    if (!next || next === message.content) {
      setEditing(false);
      setDraft(message.content);
      return;
    }
    setSaving(true);
    try {
      await onEdit?.(message.id, next);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCancelEdit = () => {
    setEditing(false);
    setDraft(message.content);
  };

  // The dropdown is shown only when there's at least one action available.
  // Pin is gated by the canPin prop; edit/delete by isOwn.
  const hasMenu = isOwn || canPin;
  const delivered = !message._clientId;

  return (
    <>
      {shouldShowSeparator && (
        <div className="chat-divider">{getDateSeparatorText(messageDate)}</div>
      )}
      {isFirstUnread && <div className="chat-divider" data-chat-unread>New messages</div>}

      <motion.div
        initial={reduceMotion || !animateEntry ? false : { opacity: 0.35, y: 6 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reduceMotion ? 0 : 0.18, ease: 'easeOut' }}
        className={cn(
          'flex items-end gap-2 group',
          isOwn ? 'flex-row-reverse' : 'flex-row',
          showHeader ? (shouldShowSeparator ? 'pt-1' : 'pt-4') : 'pt-1',
        )}
        role="group"
        aria-label={`${senderLabel}, ${format(messageDate, 'h:mm a')}`}
        onDoubleClick={event => {
          if (delivered && onReactionAdd && !editing && !(event.target as Element).closest('button, textarea, a')) {
            setShowReactions(true);
          }
        }}
        onClick={(event) => {
          if (!delivered || editing || (event.target as HTMLElement).closest('button, textarea, a')) return;
          if (window.matchMedia('(hover: none)').matches) {
            setShowReactions(false);
            setShowActions((visible) => !visible);
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setShowActions(false);
            setShowReactions(false);
          }
        }}
      >
        {!isOwn && showAvatar ? (
          <button
            type="button"
            onClick={() => !isOwn && navigate(`/profile/${message.user_id}`)}
            className="flex-shrink-0"
            aria-label={`View ${displayName}'s profile`}
          >
            <Avatar className="h-8 w-8 ring-1 ring-border/60">
              <AvatarImage src={message.profile?.avatar_url || undefined} />
              <AvatarFallback className="text-[10px] bg-muted">{initials}</AvatarFallback>
            </Avatar>
          </button>
        ) : !isOwn ? (
          <div className="w-8 shrink-0" />
        ) : null}

        <div
          className={cn(
            'relative flex min-w-0 max-w-[82%] flex-col space-y-1 sm:max-w-[74%]',
            isOwn ? 'items-end' : 'items-start'
          )}
        >
          {showHeader && (
            <div className={cn('flex min-h-4 items-center gap-1.5 px-1', isOwn && 'justify-end')}>
              <span className="max-w-[150px] truncate text-xs font-semibold text-foreground">
                {senderLabel}
              </span>
              <StaffBadge userId={message.user_id} />
              <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                {format(messageDate, 'h:mm a')}
              </span>
              {wasEdited && (
                <span className="text-[10px] italic text-muted-foreground/70">edited</span>
              )}
            </div>
          )}

          <div className="relative" ref={bubbleRef} tabIndex={-1}>
            {/* Image attachment — rendered above the bubble so it stays
                full-width even when the text is short. Clicking opens the
                shared ImageLightbox in the parent. */}
            {message.image_url && (
              <button
                type="button"
                onClick={() => onImageClick?.(message.image_url!)}
                aria-label={`Open image shared by ${senderLabel}`}
                className={cn(
                  'pulse-press mb-1 block max-w-[min(100%,280px)] overflow-hidden rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                  isOwn ? 'ml-auto' : '',
                )}
              >
                <img
                  src={message.image_url}
                  alt={`${senderLabel} shared an image`}
                  loading="lazy"
                  decoding="async"
                  className="w-full max-h-72 object-cover hover:opacity-95 motion-safe:transition-opacity"
                />
              </button>
            )}

            {editing ? (
              // Inline edit mode — replaces the bubble with a textarea +
              // save/cancel buttons. Keeps width consistent with the
              // surrounding messages.
              <div className="space-y-2 w-full min-w-[220px]">
                <Textarea
                  ref={editRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      handleSaveEdit();
                    } else if (e.key === 'Escape') {
                      handleCancelEdit();
                    }
                  }}
                  className="resize-none text-sm rounded-2xl min-h-[44px]"
                  disabled={saving}
                />
                <div className="flex items-center justify-end gap-1.5">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={handleCancelEdit}
                    disabled={saving}
                  >
                    <X className="h-3 w-3 mr-1" />
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 px-2 text-xs"
                    onClick={handleSaveEdit}
                    disabled={saving || !draft.trim()}
                  >
                    <Check className="h-3 w-3 mr-1" />
                    Save
                  </Button>
                </div>
              </div>
            ) : message.content ? (
              <div className={cn('flex flex-col', isOwn ? 'items-end' : 'items-start')}>
                <div
                  className={cn(
                    'max-w-full rounded-[19px] px-3.5 py-2.5 text-[15px] leading-[1.45] transition-colors whitespace-pre-wrap [overflow-wrap:anywhere] select-text',
                    isOwn ? outgoingBubble : incomingBubble,
                    isLastInGroup && message._status !== 'failed' &&
                      (isOwn ? 'rounded-br-md' : 'rounded-bl-md'),
                    message.is_pinned && 'ring-1 ring-primary/40',
                    'group-hover:ring-1 group-hover:ring-foreground/10',
                    message._status === 'sending' && 'opacity-70',
                    message._status === 'failed' && 'ring-1 ring-destructive/60',
                  )}
                >
                  {linkifyContent(message.content)}
                </div>
              </div>
            ) : null}

            {/* Delivery belongs to the complete message (including image-only
                sends), not only to its optional text bubble. Keep the quiet
                sent check on the final bubble in a run; failures remain loud. */}
            {isOwn && message._status === 'sending' && (
              <span
                className="mt-1 inline-flex items-center gap-1 text-[10px] text-muted-foreground"
                aria-label="Sending"
              >
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current opacity-50" />
                Sending
              </span>
            )}
            {isOwn && isLastInGroup && message._status === 'sent' && (
              <Check
                className="mt-1 ml-auto h-3 w-3 text-muted-foreground opacity-70"
                aria-label="Sent"
              />
            )}
            {isOwn && message._status === 'failed' && message._clientId && (
              <button
                type="button"
                onClick={() => onRetry?.(message._clientId!)}
                className="mt-1 ml-auto inline-flex min-h-11 items-center gap-1 text-xs font-medium text-destructive underline hover:opacity-80"
              >
                <RefreshCw className="h-3 w-3" />
                Failed — tap to retry
              </button>
            )}


            {/* Hover affordances — reaction trigger and message menu. */}
            {delivered && !editing && (
              <div
                className={cn(
                  'mt-1 min-h-11 items-center gap-1 transition-opacity sm:absolute sm:top-1/2 sm:mt-0 sm:min-h-0 sm:-translate-y-1/2 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100',
                  showActions ? 'flex' : 'hidden sm:flex',
                  isOwn
                    ? 'justify-end sm:right-full sm:mr-1'
                    : 'justify-start sm:left-full sm:ml-1',
                )}
              >
                {onReactionAdd && <button
                  type="button"
                  aria-haspopup="dialog"
                  aria-expanded={showReactions}
                  onClick={() => setShowReactions(true)}
                  className="flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="React"
                >
                  <SmilePlus className="h-3.5 w-3.5" />
                </button>}
                {hasMenu && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-11 w-11 rounded-full text-muted-foreground hover:text-foreground"
                        aria-label="Message actions"
                      >
                        <MoreVertical className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align={isOwn ? 'end' : 'start'}>
                      {canPin && (
                        <DropdownMenuItem onClick={() => onTogglePin?.(message.id, !message.is_pinned)}>
                          <Pin className="h-3.5 w-3.5 mr-2" />
                          {message.is_pinned ? 'Unpin' : 'Pin to chat'}
                        </DropdownMenuItem>
                      )}
                      {isOwn && message.content && (
                        <DropdownMenuItem onClick={() => { setEditing(true); setDraft(message.content); }}>
                          <Pencil className="h-3.5 w-3.5 mr-2" />
                          Edit
                        </DropdownMenuItem>
                      )}
                      {isOwn && (
                        <DropdownMenuItem
                          onClick={() => onDelete?.(message.id)}
                          className="text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-2" />
                          Delete
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            )}
          </div>

          {/* Message Reactions */}
          {delivered && !editing && (
            <MessageReactions
              anchor={bubbleRef}
              messageId={message.id}
              isOwn={isOwn}
              showPicker={showReactions}
              onPickerClose={() => {
                setShowReactions(false);
                setShowActions(false);
              }}
              onReactionAdd={onReactionAdd}
              reactions={message.reactions ?? []}
            />
          )}
        </div>
      </motion.div>
    </>
  );
});
