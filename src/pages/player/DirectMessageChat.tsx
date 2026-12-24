import { memo, useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useReturnNavigation } from '@/hooks/useReturnNavigation';
import { useConversationRestriction } from '@/hooks/useConversationRestriction';
import { withAuthDeadline } from '@/lib/authDeadline';
import { ArrowLeft, ArrowDown, MoreVertical, BellOff, Bell, Shield, Flag, UserX, Check, RefreshCw, MessageCircle } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { format, isToday, isYesterday, isSameDay } from 'date-fns';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { MessageComposer, type MessageComposerHandle } from '@/components/community/MessageComposer';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { useConversation, useDirectMessages, type DirectMessage, type ConversationParticipant } from '@/hooks/useDirectMessages';
import { useChatReadReceipt } from '@/hooks/useChatReadReceipt';
import { useTypingIndicator } from '@/hooks/useTypingIndicator';
import { compareChatTime } from '@/lib/chat/history';
import { SocialEmptyState, socialPrimaryAction } from '@/components/social/_shared';
import { supabase } from '@/integrations/supabase/client';
import { reportUser, useBlockedUsers } from '@/hooks/useMessagingSafety';
import { cn } from '@/lib/utils';
import { outgoingBubble, incomingBubble } from '@/lib/chat/bubbleStyles';
import { isSameSenderRun } from '@/lib/chat/grouping';
import { useRegisterActiveContext } from '@/contexts/ActiveViewContext';
import { useVisualViewportPane } from '@/hooks/useVisualViewportPane';
import {
  anchoredScrollTop,
  isChatNearBottom,
  viewportResizeAnchoredScrollTop,
} from '@/lib/chat/scroll';


// Render http(s) URLs in message text as tappable links — invite links
// shared in DMs were dead plain text otherwise. Text-only splitting
// (no HTML injection); everything that isn't a URL passes through as a
// plain string.
const URL_RE = /(https?:\/\/[^\s<>"']+)/g;

function linkifyContent(content: string) {
  const parts = content.split(URL_RE);
  if (parts.length === 1) return content;
  return parts.map((part, i) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={i}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-2 break-all"
        onClick={(e) => e.stopPropagation()}
      >
        {part}
      </a>
    ) : (
      part
    )
  );
}

const getInitials = (n: string | null) =>
  (n || 'U').split(' ').map(s => s[0]).join('').toUpperCase().slice(0, 2);

const formatMessageDate = (date: Date) => {
  if (isToday(date)) return 'Today';
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'EEEE, MMM d');
};

const shouldShowDateSeparator = (cur: DirectMessage, prev: DirectMessage | null) =>
  !prev || !isSameDay(new Date(cur.created_at), new Date(prev.created_at));

const shouldGroupWithPrevious = (cur: DirectMessage, prev: DirectMessage | null) => {
  return isSameSenderRun(
    { user_id: cur.sender_id, created_at: cur.created_at },
    prev ? { user_id: prev.sender_id, created_at: prev.created_at } : undefined,
  );
};

interface ThreadProps {
  messages: DirectMessage[];
  participant: ConversationParticipant | null;
  currentUserId?: string | null;
  name: string;
  retryMessage: (clientId: string) => void;
  openingReadAt?: string | null;
}

