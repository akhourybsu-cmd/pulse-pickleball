import { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isToday, isThisWeek } from 'date-fns';
import { GroupNotificationSettingsSheet } from '@/components/community/GroupNotificationSettingsSheet';
import { JoinCircleDialog } from './JoinCircleDialog';
import { Link2, AlertCircle, ArrowUpRight, CheckCheck, UsersRound, Loader2, MessageCircle, PenSquare, RefreshCw, Search, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { useDialogSelection } from '@/components/ui/use-dialog-selection';
import { Button } from '@/components/ui/button';
import { SearchField } from '@/components/ui/search-field';
import { Skeleton } from '@/components/ui/skeleton';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';
import { filterConversations, inboxCount, inboxFilter, type InboxFilter, type SocialConversation } from '@/lib/social/inbox';
import { useSocialInbox } from '@/hooks/useSocialInbox';
import { useFriends } from '@/hooks/useFriends';
import { SocialEmptyState } from './_shared';
import { ConversationRow } from './ConversationRow';
import { MessageFriendPickerSheet } from '@/components/messaging/MessageFriendPickerSheet';

const PAGE_SIZE = 30;
export function SocialInbox() {
  const { conversations, loading, refreshing, error, markRead, setMuted, leaveConversation, refetch } = useSocialInbox();
  const { pendingRequests } = useFriends();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const filter = inboxFilter(params.get('filter'));
  const circles = filter === 'circles';
  const requestedShown = Number(params.get('shown'));
  const shown = Number.isSafeInteger(requestedShown) && requestedShown >= PAGE_SIZE ? Math.min(requestedShown, 10000) : PAGE_SIZE;
  const [settings, setSettings] = useState<SocialConversation | null>(null);
  const [joining, setJoining] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const composeButtonRef = useRef<HTMLButtonElement>(null);
  const { selected: leaving, displayed: leavingChat, select: setLeaving, afterClose } = useDialogSelection<SocialConversation>();
  const [saving, setSaving] = useState(false);
  const [leaveError, setLeaveError] = useState(false);
  const leaveLock = useRef(false);
  const change = (next: { query?: string; filter?: InboxFilter }) => {
    const copy = new URLSearchParams(params);
    if (next.query !== undefined) { if (next.query) copy.set('q', next.query); else copy.delete('q'); }
    if (next.filter !== undefined) { if (next.filter === 'all') copy.delete('filter'); else copy.set('filter', next.filter); }
    copy.delete('shown');
    setParams(copy, { replace: true, state: { preserveScroll: true } });
  };
  const showMore = () => {
    const copy = new URLSearchParams(params);
    copy.set('shown', String(shown + PAGE_SIZE));
    setParams(copy, { replace: true, preventScrollReset: true, state: { preserveScroll: true } });
  };
  const visible = useMemo(() => filterConversations(conversations, filter, query), [conversations, filter, query]);
  const unreadChats = conversations.filter(c => c.unreadCount > 0).length;
  const sections = useMemo(() => {
    const buckets: Record<string, SocialConversation[]> = { Today: [], 'This week': [], Earlier: [] };
    for (const conversation of visible.slice(0, shown)) {
      const date = new Date(conversation.lastActivityAt);
      buckets[isToday(date) ? 'Today' : isThisWeek(date, { weekStartsOn: 1 }) ? 'This week' : 'Earlier'].push(conversation);
    }
    return Object.entries(buckets).filter(([, items]) => items.length);
  }, [visible, shown]);
  const clearFilters = () => change({ query: '', filter: 'all' });
  const requestLeave = useCallback((id: string) => {
    setLeaving(conversations.find(c => c.id === id && c.type === 'dm') ?? null);
    setLeaveError(false);
  }, [conversations, setLeaving]);
  const confirmLeave = async () => {
    if (!leaving || leaveLock.current) return;
    leaveLock.current = true; setSaving(true); setLeaveError(false);
    try {
      if (await leaveConversation(leaving.id)) setLeaving(null);
      else setLeaveError(true);
    } catch { setLeaveError(true); }
    finally { leaveLock.current = false; setSaving(false); }
  };
  const filtered = !!query.trim() || filter !== 'all';
  return (
    <div className="grid min-w-0 gap-2 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-5">
      <aside aria-label="Connections" className="grid auto-cols-fr grid-flow-col gap-1.5 sm:flex sm:flex-wrap sm:gap-2 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:flex-col lg:self-start lg:border-l lg:border-border/70 lg:pl-4">
        <h2 className="hidden px-3 pb-1 pt-2 text-sm font-semibold lg:block">Connections</h2>
        {circles ? <QuickLink icon={Link2} label="Join with link" accent onClick={() => setJoining(true)} />
          : <QuickLink icon={UserPlus} label="Find players" accent onClick={() => navigate('/player/friends?connect=1')} />}
        {!circles && pendingRequests.length > 0 && <QuickLink icon={Users} label={`${pendingRequests.length} friend ${pendingRequests.length === 1 ? 'request' : 'requests'}`} onClick={() => navigate('/player/friends?tab=requests')} />}
        <QuickLink icon={UsersRound} label="Communities" onClick={() => navigate('/player/community')} />
      </aside>
      <JoinCircleDialog open={joining && circles} onOpenChange={setJoining} />
      <section aria-labelledby="social-inbox-title" className="min-w-0 lg:col-start-1 lg:row-start-1">
        <div className="space-y-1.5 pt-1 lg:space-y-2.5 lg:pt-0">
          <h2 id="social-inbox-title" className="sr-only font-display text-xl font-semibold tracking-tight lg:not-sr-only">{circles ? "Your circles" : "Inbox"}</h2>
          {circles && <p className="px-1 pb-1.5 text-sm leading-5 text-muted-foreground">Private group chats for your pickleball crew.</p>}
          <div className="flex items-center gap-2.5">
            <SearchField value={query} onValueChange={value => change({ query: value })} placeholder={circles ? "Search circles" : "Search chats"} aria-label={circles ? "Search circles" : "Search chats"}
              containerClassName="min-w-0 flex-1" className="h-11 rounded-full border-transparent bg-muted/75 text-base shadow-none sm:text-sm" />
            {!circles && <Button ref={composeButtonRef} onClick={() => setPickerOpen(true)} aria-label="New message" className="play-action h-11 w-11 shrink-0 gap-2 rounded-full p-0 sm:w-auto sm:px-4">
              <PenSquare className="h-[18px] w-[18px]" aria-hidden /><span className="sr-only sm:not-sr-only">New message</span>
            </Button>}
          </div>
          {!circles && <div role="group" aria-label="Filter conversations" className="flex flex-wrap justify-between gap-y-1 sm:justify-start sm:gap-x-1.5">
            {([['all', 'All'], ['unread', 'Unread'], ['direct', 'Direct'], ['groups', 'Groups'], ['muted', 'Muted']] as const).map(([value, label]) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => change({ filter: value })}
                className={cn('pulse-press inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-full px-1.5 text-xs font-semibold max-[359px]:gap-0.5 max-[359px]:px-0.5 max-[359px]:text-[11px] min-[380px]:px-2.5 min-[410px]:text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:px-3.5',
                  filter === value ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground')}>
                {label}{value === 'unread' && unreadChats > 0 && <span className="rounded-full bg-primary px-1.5 py-0.5 text-[10px] max-[379px]:px-1 text-[#1b1d21] tabular-nums">{inboxCount(unreadChats)}</span>}
              </button>
            ))}
          </div>}
        </div>
        {error && <div role="alert" className="mx-4 mt-4 flex items-center gap-3 rounded-xl border border-destructive/20 bg-destructive/5 px-3 text-sm sm:mx-5">
          <AlertCircle className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <p className="flex-1 py-3">{conversations.length ? "Some chats couldn't refresh. Your loaded conversations are still here." : "Couldn't load your chats. Please try again."}</p>
          <Button variant="ghost" className="min-h-11 shrink-0 px-2" disabled={refreshing || loading} onClick={refetch}>Retry</Button>
        </div>}
        <div key={filter} className="pulse-panel-in min-h-64 pb-3 pt-1.5">
          {loading && !conversations.length ? <div role="status" aria-label="Loading conversations" className="divide-y divide-border/30">
            {[0, 1, 2, 3].map(id => <div key={id} className="flex h-[88px] items-center gap-3 px-4 sm:px-6"><Skeleton className="h-12 w-12 shrink-0 rounded-full" /><div className="flex-1 space-y-2"><Skeleton className="h-3.5 w-2/5" /><Skeleton className="h-3 w-4/5" /></div></div>)}
          </div> : error && !conversations.length ? null : !visible.length ? (
            <SocialEmptyState icon={filter === 'unread' && !query ? CheckCheck : filtered ? Search : MessageCircle}
              title={query.trim() ? 'No matching conversations' : circles ? "Start your first circle" : filter === 'unread' ? "You're all caught up" : filtered ? 'No chats in this view' : 'No conversations yet'}
              description={query.trim() ? 'Try a name or words from the latest message.' : circles ? 'Name your chat, then invite players by link or QR code. You can add friends directly too.' : filter === 'unread' ? 'New messages will appear here.' : filtered ? 'Switch to All to see your conversations.' : 'Message a friend or tap New circle for a group chat.'}
              action={circles ? (query && <Button variant="outline" className="min-h-11 rounded-xl" onClick={() => change({ query: "" })}>Clear search</Button>) : filtered ? <Button variant="outline" className="min-h-11 rounded-xl" onClick={clearFilters}>Show all chats</Button> : undefined} />
          ) : <div className="space-y-3">
            {sections.map(([label, items]) => <section key={label} aria-label={label}>
              <h3 className="flex items-center gap-3 px-1 pt-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground after:h-px after:grow after:bg-border/70 sm:px-2">{label}</h3>
              <ul>{items.map(conversation => <ConversationRow key={conversation.type + ':' + conversation.id} conversation={conversation} showCircleLabel={!circles} onMarkRead={markRead} onToggleMute={setMuted} onCircleSettings={setSettings} onLeave={requestLeave} />)}</ul>
            </section>)}
            {visible.length > shown && <div className="px-4 sm:px-6"><Button variant="ghost" className="min-h-11 w-full rounded-xl" onClick={showMore}>Load more conversations</Button></div>}
          </div>}
        </div>
        {conversations.length > 0 && <div className="flex min-h-12 items-center justify-between gap-2 border-t border-border/40 px-4 text-[11px] text-muted-foreground sm:px-6">
          <span role="status">{refreshing ? 'Updating chats…' : loading ? 'Loading more chats…' : visible.length + (visible.length === 1 ? ' conversation' : ' conversations')}</span>
          <Button variant="ghost" size="icon" className="h-11 w-11 rounded-xl" aria-label="Refresh conversations" disabled={refreshing || loading} onClick={refetch}><RefreshCw aria-hidden className={cn('h-4 w-4', refreshing && 'animate-spin motion-reduce:animate-none')} /></Button>
        </div>}
      </section>
      {settings && <GroupNotificationSettingsSheet circle open groupId={settings.id} groupName={settings.title}
        onOpenChange={open => { if (!open) setSettings(null); }} />}
      <MessageFriendPickerSheet open={pickerOpen} onOpenChange={setPickerOpen} returnFocusRef={composeButtonRef} />
      <AlertDialog open={!!leaving} onOpenChange={open => { if (!open && !leaveLock.current) setLeaving(null); }}>
        <AlertDialogContent onCloseAutoFocus={afterClose}><AlertDialogHeader><AlertDialogTitle>Leave this conversation?</AlertDialogTitle><AlertDialogDescription>The chat with {leavingChat?.title} will leave your inbox and you'll stop receiving its message notifications.</AlertDialogDescription></AlertDialogHeader>
          {leaveError && <p role="alert" className="text-sm text-destructive">Couldn't leave this conversation. Please try again.</p>}
          <AlertDialogFooter><AlertDialogCancel disabled={saving}>Keep conversation</AlertDialogCancel><AlertDialogAction disabled={saving} onClick={event => { event.preventDefault(); void confirmLeave(); }} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">{saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : null}Leave conversation</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
function QuickLink({ icon: Icon, label, accent, onClick }: { icon: LucideIcon; label: string; accent?: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={cn(
      'pulse-press group flex min-h-11 min-w-0 flex-wrap items-center justify-center gap-1.5 rounded-2xl px-1.5 py-2 text-center text-xs font-semibold leading-snug hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:flex-row sm:justify-start sm:gap-2 sm:px-3 sm:text-left sm:text-xs lg:min-h-14 lg:w-full lg:text-sm',
      accent ? 'play-action max-lg:rounded-full' : 'border border-border/70 bg-card max-lg:rounded-full lg:border-0 lg:bg-transparent',
    )}>
      <Icon aria-hidden className="h-4 w-4 shrink-0" />
      <span className="sm:flex-1">{label}</span>
      <ArrowUpRight aria-hidden className="hidden h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 motion-reduce:transform-none lg:block" />
    </button>
  );
}
