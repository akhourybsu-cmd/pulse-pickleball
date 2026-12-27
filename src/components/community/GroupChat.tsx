import { useViewState } from "@/hooks/useNavigationTrail";
import { useState, useRef, useEffect, useLayoutEffect, memo, useMemo, useCallback } from 'react';
import { useRegisterActiveContext } from '@/contexts/ActiveViewContext';

import { Send, Loader2, Image as ImageIcon, Pin, X, ArrowDown, MessageCircle, ArrowLeft, QrCode, Zap } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Progress } from '@/components/ui/progress';
import { useGroupChat } from '@/hooks/useGroupChat';
import type { ChatConnection } from '@/lib/chat/liveSync';
import { compareChatTime } from '@/lib/chat/history';
import { groupMessageKey } from '@/lib/chat/groupMessageState';
import { useChatViewport, useChatComposerSize } from '@/hooks/useChatViewport';
import { useChatReadReceipt } from '@/hooks/useChatReadReceipt';
import { useTypingIndicator } from '@/hooks/useTypingIndicator';
import { useImageUpload } from '@/hooks/useImageUpload';
import { ChatMessage } from './ChatMessage';
import { TypingIndicator } from './TypingIndicator';
import { OnlineIndicator } from './OnlineIndicator';
import { ImageLightbox } from './ImageLightbox';
import { cn } from '@/lib/utils';
import {
  anchoredScrollTop,
  isChatNearBottom,
} from '@/lib/chat/scroll';
import { isSameSenderRun } from '@/lib/chat/grouping';
import { useAuthState } from '@/hooks/useAuthState';
import { CommunityLoadError } from './CommunityLoadError';
import { VenueBrandMark, type VenueIdentity } from '@/components/venue/VenueBrandMark';

interface GroupChatProps {
  groupId: string;
  currentUserId: string | null;
  // Presence props passed from parent to avoid duplicate subscriptions
  onlineCount?: number;
  isConnected?: boolean;
  connection?: ChatConnection;
  /** Whether the viewer is owner/moderator — unlocks Pin in the message menu. */
  isAdmin?: boolean;
  /**
   * Snapshot of the viewer's membership.last_chat_read_at before this chat
   * became active. It places the unread divider without letting a feed visit
   * clear unseen messages.
   */
  lastReadAt?: string | null;
  /** False while a force-mounted chat tab is hidden. */
  isActive?: boolean;
  /** Optional branded thread title for an immersive venue-chat entry. */
  title?: string;
  subtitle?: string;
  avatarUrl?: string | null;
  venueIdentity?: VenueIdentity;
  /** Adds an in-thread back control when chat owns the full viewport. */
  onBack?: () => void;
  /** Enables safe-area header treatment and focus/viewport locking. */
  immersive?: boolean;
  /** False when venue/community settings make the thread read-only for this viewer. */
  canSendMessages?: boolean;
  communityLayout?: boolean;
  headerAction?: React.ReactNode;
  circle?: boolean;
  onInvite?: () => void;
}

export const GroupChat = memo(function GroupChat(props: GroupChatProps) {
  // Keep drafts, attachments, read markers and scroll state local to each viewer.
  return <GroupThread key={`${props.groupId}:${props.currentUserId}`} {...props} />;
});