// A keystroke or typing broadcast should never rebuild the message history.
const MessageThread = memo(function MessageThread({
  messages, participant, currentUserId, name, retryMessage, openingReadAt,
}: ThreadProps) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const firstUnread = openingReadAt ? messages.findIndex(row =>
    row.sender_id !== currentUserId && compareChatTime(row.created_at, openingReadAt) > 0) : -1;

  return (
    <AnimatePresence initial={false}>
      {messages.map((message, index) => {
        const prev = index > 0 ? messages[index - 1] : null;
        const next = index < messages.length - 1 ? messages[index + 1] : null;
        const isOwn = message.sender_id === currentUserId;
        const showDate = shouldShowDateSeparator(message, prev);
        const grouped = index !== firstUnread && shouldGroupWithPrevious(message, prev);
        const isLastInRun = index + 1 === firstUnread || !next || !shouldGroupWithPrevious(next, message);
        const isFailed = message._status === 'failed';
        const showTail = isLastInRun && !isFailed;
        // The optimistic bubble and its server acknowledgement share a
        // client id. Keep one element through that hand-off.
        const messageKey = message.client_id ? `${message.sender_id}:${message.client_id}` : message.id;
        return (
          <div key={messageKey}>
            {showDate && (
              <div className="chat-divider">
                <time dateTime={format(new Date(message.created_at), 'yyyy-MM-dd')}>
                  {formatMessageDate(new Date(message.created_at))}
                </time>
              </div>
            )}
            {index === firstUnread && <div className="chat-divider" data-chat-unread>New messages</div>}
            <motion.div
              initial={reduceMotion || next ? false : { opacity: 0.35, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              className={cn(
                'flex items-end gap-2',
                isOwn ? 'flex-row-reverse' : 'flex-row',
                grouped ? 'mt-1' : 'mt-3',
              )}
              role="group"
              aria-label={`${isOwn ? 'You' : name}, ${format(new Date(message.created_at), 'h:mm a')}`}
            >
              {!isOwn && isLastInRun ? (
                <button
                  type="button"
                  onClick={() => participant?.id && navigate(`/profile/${participant.id}`)}
                  className="shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  aria-label={`View ${name}'s profile`}
                >
                  <Avatar className="mb-5 h-7 w-7 ring-1 ring-border/60">
                    <AvatarImage src={participant?.avatar_url || undefined} />
                    <AvatarFallback className="bg-primary/15 font-display text-[9px] font-semibold">{getInitials(name)}</AvatarFallback>
                  </Avatar>
                </button>
              ) : !isOwn ? (
                <div className="w-7 shrink-0" aria-hidden />
              ) : null}

              <div className={cn('flex min-w-0 max-w-[82%] flex-col sm:max-w-[72%]', isOwn ? 'items-end' : 'items-start')}>
                <div className={cn(
                  'min-w-0 max-w-full rounded-[19px] px-3.5 py-2.5 text-[15px] leading-[1.45] transition-opacity duration-200 motion-reduce:transition-none',
                  isOwn
                    ? (isFailed
                        ? 'bg-destructive/15 text-foreground ring-1 ring-destructive/60'
                        : outgoingBubble)
                    : incomingBubble,
                  showTail && (isOwn ? 'rounded-br-md' : 'rounded-bl-md'),
                  message._status === 'sending' && 'opacity-70',
                )}>
                  <p className="select-text whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {linkifyContent(message.content)}
                  </p>
                </div>

                {isLastInRun && (
                  <div className={cn(
                    'mt-1 flex items-center gap-1 px-1 text-[11px] text-muted-foreground',
                    isOwn && 'justify-end',
                  )}>
                    <time dateTime={message.created_at} className="tabular-nums">{format(new Date(message.created_at), 'h:mm a')}</time>
                    {isOwn && message._status === 'sending' && (
                      <span className="inline-flex items-center gap-1" aria-label="Sending">
                        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-50 animate-pulse" />
                        Sending
                      </span>
                    )}
                    {isOwn && message._status === 'sent' && (
                      <Check className="h-3 w-3 opacity-80" aria-label="Sent" />
                    )}
                  </div>
                )}

                {isOwn && message._status === 'failed' && message._clientId && (
                  <button
                    type="button"
                    onClick={() => retryMessage(message._clientId!)}
                    className="mt-1 flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-destructive underline underline-offset-2 hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden />
                    Retry message
                  </button>
                )}
              </div>
            </motion.div>
          </div>
        );
      })}
    </AnimatePresence>
  );
});

export default function DirectMessageChat() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const chatReturn = useReturnNavigation('/player/social', 'Chats', true);
  const reduceMotion = useReducedMotion();
  const {
    messages,
    loading,
    hasMore,
    loadingOlder,
    loadOlder,
    participant,
    viewerMembership,
    currentUserId,
    currentUserDisplayName,
    connection,
    notFound,
    loadError,
    refreshing,
    refetch,
    sendMessage,
    retryMessage,
  } = useConversation(conversationId || null);
  const showThread = !loading && !notFound && (!loadError || !!participant);
  const { markRead } = useDirectMessages();
  const privacy = useConversationRestriction(currentUserId, participant?.id);
  const restricted = privacy.data ?? null;
  const scope = useMemo(() => ({ conversationId, currentUserId }), [conversationId, currentUserId]);
  const activeScope = useRef<object | null>(scope);
  activeScope.current = scope;
  useEffect(() => {
    activeScope.current = scope;
    return () => { if (activeScope.current === scope) activeScope.current = null; };
  }, [scope]);
  const muteRequest = useRef<object | null>(null);
  // While this thread is open, its message notifications self-clear.
  useRegisterActiveContext([conversationId ? `conversation:${conversationId}` : null]);

  const { block } = useBlockedUsers();
  const [newMessage, setNewMessage] = useState('');
  const [muted, setMuted] = useState(false);
  const [leftAt, setLeftAt] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [atBottom, setAtBottom] = useState(true);
  const [newBelowCount, setNewBelowCount] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const prevCountRef = useRef(0);
  const lastMsgIdRef = useRef<string | null>(null);
  const didInitialScrollRef = useRef(false);
  const lastMarkedMessageIdRef = useRef<string | null>(null);
  const loadingOlderRef = useRef(false);
  const inputRef = useRef<MessageComposerHandle>(null);

  // Pin the whole thread to the visible viewport so the header stays put when
  // the keyboard opens (see hook for the edge-to-edge / overlay rationale).
  const paneStyle = useVisualViewportPane();

  const { typingUsers, startTyping, stopTyping } = useTypingIndicator(
    showThread && participant && conversationId && !restricted && !viewerMembership?.leftAt
      ? `dm-${conversationId}` : undefined,
    participant?.id,
  );

  // React Router can reuse this component while only the conversation id
  // changes. Clear every thread-specific visual state before paint so a draft,
  // scroll marker, or restriction from one person never flashes in another
  // conversation.
  useLayoutEffect(() => {
    setNewMessage('');
    setMuted(false);
    setLeftAt(null);
    setReportOpen(false);
    setReportReason('');
    setAtBottom(true);
    setNewBelowCount(0);
    prevCountRef.current = 0;
    lastMsgIdRef.current = null;
    didInitialScrollRef.current = false;
    lastMarkedMessageIdRef.current = null;
    loadingOlderRef.current = false;
  }, [conversationId, currentUserId]);

  // Preserve the opening cursor while marking newer rows read in the background.
  const [opening, setOpening] = useState<{ scope: object; at: string | null }>();
  const readAt = viewerMembership?.lastReadAt;
  const openingReadAt = opening?.scope === scope ? opening.at : readAt;
  useLayoutEffect(() => {
    if (showThread && viewerMembership && opening?.scope !== scope) {
      setOpening({ scope, at: viewerMembership.lastReadAt });
    }
  }, [scope, opening, showThread, viewerMembership]);

  // Membership is resolved alongside the thread before loading is released,
  // preventing a departed viewer from briefly seeing an enabled composer
  // while a second request catches up.
  useLayoutEffect(() => {
    if (!viewerMembership) return;
    setMuted(viewerMembership.isMuted);
    setLeftAt(viewerMembership.leftAt);
  }, [viewerMembership]);

  const newest = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender_id !== currentUserId) return messages[i];
    }
  }, [messages, currentUserId]);

  const queueRead = useChatReadReceipt(conversationId, currentUserId);
  const markNewestRead = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!showThread || !conversationId || !newest || !container || !isChatNearBottom(container, 96) ||
        document.visibilityState !== 'visible' || (readAt && compareChatTime(newest.created_at, readAt) <= 0)) return;
    const marker = `${conversationId}:${newest.id}`;
    if (lastMarkedMessageIdRef.current === marker) return;
    lastMarkedMessageIdRef.current = marker;
    queueRead(() => {
      void markRead(conversationId, newest.created_at).then((success) => {
        if (!success && lastMarkedMessageIdRef.current === marker) {
          lastMarkedMessageIdRef.current = null;
        }
      });
    });
  }, [conversationId, markRead, newest, queueRead, readAt, showThread]);

  const scrollToLatest = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollTo({ top: container.scrollHeight, behavior: reduceMotion ? 'auto' : behavior });
    setAtBottom(true);
    setNewBelowCount(0);
    markNewestRead();
  }, [markNewestRead, reduceMotion]);

  // Load older messages and keep the viewport anchored on the message the user
  // was looking at (prepending above the viewport would otherwise jump them).
  const handleLoadOlder = useCallback(async () => {
    const container = scrollContainerRef.current;
    if (!container || loadingOlderRef.current || loadingOlder || !hasMore) return;
    loadingOlderRef.current = true;
    const previousHeight = container.scrollHeight;
    const previousTop = container.scrollTop;
    try {
      await loadOlder();
      requestAnimationFrame(() => {
        if (activeScope.current !== scope) return;
        container.scrollTop = anchoredScrollTop(
          previousTop,
          previousHeight,
          container.scrollHeight,
        );
      });
    } finally {
      if (activeScope.current === scope) loadingOlderRef.current = false;
    }
  }, [hasMore, loadOlder, loadingOlder, scope]);

  const handleScroll = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    if (container.scrollTop < 72 && hasMore && !loadingOlderRef.current) {
      void handleLoadOlder();
    }
    const nearBottom = isChatNearBottom(container, 96);
    setAtBottom(nearBottom);
    if (nearBottom) {
      setNewBelowCount(0);
      markNewestRead();
    }
  }, [handleLoadOlder, hasMore, markNewestRead]);

  // Only advance the read marker while this tab is visible and the user is at
  // the latest messages. Incoming rows must remain unread when someone is
  // reviewing history or the app is backgrounded.
  useEffect(() => {
    if (atBottom) markNewestRead();
  }, [atBottom, markNewestRead]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && atBottom) markNewestRead();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [atBottom, markNewestRead]);

  // Keep the same bottom-anchored bubble in view when the visual viewport or
  // composer changes height. This is the key keyboard-open/close behavior in
  // iOS, Android, and their Capacitor webviews.
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!showThread || !container || typeof ResizeObserver === 'undefined') return;

    let previousHeight = container.clientHeight;
    let frame = 0;
    const observer = new ResizeObserver(() => {
      const nextHeight = container.clientHeight;
      if (nextHeight === previousHeight) return;
      if (!didInitialScrollRef.current) {
        previousHeight = nextHeight;
        return;
      }

      const previousTop = container.scrollTop;
      const previousClientHeight = previousHeight;
      previousHeight = nextHeight;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const current = scrollContainerRef.current;
        if (!current) return;
        current.scrollTop = viewportResizeAnchoredScrollTop(
          previousTop,
          previousClientHeight,
          current.clientHeight,
          current.scrollHeight,
        );
        const nearBottom = isChatNearBottom(current, 96);
        setAtBottom(nearBottom);
        if (nearBottom) setNewBelowCount(0);
      });
    });

    observer.observe(container);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [conversationId, showThread]);

  // Open at the unread boundary. Keep positioning inside the pane, including
  // when the first unread is near the end of a long conversation.
  useLayoutEffect(() => {
    if (!showThread || didInitialScrollRef.current) return;
    const container = scrollContainerRef.current;
    if (!container || !messages.length) return;
    didInitialScrollRef.current = true;
    prevCountRef.current = messages.length;
    lastMsgIdRef.current = messages.at(-1)?.id ?? null;
    const unread = container.querySelector<HTMLElement>('[data-chat-unread]');
    container.scrollTop = unread
      ? container.scrollTop + unread.getBoundingClientRect().top - container.getBoundingClientRect().top - 12
      : container.scrollHeight;
    setAtBottom(isChatNearBottom(container));
  }, [messages, showThread]);

  // After the initial jump, only auto-scroll on genuinely NEW messages, and
  // only when it won't yank the user out of older history they're reading:
  // their own outgoing message, or when they're already near the bottom.
  useLayoutEffect(() => {
    const container = scrollContainerRef.current;
    if (!container || !didInitialScrollRef.current) return;
    const prevCount = prevCountRef.current;
    prevCountRef.current = messages.length;
    const last = messages[messages.length - 1];
    const tailChanged = last?.id !== lastMsgIdRef.current;
    lastMsgIdRef.current = last?.id ?? null;
    if (messages.length <= prevCount) return; // status/edit change, not a new msg
    if (!tailChanged) return; // grew via a prepend (load older), not a new message
    const lastIsMine = last?.sender_id === currentUserId;
    if (lastIsMine || atBottom) {
      scrollToLatest('auto');
    } else {
      setNewBelowCount((count) => count + Math.max(1, messages.length - prevCount));
    }
  }, [atBottom, currentUserId, messages, scrollToLatest]);

  // Keep the composer ready for back-to-back sends during acknowledgement.
  const handleSend = () => {
    const text = newMessage.trim();
    if (!text || restricted || leftAt || privacy.isPending || privacy.isError || !currentUserId || !participant) return;
    setNewMessage('');
    void stopTyping();
    inputRef.current?.focus();
    void sendMessage(text);
  };

  const handleInputChange = (value: string) => {
    setNewMessage(value);
    if (value.trim()) void startTyping(currentUserDisplayName);
    else void stopTyping();
  };

  const toggleMute = async () => {
    if (!conversationId || !currentUserId || muteRequest.current === scope) return;
    muteRequest.current = scope;
    const next = !muted;
    setMuted(next);
    try {
      const { error } = await withAuthDeadline(signal => supabase
        .from('conversation_participants')
        .update({ is_muted: next })
        .eq('conversation_id', conversationId)
        .eq('user_id', currentUserId).abortSignal(signal));
      if (error) throw error;
      if (activeScope.current === scope) toast.success(next ? 'Conversation muted' : 'Conversation unmuted');
    } catch {
      if (activeScope.current !== scope) return;
      setMuted(!next);
      toast.error('Failed to update mute');
    } finally {
      if (muteRequest.current === scope) muteRequest.current = null;
    }
  };

  const leaveConversation = async () => {
    if (!conversationId || !currentUserId) return;
    try {
      const { error } = await withAuthDeadline(signal => supabase
        .from('conversation_participants')
        .update({ left_at: new Date().toISOString() })
        .eq('conversation_id', conversationId)
        .eq('user_id', currentUserId).abortSignal(signal));
      if (error) throw error;
      if (activeScope.current !== scope) return;
      toast.success('You left the conversation');
      navigate('/player/messages');
    } catch {
      if (activeScope.current === scope) toast.error('Failed to leave. Please try again.');
    }
  };

  const doBlock = async () => {
    if (!participant?.id) return;
    const ok = await block(participant.id);
    if (ok && activeScope.current === scope) navigate('/player/messages');
  };

  const submitReport = async () => {
    if (!participant?.id || !reportReason.trim()) {
      toast.error('Please pick a reason');
      return;
    }
    const ok = await reportUser({
      reportedUserId: participant.id,
      reason: reportReason,
      conversationId: conversationId || undefined,
    });
    if (ok && activeScope.current === scope) { setReportOpen(false); setReportReason(''); }
  };

  const name = participant?.display_name || participant?.full_name || 'Player';

  if (loading) {
    return (
      <div role="status" aria-label="Loading conversation" className="mx-auto flex h-[100dvh] w-full max-w-[1000px] flex-col bg-card sm:border-x sm:border-border/70" style={paneStyle}>
        <div className="flex h-[68px] items-center gap-3 border-b border-border/60 bg-primary/5 px-3 sm:px-5">
          <Skeleton className="h-11 w-11 rounded-full" />
          <Skeleton className="h-5 w-36" />
        </div>
        <div className="flex-1 p-4 space-y-4">
          <Skeleton className="h-12 w-48 ml-auto" />
          <Skeleton className="h-12 w-56" />
        </div>
      </div>
    );
  }

  if (loadError && !participant) {
    return (
      <div className="mx-auto mt-5 max-w-lg rounded-2xl border border-border/70 bg-card px-4 py-12 text-center" role="status">
        <h2 className="text-lg font-medium">Conversation couldn't load</h2>
        <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
        <div className="mt-4 flex justify-center gap-2">
          <Button variant="outline" onClick={chatReturn.goBack}>Back to {chatReturn.label}</Button>
          <Button className={socialPrimaryAction} disabled={refreshing} onClick={() => void refetch()}>{refreshing ? 'Retrying…' : 'Try again'}</Button>
        </div>
      </div>
    );
  }

  // Invalid conversation id, or one this user isn't a participant of
  // (RLS returns zero rows for both). Previously this rendered an
  // empty chat headed "Player" with no indication anything was wrong.
  if (notFound) {
    return (
      <div className="mx-auto mt-5 max-w-lg rounded-2xl border border-border/70 bg-card px-4 py-12 text-center">
        <h2 className="text-lg font-medium">Conversation not found</h2>
        <p className="text-sm text-muted-foreground mt-1">
          This conversation doesn't exist or you no longer have access to it.
        </p>
        <Button onClick={chatReturn.goBack} variant="outline" className="mt-4 h-11 rounded-xl">
          Back to {chatReturn.label}
        </Button>
      </div>
    );
  }

  const sendDisabled = !!restricted || !!leftAt || privacy.isPending || privacy.isError || !currentUserId || !participant;
  const restrictedBanner = leftAt
    ? 'You are no longer in this conversation.'
    : privacy.isPending ? 'Checking messaging settings…' : restricted;

  return (
    <div className="relative z-40 mx-auto flex h-[100dvh] w-full max-w-[1000px] flex-col overflow-hidden bg-card sm:border-x sm:border-border/70" style={paneStyle}>
      <header className="player-toolbar shrink-0 pb-2.5 [padding-top:calc(0.625rem+env(safe-area-inset-top))]">
        <h1 className="sr-only">Chat with {name}</h1>
        <div className="flex w-full items-center gap-1.5 px-1.5 sm:gap-4 sm:px-5">
          <Button
            variant="ghost"
            onClick={chatReturn.goBack}
            className="h-11 w-11 shrink-0 gap-2 rounded-full p-0 text-white hover:bg-white/10 hover:text-white sm:w-auto sm:px-3"
            aria-label={`Back to ${chatReturn.label}`}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
            <span className="hidden text-xs sm:inline">{chatReturn.label}</span>
          </Button>

          <button
            type="button"
            onClick={() => participant?.id && navigate(`/profile/${participant.id}`)}
            className="group/contact flex min-h-11 min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={`View ${name}'s profile`}
          >
            <Avatar className="h-11 w-11 ring-1 ring-white/20">
              <AvatarImage src={participant?.avatar_url || undefined} />
              <AvatarFallback className="bg-white/10 font-display text-sm font-semibold text-white">{getInitials(name)}</AvatarFallback>
            </Avatar>
            <span className="min-w-0">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate font-display text-base font-semibold tracking-tight group-hover/contact:underline">{name}</span>
                {muted && <BellOff className="h-3.5 w-3.5 shrink-0 text-white/70" aria-label="Muted" />}
              </span>
              <span role="status" className="block truncate text-xs text-white/75">
                {connection === 'offline' ? 'Offline' : connection === 'reconnecting' ? 'Reconnecting…' :
                  typingUsers.length ? <span className="font-medium text-primary">Typing…</span> :
                    participant?.current_rating != null ? `${participant.current_rating.toFixed(2)} rating` : 'View profile'}
              </span>
            </span>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full text-white hover:bg-white/10 hover:text-white" aria-label="Conversation options">
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem onClick={toggleMute}>
              {muted ? <Bell className="h-4 w-4 mr-2" /> : <BellOff className="h-4 w-4 mr-2" />}
              {muted ? 'Unmute notifications' : 'Mute notifications'}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => setReportOpen(true)}>
              <Flag className="h-4 w-4 mr-2" /> Report user
            </DropdownMenuItem>
            <DropdownMenuSeparator />

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive focus:text-destructive">
                  <Shield className="h-4 w-4 mr-2" /> Block user
                </DropdownMenuItem>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Block {name}?</AlertDialogTitle>
                  <AlertDialogDescription>
                    They won't be able to message you or add you to groups. You will not get notifications from them. You can unblock from Settings.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={doBlock} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                    Block
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>

            <AlertDialog>
              <AlertDialogTrigger asChild>
                <DropdownMenuItem onSelect={(e) => e.preventDefault()}>
                  <UserX className="h-4 w-4 mr-2" /> Leave conversation
                </DropdownMenuItem>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Leave this conversation?</AlertDialogTitle>
                  <AlertDialogDescription>
                    You won't be able to send messages here unless a new conversation is started.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={leaveConversation}>Leave</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {(loadError || privacy.isError) && (
        <div role="status" className="flex items-center justify-between gap-3 border-b border-border/30 px-4 py-2 text-xs text-muted-foreground">
          <span>{privacy.isError ? "Messaging settings couldn't load." : "Messages couldn't refresh. Your conversation is still here."}</span>
          <Button variant="ghost" size="sm" disabled={refreshing || privacy.isFetching} onClick={() => { if (privacy.isError) void privacy.refetch(); if (loadError) void refetch(); }}>Try again</Button>
        </div>
      )}
      <div className="chat-canvas relative min-h-0 flex-1 bg-background">
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label={`Conversation with ${name}`}
          className="h-full touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain px-3 pb-5 pt-4 [overflow-anchor:none] sm:px-6"
        >
          <div className="pulse-thread mx-auto flex min-h-full w-full max-w-[820px] flex-col">
            {hasMore && (
              <div className="flex justify-center pb-2">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-11 rounded-full text-xs text-muted-foreground"
                  onClick={handleLoadOlder}
                  disabled={loadingOlder}
                >
                  {loadingOlder ? 'Loading…' : 'Load earlier messages'}
                </Button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="flex flex-1 items-center justify-center">
                <SocialEmptyState icon={MessageCircle} title="Start the conversation" description={sendDisabled ? 'New messages will appear here.' : `Send your first message to ${name}.`} />
              </div>
            )}
            <MessageThread
              messages={messages}
              currentUserId={currentUserId}
              participant={participant}
              name={name}
              retryMessage={retryMessage}
              openingReadAt={openingReadAt}
            />

          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-10 flex justify-center">
          <AnimatePresence>
            {!atBottom && <motion.button
              type="button"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              onClick={() => scrollToLatest()}
              className="pointer-events-auto flex min-h-11 items-center gap-1.5 rounded-full border border-border/70 bg-card px-3.5 text-xs font-semibold text-foreground shadow-lg transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={newBelowCount > 0 ? `${newBelowCount} new messages. Jump to latest` : 'Jump to latest message'}
            >
              <ArrowDown className="h-3.5 w-3.5 text-primary" />
              {newBelowCount > 0 ? `${newBelowCount} new` : 'Latest'}
            </motion.button>}
          </AnimatePresence>
        </div>
      </div>

      {restrictedBanner && (
        <div className="px-4 py-2 text-center text-xs text-muted-foreground bg-muted/40 border-t border-border/30">
          <div className="mx-auto max-w-[820px]">{restrictedBanner}</div>
        </div>
      )}

      <div className="shrink-0 border-t border-border/60 bg-card">
        <MessageComposer
          ref={inputRef}
          value={newMessage}
          onChange={handleInputChange}
          onBlur={() => void stopTyping()}
          onSubmit={handleSend}
          sending={false}
          disabled={!!sendDisabled}
          placeholder={sendDisabled && !privacy.isPending ? 'Messaging unavailable' : 'Type a message…'}
          sendLabel="Send message"
          className="mx-auto w-full max-w-[820px] border-t-0 bg-transparent px-3 pt-3 sm:px-5"
          inputClassName="min-h-11 rounded-[1.35rem] border-border/75 bg-muted/40 px-4 py-2.5 text-base shadow-none focus-visible:ring-2 focus-visible:ring-primary/40"
          sendButtonClassName={cn(socialPrimaryAction, 'chat-send h-11 w-11 rounded-full')}
        />
      </div>


      <Dialog open={reportOpen} onOpenChange={setReportOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Report {name}</DialogTitle>
            <DialogDescription>
              Tell us what's wrong. Our team will review this report.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2">
              {['Harassment', 'Spam', 'Inappropriate', 'Other'].map(r => (
                <Button
                  key={r}
                  type="button"
                  variant={reportReason === r ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setReportReason(r)}
                >
                  {r}
                </Button>
              ))}
            </div>
            <Textarea
              placeholder="Additional details (optional)"
              onChange={(e) => setReportReason(prev => prev.includes(':') ? `${prev.split(':')[0]}: ${e.target.value}` : `${prev || 'Other'}: ${e.target.value}`)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReportOpen(false)}>Cancel</Button>
            <Button onClick={submitReport}>Submit report</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