function GroupThread({
  groupId,
  currentUserId,
  onlineCount = 0,
  isConnected = false,
  connection = 'ready',
  isAdmin = false,
  lastReadAt = null,
  isActive = true,
  title,
  subtitle,
  avatarUrl,
  venueIdentity,
  onBack,
  immersive = false,
  canSendMessages = true,
  communityLayout = false,
  headerAction,
  circle = false,
  onInvite,
}: GroupChatProps) {
  const {
    messages, loading, isError, refetch, hasOlder, loadingOlder, loadOlder,
    sendMessage, retryMessage, deleteMessage, editMessage, togglePinMessage, toggleReaction,
  } = useGroupChat(groupId);
  const { typingUsers, startTyping, stopTyping } = useTypingIndicator(isActive ? groupId : undefined);
  const { profile: authProfile } = useAuthState();
  // Force-mounted tabs stay in the DOM to preserve scroll position, so only
  // suppress notifications while the chat is actually the visible tab.
  useRegisterActiveContext([isActive && groupId ? `group:${groupId}` : null]);


  const [newMessage, setNewMessage] = useViewState(`group-draft:${currentUserId}:${groupId}`, '');
  const submittedDraft = useRef(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const [pendingImagePreview, setPendingImagePreview] = useState<string | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [pinnedDismissed, setPinnedDismissed] = useState(false);
  const [atBottom, setAtBottom] = useState(true);
  const [newBelowCount, setNewBelowCount] = useState(0);

  const reduceMotion = useReducedMotion();
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const initialPositionedFor = useRef<string | null>(null);
  const previousLastMessageId = useRef<string | null>(null);
  const loadingOlderRef = useRef(false);
  const lastMarkedMessageId = useRef<string | null>(null);

  const { uploadImage, uploading, progress } = useImageUpload({
    bucket: 'group-message-images',
    folder: groupId,
  });
  const userDisplayName = authProfile?.display_name || authProfile?.full_name || 'Member';

  // Build a preview URL when an image is staged.
  useEffect(() => {
    if (!pendingImage) {
      setPendingImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(pendingImage);
    setPendingImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingImage]);

  // Identify the pinned message and the first unread index in one pass.
  const pinnedMessage = useMemo(
    () => messages.find((m) => m.is_pinned),
    [messages],
  );

  // Dismissing one announcement must not hide the next message an admin pins.
  useEffect(() => {
    setPinnedDismissed(false);
  }, [pinnedMessage?.id]);

  const [openingReadAt] = useState(lastReadAt);
  const firstUnreadIndex = useMemo(() => {
    if (!openingReadAt) return -1;
    return messages.findIndex(
      (m) => compareChatTime(m.created_at, openingReadAt) > 0 && m.user_id !== currentUserId,
    );
  }, [messages, openingReadAt, currentUserId]);
  const isNearBottom = useCallback((element: HTMLDivElement) => isChatNearBottom(element), []);

  const newest = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].user_id !== currentUserId && !messages[i]._clientId) return messages[i];
    }
  }, [messages, currentUserId]);

  const queueRead = useChatReadReceipt(groupId, currentUserId);
  const markChatRead = useCallback(() => {
    if (
      !currentUserId ||
      !isActive ||
      (typeof document !== 'undefined' && document.visibilityState !== 'visible')
    ) return;
    if (!newest || newest.id === lastMarkedMessageId.current ||
        !scrollRef.current || !isNearBottom(scrollRef.current) ||
        (lastReadAt && compareChatTime(newest.created_at, lastReadAt) <= 0)) return;
    lastMarkedMessageId.current = newest.id;

    queueRead(() => {
      void supabase
        .from('group_members')
        .update({ last_chat_read_at: newest.created_at })
        .eq('group_id', groupId)
        .eq('user_id', currentUserId)
        .or(`last_chat_read_at.is.null,last_chat_read_at.lt.${newest.created_at}`)
        .then(({ error }) => {
          if (error) {
            if (newest.id === lastMarkedMessageId.current) lastMarkedMessageId.current = null;
            console.error('Could not update chat read position:', error);
          }
        });
    });
  }, [currentUserId, groupId, isActive, isNearBottom, lastReadAt, newest, queueRead]);

  const scrollToLatest = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const element = scrollRef.current;
    if (!element) return;
    element.scrollTo({ top: element.scrollHeight, behavior: reduceMotion ? 'auto' : behavior });
    setAtBottom(true);
    setNewBelowCount(0);
    markChatRead();
  }, [markChatRead, reduceMotion]);

  useChatViewport(scrollRef, isActive && !loading && messages.length > 0, atBottom);
  useChatComposerSize(textareaRef, newMessage, 120);

  const loadOlderAnchored = useCallback(async () => {
    const element = scrollRef.current;
    if (!element || loadingOlderRef.current || loadingOlder || !hasOlder) return;
    loadingOlderRef.current = true;
    const previousHeight = element.scrollHeight;
    const previousTop = element.scrollTop;

    try {
      await loadOlder();
      requestAnimationFrame(() => {
        const current = scrollRef.current;
        if (!current) return;
        current.scrollTop = anchoredScrollTop(previousTop, previousHeight, current.scrollHeight);
      });
    } finally {
      loadingOlderRef.current = false;
    }
  }, [hasOlder, loadOlder, loadingOlder]);

  const handleScroll = useCallback(() => {
    const element = scrollRef.current;
    if (!element) return;
    const nearBottom = isNearBottom(element);
    if (nearBottom) {
      markChatRead();
      setNewBelowCount(0);
    }
    setAtBottom(nearBottom);

    if (element.scrollTop < 72 && hasOlder && !loadingOlder) {
      void loadOlderAnchored();
    }
  }, [hasOlder, isNearBottom, loadOlderAnchored, loadingOlder, markChatRead]);

  useLayoutEffect(() => {
    const container = scrollRef.current;
    if (!container || loading || !isActive || initialPositionedFor.current === groupId) return;
    initialPositionedFor.current = groupId;
    const unread = container.querySelector<HTMLElement>('[data-chat-unread]');
    container.scrollTop = unread
      ? container.scrollTop + unread.getBoundingClientRect().top - container.getBoundingClientRect().top - 12
      : container.scrollHeight;
    setAtBottom(isNearBottom(container));
    previousLastMessageId.current = messages.length ? groupMessageKey(messages[messages.length - 1]) : null;
  }, [groupId, isActive, isNearBottom, loading, messages]);

  // A confirmation, prepend or deletion must not steal focus or increment
  // the count of new messages below the reader.
  useLayoutEffect(() => {
    const tail = messages.at(-1);
    if (!tail || !isActive || initialPositionedFor.current !== groupId) return;
    const previousId = previousLastMessageId.current;
    previousLastMessageId.current = groupMessageKey(tail);
    if (previousId === previousLastMessageId.current) return;
    const index = messages.findIndex(row => groupMessageKey(row) === previousId);
    if (previousId && index < 0) return;
    if (tail.user_id === currentUserId || atBottom) {
      // Pin in this commit. A fast echo can supersede a queued animation frame.
      scrollToLatest('auto');
      return;
    }
    setNewBelowCount(count => count + messages.length - index - 1);
  }, [atBottom, currentUserId, groupId, isActive, messages, scrollToLatest]);

  useEffect(() => {
    if (!isActive || !atBottom) return;
    markChatRead();
    document.addEventListener('visibilitychange', markChatRead);
    return () => document.removeEventListener('visibilitychange', markChatRead);
  }, [atBottom, isActive, markChatRead]);

  const handleSend = async () => {
    if (!canSendMessages) return;
    const trimmed = newMessage.trim();
    if ((!trimmed && !pendingImage) || uploading || submittedDraft.current) return;
    // Guard two events on one draft without locking the next message on a slow connection.
    submittedDraft.current = true;
    setQuickOpen(false);

    // Clear the caption immediately, but keep an attachment preview visible
    // throughout upload so progress never disappears behind a blank composer.
    const stagedImage = pendingImage;
    const content = trimmed;
    setNewMessage('');
    stopTyping();

    let imageUrl: string | undefined;
    if (stagedImage) {
      const result = await uploadImage(stagedImage);
      if (!result) {
        // Upload errors should not eat a caption or force the member to choose
        // the image again. Restore the complete draft for a one-tap retry.
        submittedDraft.current = false;
        setNewMessage(content);
        setPendingImage(stagedImage);
        return; // toast surfaced inside hook
      }
      imageUrl = result.url;
      setPendingImage(null);
    }

    // sendMessage applies the optimistic bubble immediately via React Query.
    sendMessage(content, imageUrl).catch(() => {/* error toast handled in hook */});
    textareaRef.current?.focus({ preventScroll: true });
  };


  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    submittedDraft.current = false;
    setQuickOpen(false);
    setNewMessage(e.target.value);
    if (e.target.value.trim()) {
      startTyping(userDisplayName);
    } else {
      stopTyping();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!e.repeat) void handleSend();
    }
  };

  const handleComposerFocus = () => {
    const element = scrollRef.current;
    if (!element) return;
    const shouldFollowLatest = isNearBottom(element);
    requestAnimationFrame(() => {
      if (shouldFollowLatest) scrollToLatest('auto');
    });
  };

  const handlePickImage = () => fileInputRef.current?.click();
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      submittedDraft.current = false;
      setQuickOpen(false);
      setPendingImage(file);
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const messageRows = useMemo(() => messages.map((message, index) => {
    const isOwn = message.user_id === currentUserId;
    const isFirstInGroup = index === firstUnreadIndex || !isSameSenderRun(messages[index - 1], message);
    const isLastInGroup = index + 1 === firstUnreadIndex || !isSameSenderRun(message, messages[index + 1]);
    const previousMessageDate = index > 0 ? messages[index - 1].created_at : undefined;
    return (
      <ChatMessage
        key={groupMessageKey(message)}
        message={message}
        isOwn={isOwn}
        animateEntry={index === messages.length - 1}
        showAvatar={!isOwn && isLastInGroup}
        showHeader={isFirstInGroup}
        isLastInGroup={isLastInGroup}
        showDateSeparator={index === 0}
        previousMessageDate={previousMessageDate}
        canPin={isAdmin || isOwn}
        isFirstUnread={index === firstUnreadIndex}
        onEdit={editMessage}
        onDelete={deleteMessage}
        onTogglePin={togglePinMessage}
        onImageClick={setLightboxImage}
        onRetry={retryMessage}
        onReactionAdd={toggleReaction}
      />
    );
  }), [
    messages, currentUserId, firstUnreadIndex, isAdmin, editMessage, deleteMessage,
    togglePinMessage, retryMessage, toggleReaction,
  ]);

  if (isError && messages.length === 0) return <div className="p-4">
    {onBack && <Button variant="ghost" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" />Back from chat</Button>}<CommunityLoadError subject="the conversation" onRetry={refetch} /></div>;

  if (loading) {
    return (
      <div className="flex-1 flex flex-col p-4 gap-4">
        <Skeleton className="flex-1 w-full" />
        <Skeleton className="h-11 w-full" />
      </div>
    );
  }

  const status = connection === 'offline' ? 'Offline' : connection === 'reconnecting' ? 'Reconnecting…' : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <div
        className={cn(
          'flex shrink-0 items-center gap-2.5 border-b border-border/60 bg-background/95 px-3 backdrop-blur-sm',
          immersive
            ? 'min-h-14 pb-2.5 [padding-top:calc(0.625rem+env(safe-area-inset-top))]'
            : 'h-11 px-4',
          communityLayout && 'club-chat-header',
        )}
      >
        {onBack && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBack}
            className="h-11 w-11 shrink-0 rounded-full"
            aria-label="Back from chat"
          >
            <ArrowLeft className="h-[18px] w-[18px]" />
          </Button>
        )}

        {onInvite ? (
          <Button type="button" variant="ghost" size="icon" onClick={onInvite} aria-label="Invite players by link or QR code"
            className="pulse-press h-11 w-11 shrink-0 rounded-2xl bg-primary/20 text-foreground hover:bg-primary/30">
            <QrCode className="h-5 w-5" aria-hidden />
          </Button>
        ) : venueIdentity ? <VenueBrandMark {...venueIdentity} className="h-9 w-9 bg-muted text-[36px] text-foreground ring-1 ring-border/70" /> : title ? (
          <Avatar className="h-9 w-9 shrink-0 rounded-xl ring-1 ring-border/70">
            <AvatarImage src={avatarUrl || undefined} alt="" />
            <AvatarFallback className="rounded-xl bg-primary/10 text-xs font-bold text-foreground">
              {title.trim().slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ) : (
          <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
        )}

        <div className="min-w-0 flex-1">
          {(title || (!typingUsers.length && !status)) && (
            <p className="truncate text-sm font-semibold tracking-tight">
              {title || 'Community chat'}
            </p>
          )}
          {status ? (
            <p className="truncate text-xs font-medium" role="status">{status}</p>
          ) : typingUsers.length > 0 ? (
            <TypingIndicator typingUsers={typingUsers} />
          ) : title && (
            <p className="truncate text-xs text-muted-foreground">
              {subtitle || 'Group chat'} · {isConnected ? `${onlineCount} online` : 'Connecting…'}
            </p>
          )}
        </div>

        {!title && !status && (
          <div className="ml-auto flex items-center gap-1.5">
            <OnlineIndicator isOnline={isConnected} size="sm" showPulse={false} />
            <span className="text-xs text-muted-foreground">
              {isConnected ? `${onlineCount} online` : 'Connecting...'}
            </span>
          </div>
        )}
        {headerAction ?? (title && !status && (
          <OnlineIndicator isOnline={isConnected} size="sm" showPulse={false} />
        ))}
      </div>

      {/* Pinned banner — sticks to the top of the chat. Single pinned
          message is enforced by set_group_message_pin (a new pin
          implicitly unpins the previous one in the same group). */}
      <AnimatePresence>
        {pinnedMessage && !pinnedDismissed && (
          <motion.div
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }}
            className="border-b border-primary/20 bg-primary/5"
          >
            <div className="flex items-start gap-2 px-4 py-2.5">
              <Pin className="h-3.5 w-3.5 text-primary mt-0.5 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-primary mb-0.5">
                  Pinned by {pinnedMessage.profile?.display_name || pinnedMessage.profile?.full_name || 'a member'}
                </div>
                <div className="text-sm text-foreground/90 line-clamp-2">
                  {pinnedMessage.content || (pinnedMessage.image_url ? '📷 Image' : '')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPinnedDismissed(true)}
                aria-label="Hide pinned message"
                className="text-muted-foreground/60 hover:text-foreground flex-shrink-0"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-relevant="additions text"
          aria-label={`${title || 'Community chat'} messages`}
          tabIndex={0}
          className="venue-chat-messages chat-canvas h-full touch-pan-y overflow-x-hidden overflow-y-auto overscroll-contain bg-background px-3 py-4 [overflow-anchor:none] sm:px-5"
        >
          {messages.length > 0 && (
            <div className="flex min-h-7 items-center justify-center pb-3">
              {loadingOlder ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading earlier messages" />
              ) : hasOlder ? (
                <button
                  type="button"
                  onClick={() => void loadOlderAnchored()}
                  className="rounded-full px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  Earlier messages
                </button>
              ) : (
                <span className="text-[11px] text-muted-foreground/60">Start of conversation</span>
              )}
            </div>
          )}

          {messages.length === 0 ? (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 7 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center h-full text-center"
          >
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-border/60 bg-muted/40">
                <MessageCircle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
            </div>
              <h3 className="mb-1 text-sm font-semibold">Start the conversation</h3>
            <p className="text-xs text-muted-foreground max-w-[200px]">
              {circle ? "Plan your next game or say hello to the crew." : "Share an update or say hello to the group."}
            </p>
            {onInvite && <Button variant="outline" className="mt-4 min-h-11 gap-2 rounded-full" onClick={onInvite}>
              <QrCode className="h-4 w-4" aria-hidden />Invite players
            </Button>}
          </motion.div>
        ) : (
          <div className="pulse-thread">
            <AnimatePresence initial={false}>
              {messageRows}
            </AnimatePresence>
          </div>
        )}

        </div>

        <AnimatePresence>
          {!atBottom && (
            <motion.button
              type="button"
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
              transition={{ duration: reduceMotion ? 0 : 0.18 }}
              onClick={() => scrollToLatest()}
              className="absolute bottom-3 left-1/2 z-10 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full border border-border/60 bg-background/95 px-3 py-1.5 text-xs font-semibold text-foreground shadow-lg backdrop-blur transition-colors hover:bg-muted"
            >
                <ArrowDown className="h-3.5 w-3.5 text-primary" />
                {newBelowCount > 0 ? `${newBelowCount} new` : 'Latest'}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {canSendMessages ? (
      <div className="relative z-20 shrink-0 border-t border-border/60 bg-background/95 px-3 pb-[calc(8px+env(safe-area-inset-bottom,0px))] pt-2 shadow-[0_-8px_24px_-20px_hsl(var(--foreground)/0.45)] backdrop-blur-sm">
        {/* Pending-image preview chip — sits above the textarea while a
            file is staged. Cancel removes it without sending. */}
        {pendingImagePreview && (
          <div className="flex items-center gap-2 mb-2 px-1">
            <div className="relative">
              <img
                src={pendingImagePreview}
                alt="Pending attachment"
                className="h-14 w-14 rounded-lg border border-border/40 bg-muted/30 object-contain"
              />
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                disabled={uploading}
                aria-label="Remove attachment"
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-foreground text-background shadow disabled:cursor-wait disabled:opacity-60"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
            {uploading ? (
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Uploading…</span>
                  <span className="text-muted-foreground tabular-nums">{progress}%</span>
                </div>
                <Progress value={progress} className="h-1.5" />
              </div>
            ) : (
              <span className="text-xs text-muted-foreground">Image attached</span>
            )}
          </div>
        )}

        {circle && !newMessage && !pendingImage && quickOpen && (
          <div role="group" aria-label="Choose a draft to edit before sending"
            className="pulse-panel-in mb-2 flex gap-2 overflow-x-auto overscroll-x-contain py-1">
            {[
              ["Who’s in?", "Who’s up for pickleball today?"],
              ["Need one more", "We need one more for doubles. Anyone in?"],
              ["What time?", "What time works for everyone?"],
              ["On my way", "On my way to the courts!"],
              ["Good games", "Good games today! Same time next week?"],
            ].map(([label, draft]) => <button key={label} type="button"
              className="pulse-press min-h-11 shrink-0 rounded-full bg-primary/15 px-4 text-sm font-semibold hover:bg-primary/25"
              onClick={() => {
                submittedDraft.current = false;
                setNewMessage(draft);
                setQuickOpen(false);
                textareaRef.current?.focus({ preventScroll: true });
              }}>{label}</button>)}
          </div>
        )}
        <div className="flex items-end gap-1.5">
          {circle && !newMessage && !pendingImage && <Button type="button" variant="ghost" size="icon"
            aria-label="Quick messages" aria-expanded={quickOpen}
            className={cn("pulse-press h-11 w-11 shrink-0 rounded-full", quickOpen ? "bg-primary text-primary-foreground" : "bg-primary/15")}
            onClick={() => setQuickOpen(value => !value)}>
            {quickOpen ? <X className="h-4 w-4" /> : <Zap className="h-4 w-4" />}
          </Button>}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={handlePickImage}
            disabled={uploading}
            aria-label="Attach an image"
            className="h-11 w-11 shrink-0 rounded-full text-muted-foreground hover:text-foreground"
          >
            <ImageIcon className="h-4 w-4" />
          </Button>

          <div className="min-w-0 flex-1">
            <Textarea
              ref={textareaRef}
              value={newMessage}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              onFocus={handleComposerFocus}
              onBlur={() => void stopTyping()}
              placeholder={pendingImage ? 'Add a caption (optional)…' : 'Message...'}
              aria-label={communityLayout || headerAction ? 'Message' : undefined}
              disabled={uploading}
              rows={1}
              enterKeyHint="send"
              autoCapitalize="sentences"
              spellCheck
              className="min-h-11 max-h-[120px] resize-none overflow-hidden rounded-[22px] border-border/75 bg-muted/40 px-4 py-2.5 text-base leading-5 shadow-none focus-visible:ring-2 focus-visible:ring-primary/40"
            />
          </div>

          <motion.div whileTap={reduceMotion ? undefined : { scale: 0.95 }}>
            <Button
              type="button"
              size="icon"
              onMouseDown={event => event.preventDefault()}
              onClick={handleSend}
              disabled={(!newMessage.trim() && !pendingImage) || uploading}
              aria-label="Send message"
              className="chat-send h-11 w-11 shrink-0 rounded-full"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-[18px] w-[18px]" />
              )}
            </Button>
          </motion.div>
        </div>
      </div>
      ) : (
        <div className="relative z-20 shrink-0 border-t border-border/60 bg-muted/25 px-4 pb-[calc(12px+env(safe-area-inset-bottom,0px))] pt-3 text-center">
          <p className="text-xs font-medium text-muted-foreground">Chat is read-only for members right now.</p>
        </div>
      )}

      {/* Lightbox for tapped chat images. */}
      <ImageLightbox src={lightboxImage} onClose={() => setLightboxImage(null)} />
    </div>
  );
}
