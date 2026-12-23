import { useState, useEffect, useRef, useMemo, Suspense, lazy, type SyntheticEvent } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Home, Trophy, Swords, Users, User, Plus, MessageSquare, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationBell } from '@/components/NotificationBell';
import { useNotifications } from '@/hooks/useNotifications';
import { useDirectMessages } from '@/hooks/useDirectMessages';
import { GroupInboxProvider, useGroupInboxUnreadCount } from '@/hooks/useSocialInbox';
import { PageTransition, SetupLoading } from '@/components/layout/PageTransition';
import { ACCOUNT_PATHS, accountTabDestination, writeAccountState } from '@/lib/accountSession';
import { PRIMARY_TABS, primaryTabPath } from '@/lib/navigation/primaryTabs';
import { routeAnnouncement } from '@/lib/navigation/navClassification';
import { useLeagueEntitlement } from '@/hooks/useLeagueEntitlement';
import { Skeleton } from '@/components/ui/skeleton';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Logo } from '@/components/Logo';
import { FriendsPresenceProvider } from '@/contexts/FriendsPresenceContext';
import { useAuthState } from '@/hooks/useAuthState';
// VenueModeBanner removed during the player-only beta. Component file
// stays put for easy revival when the venue surface is re-enabled.

const NotificationCenter = lazy(() =>
  import('@/components/notifications/NotificationCenter').then((module) => ({
    default: module.NotificationCenter,
  })),
);

// Player-first bottom nav. Tab ORDER + labels come from the single
// authoritative definition (src/lib/navigation/primaryTabs) so the nav and
// the horizontal page transition can never disagree about which tab is where.
// Only the icon (a pure view concern) is mapped locally. Leagues gets Swords
// (head-to-head league play) so it reads distinctly from Matches' Trophy.
const TAB_ICONS: Record<string, typeof Home> = {
  '/player/dashboard': Home,
  '/player/matches': Trophy,
  '/player/leagues': Swords,
  '/player/social': MessageCircle,
  '/player/community': Users,
  '/player/profile': User,
};

const prefetchMap: Record<string, () => Promise<unknown>> = {
  '/player/dashboard': () => import('@/pages/player/PlayerDashboard'),
  '/player/matches': () => import('@/pages/MatchHistory'),
  '/player/matches/new': () => import('@/pages/NewMatch'),
  '/round-robin/create': () => import('@/pages/CreateRoundRobin'),
  '/player/leagues': () => import('@/pages/player/PlayerLeagues'),
  '/player/social': () => import('@/pages/player/Social'),
  '/player/messages/:conversationId': () => import('@/pages/player/DirectMessageChat'),
  '/player/community/group/:groupId': () => Promise.all([
    import('@/pages/public/PublicCommunityLayout'),
    import('@/pages/player/GroupRoute'),
  ]),
  '/player/community': () => Promise.all([
    import('@/pages/public/PublicCommunityLayout'),
    import('@/pages/player/Community'),
  ]),
  '/player/profile': () => import('@/pages/player/PlayerProfile'),
  '/player/play': () => import('@/pages/play/PlayHub'),
  '/player/payments': () => import('@/pages/player/Payments'),
};

function canPrefetch() {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  return !connection?.saveData && !connection?.effectiveType?.includes('2g');
}

async function prefetchPage(path: string) {
  try {
    await prefetchMap[path]?.();
  } catch {
    // An offline hover must not prevent retrying on actual navigation.
  }
}

// A tap gets a head start on the click, as do keyboard focus and mouse hover.
function prefetchLink(event: SyntheticEvent) {
  if (!(event.target instanceof Element)) return;
  const chat = event.target.closest<HTMLElement>('[data-chat]')?.dataset.chat;
  if (chat && canPrefetch()) {
    void prefetchPage(chat === 'group' ? '/player/community/group/:groupId' : '/player/messages/:conversationId');
    return;
  }
  const link = event.target.closest<HTMLAnchorElement>('a[href]');
  if (!link || link.origin !== window.location.origin || !canPrefetch()) return;
  const path = link.pathname;
  void prefetchPage(path === '/player/friends' || path === '/player/messages' ? '/player/social' : path);
}

interface PlayerTabsProps {
  mobile?: boolean;
  items: { to: string; label: string; icon: typeof Home }[];
  activeIndex: number;
  profileDestination: string;
  socialUnread: number;
}

function PlayerTabs({ mobile, items, activeIndex, profileDestination, socialUnread }: PlayerTabsProps) {
  return (
    <nav
      aria-label="Primary"
      className={mobile
        ? 'fixed inset-x-0 bottom-0 z-50 border-t border-border/60 bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-26px_hsl(var(--foreground)/0.55)] backdrop-blur-xl lg:hidden'
        : 'hidden rounded-2xl border border-secondary-foreground/10 bg-secondary-foreground/[0.045] p-1 lg:col-start-2 lg:row-start-1 lg:block lg:justify-self-center'}
    >
      <div className="relative flex">
        {activeIndex >= 0 && (
          <span
            aria-hidden
            className="player-tab-cursor pointer-events-none absolute inset-y-0 left-0 flex justify-center"
            style={{ width: `${100 / items.length}%`, transform: `translate3d(${activeIndex * 100}%,0,0)` }}
          >
            {mobile ? (
              <>
                <span className="absolute top-0 h-[3px] w-1/2 max-w-12 rounded-full bg-primary" />
                <span className="mt-2 h-9 w-11 rounded-xl bg-primary/15 ring-1 ring-inset ring-primary/20" />
              </>
            ) : (
              <span className="mx-0.5 flex-1 rounded-xl bg-primary/15 shadow-sm ring-1 ring-inset ring-primary/30" />
            )}
          </span>
        )}
        {items.map(({ to, label, icon: Icon }, index) => (
          <Link
            key={to}
            to={to === '/player/profile' ? profileDestination : to}
            aria-label={to === '/player/social' && socialUnread > 0 ? `Social, ${socialUnread} unread` : undefined}
            aria-current={activeIndex === index ? 'page' : undefined}
            className={cn(
              'player-tab relative flex items-center justify-center rounded-xl font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary',
              mobile
                ? 'min-w-0 flex-1 flex-col gap-1 px-0.5 py-2 text-muted-foreground'
                : 'h-11 w-[5.875rem] text-sm text-secondary-foreground/80 xl:w-32',
              activeIndex === index
                ? mobile ? 'text-amber-900 dark:text-amber-300' : 'text-amber-200'
                : mobile ? 'hover:text-foreground' : 'hover:bg-secondary-foreground/5 hover:text-secondary-foreground',
            )}
          >
            <span className={cn('relative', mobile ? 'grid h-9 w-11 place-items-center' : 'xl:mr-2')}>
              <Icon aria-hidden className={cn(mobile ? 'h-[22px] w-[22px]' : 'hidden h-[17px] w-[17px] xl:block', activeIndex !== index && 'stroke-[1.65]')} />
              {to === '/player/social' && socialUnread > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[9px] font-bold tabular-nums text-neutral-950 lg:right-0 lg:-top-4 xl:-right-2 xl:-top-2">
                  {socialUnread > 9 ? '9+' : socialUnread}
                </span>
              )}
            </span>
            <span className={mobile ? 'block max-w-full truncate text-[clamp(8px,2.55vw,11px)] font-semibold tracking-[-0.035em]' : undefined}>{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}

/** In-frame skeleton shown only if a tab's code chunk is still loading —
 *  keeps the header + bottom nav mounted instead of flashing a full-screen
 *  loader (which would blank the whole shell). */
function TabContentFallback() {
  return (
    <div className="container mx-auto max-w-[1400px] space-y-4 px-4 py-6 sm:px-6 lg:px-8" aria-hidden>
      <Skeleton className="h-8 w-1/2 max-w-md" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Skeleton className="h-32 w-full rounded-2xl" />
          <Skeleton className="h-32 w-full rounded-2xl" />
        </div>
        <Skeleton className="h-56 w-full rounded-2xl" />
      </div>
    </div>
  );
}

function HeaderMessagesButton({
  unreadCount,
  onOpen,
}: {
  unreadCount: number;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={unreadCount > 0 ? `Messages, ${unreadCount} unread` : 'Messages'}
      className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-secondary-foreground transition-[transform,background-color] hover:bg-secondary-foreground/10 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <MessageSquare className="h-[18px] w-[18px] sm:h-5 sm:w-5" />
      {unreadCount > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
    </button>
  );
}

export function PlayerShell() {
  return (
    <FriendsPresenceProvider>
      <GroupInboxProvider>
        <PlayerShellContent />
      </GroupInboxProvider>
    </FriendsPresenceProvider>
  );
}

function PlayerShellContent() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: authUser, profile } = useAuthState();
  const user = authUser
    ? {
        id: authUser.id,
        avatarUrl: profile?.avatar_url || undefined,
        displayName: profile?.display_name || profile?.full_name || 'Player',
      }
    : null;
  // Keep the current rows until the closing sheet has left the screen.
  const [notificationPanel, setNotificationPanel] = useState<'closed' | 'open' | 'closing'>('closed');
  
  // Real-time notifications
  const {
    notifications,
    loading: notificationsLoading,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    restoreNotification,
    groupedByTime,
  } = useNotifications(user?.id, { loadDetails: notificationPanel !== 'closed' });

  // Chats is a unified inbox: both direct and group unread messages surface
  // in the header and on the Social tab, backed by one shared provider each.
  const { totalUnread: dmUnread } = useDirectMessages();
  const groupUnread = useGroupInboxUnreadCount();
  const socialUnread = dmUnread + groupUnread;

  // Full-screen immersive routes (hide all shell chrome).
  // Match entry has its own sticky header + fixed bottom CTA bar; rendering
  // PlayerShell's bottom nav alongside it would stack two fixed bars on top
  // of each other.
  const isImmersiveRoute =
    location.pathname.includes('/player/community/group/') ||
    location.pathname.includes('/player/messages/') ||
    location.pathname === '/player/matches/new';

  // Leagues is a nav tab but stays entitlement-gated (the hook is the ONE
  // place the paid gate flips). When a player isn't entitled we drop it from
  // the rendered bar entirely, so nav and access flip together.
  const { entitled: leagueEntitled } = useLeagueEntitlement();
  useEffect(() => {
    if (authUser?.id && ACCOUNT_PATHS.has(location.pathname)) {
      // Do not retain OAuth/payment return tokens in the navigation history.
      writeAccountState(authUser.id, 'last-page', location.pathname);
    }
  }, [authUser?.id, location.pathname]);
  const profileDestination = authUser ? accountTabDestination(authUser.id, location.pathname) : '/player/profile';
  const navItems = useMemo(
    () =>
      PRIMARY_TABS
        .filter((t) => t.path !== '/player/leagues' || leagueEntitled)
        .map((t) => ({ to: t.path, label: t.label, icon: TAB_ICONS[t.path] ?? Home })),
    [leagueEntitled],
  );

  // Active tab index for the sliding indicator + per-item active state.
  // Resolve the owning tab root from the shared definition (incl. the
  // Social→friends/messages aliases and the Leagues subtree), then locate it
  // within the RENDERED list — so the highlight and indicator stay correct
  // whether the bar shows 5 tabs or 6.
  const activeRootPath = primaryTabPath(location.pathname);
  const activeIndex = activeRootPath
    ? navItems.findIndex((i) => i.to === activeRootPath)
    : -1;

  // Sign-out moved to PlayerProfile (Phase 5) — no longer surfaced from
  // the shell's top header. One source of truth.

  const initials = user?.displayName
    ?.split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || 'P';

  const tabs = { items: navItems, activeIndex, profileDestination, socialUnread };

  // Move focus into the fresh content region after each navigation so screen
  // reader + keyboard users follow the route change. Skipped on first render
  // (deep link) and when the destination has already claimed focus (e.g. a
  // page that autofocuses a field), so we never steal an intentional focus.
  const mainRef = useRef<HTMLElement>(null);
  const firstFocusRef = useRef(true);
  useEffect(() => {
    if (firstFocusRef.current) {
      firstFocusRef.current = false;
      return;
    }
    const active = document.activeElement;
    if (active && active !== document.body && mainRef.current?.contains(active)) return;
    mainRef.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  // Warm primary tabs only after the current screen has had time to finish its
  // data work. The old idle callback launched every import almost immediately
  // and could saturate a mobile connection during a dashboard refresh.
  useEffect(() => {
    if (!canPrefetch() || isImmersiveRoute) return;

    let cancelled = false;
    const warm = async () => {
      const paths: string[] = [];
      if (activeRootPath === '/player/dashboard' || activeRootPath === '/player/matches') {
        paths.push('/player/matches/new');
      }
      if (activeRootPath === '/player/dashboard' || location.pathname === '/player/round-robins') {
        paths.push('/round-robin/create');
      }
      paths.push(...navItems.map(({ to }) => to).filter((path) => path !== activeRootPath));
      for (const path of paths) {
        if (cancelled) return;
        await prefetchPage(path);
        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
    };
    const timer = window.setTimeout(() => { void warm(); }, 5000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeRootPath, isImmersiveRoute, location.pathname, navItems]);

  return (
    <div
      onFocusCapture={prefetchLink}
      onPointerOverCapture={prefetchLink}
      onPointerDownCapture={prefetchLink}
      className="player-shell flex min-h-screen flex-col bg-background [--player-shell-header-height:calc(69px+env(safe-area-inset-top))] sm:[--player-shell-header-height:calc(73px+env(safe-area-inset-top))]">
      {/* Top Header — single source of top chrome across all player tabs.
          Previously hidden on /player/dashboard which rendered its own ProfileHero
          nav strip; that's been removed so this header now owns the top on every
          non-immersive player route. */}
      {!isImmersiveRoute && (
        <header className="sticky top-0 z-50 border-b border-secondary-foreground/10 bg-secondary shadow-sm pt-[env(safe-area-inset-top)]">
          <div className="mx-auto flex h-[68px] w-full max-w-[1400px] items-center justify-between gap-2 px-4 sm:h-[72px] sm:px-6 lg:grid lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] lg:gap-5 lg:px-8">
            {/* Logo now inherits color from text-secondary-foreground (cream)
                so the wordmark + flat lines render cream on the ink top bar
                instead of a pasted cream rectangle. Gold pulse beat stays
                gold for brand recognition. */}
            <Link
              to="/player/dashboard"
              className="shrink-0 rounded-sm text-secondary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:col-start-1 lg:row-start-1 lg:justify-self-start"
              aria-label="Go to dashboard"
            >
              <Logo className="h-[42px] w-auto sm:h-[54px] lg:h-[60px]" />
            </Link>

            <PlayerTabs {...tabs} />

            <div className="flex shrink-0 items-center justify-self-end sm:gap-1 lg:col-start-3 lg:row-start-1 xl:gap-2">
              <ThemeToggle />
              <HeaderMessagesButton unreadCount={socialUnread} onOpen={() => navigate('/player/messages')} />
              <NotificationBell unreadCount={unreadCount} onOpen={() => setNotificationPanel('open')} />
              {/* Avatar → Profile tab (was the public /profile/:id view,
                  which surprised users expecting to land in their own hub). */}
              <button
                type="button"
                onClick={() => navigate('/player/profile')}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="Open profile"
              >
                <Avatar className="h-9 w-9 cursor-pointer border-2 border-primary/40 transition-all hover:scale-105 hover:border-primary/60">
                  <AvatarImage src={user?.avatarUrl} alt={user?.displayName} />
                  <AvatarFallback className="bg-primary/20 text-[10px] font-bold text-primary sm:text-xs">
                    {initials}
                  </AvatarFallback>
                </Avatar>
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Notification Center */}
      {notificationPanel !== 'closed' && (
        <Suspense fallback={null}>
          <NotificationCenter
            isOpen={notificationPanel === 'open'}
            onClose={() => setNotificationPanel('closing')}
            onAfterClose={() => setNotificationPanel(state => state === 'closing' ? 'closed' : state)}
            notifications={notifications}
            loading={notificationsLoading}
            unreadCount={unreadCount}
            onMarkAsRead={markAsRead}
            onMarkAllAsRead={markAllAsRead}
            onDelete={deleteNotification}
            onClearAll={clearAll}
            onUndo={restoreNotification}
            groupedByTime={groupedByTime}
          />
        </Suspense>
      )}

      {/* Main Content — the ONLY region that moves during a tab change. The
          header (above) and bottom nav (below) are siblings, so they stay
          visually fixed. An inner Suspense keeps them mounted if a tab's
          chunk is still loading, instead of blanking the shell. Programmatic
          focus lands here after each navigation (see effect above), moving
          screen-reader + keyboard focus into the fresh content. */}
      <main
        ref={mainRef}
        tabIndex={-1}
        className={cn("flex-1 focus:outline-none", !isImmersiveRoute && "pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0")}
      >
        <Suspense fallback={location.pathname === '/player/matches/new' ? <SetupLoading match /> : <TabContentFallback />}>
          <PageTransition><Outlet /></PageTransition>
        </Suspense>
      </main>

      {/* Restrained screen-reader route announcement (known pages only). */}
      <RouteAnnouncer />

      {/* Record Match FAB — only surfaced on the player tabs where logging
          a match is a natural next action: the Home dashboard, the Matches
          history list, and the Play hub. Hidden on Profile (settings-y),
          the match entry page itself (would loop), and immersive routes
          (community groups, DMs) where the FAB would clash with their own
          fixed bottom chrome. */}
      {(() => {
        // Home and Matches are intentionally excluded — each has its own
        // in-content "Record Match" affordance (Home's QuickActionsBar card,
        // the Matches header button), so a floating FAB there was redundant
        // and overlapped content.
        const recordMatchRoutes = [
          '/player/play',
        ];
        const showFab =
          !isImmersiveRoute &&
          recordMatchRoutes.some(
            (r) => location.pathname === r || location.pathname.startsWith(`${r}/`)
          ) &&
          !location.pathname.startsWith('/player/matches/new');
        if (!showFab) return null;
        return (
          <Link
            to="/player/matches/new"
            aria-label="Record a match"
            className={cn(
              'fixed right-4 z-40 flex items-center gap-2 rounded-full',
              'h-14 pl-5 pr-6 font-semibold text-sm',
              'play-action',
              'bottom-[88px] lg:bottom-6 pb-[env(safe-area-inset-bottom)]'
            )}
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
            <span>Record Match</span>
          </Link>
        );
      })()}

      {!isImmersiveRoute && <PlayerTabs {...tabs} mobile />}
    </div>
  );
}

/**
 * Visually-hidden polite live region that announces meaningful route changes
 * (the six tabs + a short list of known detail pages). It skips the first
 * render (deep link / refresh) and only updates on pathname changes, so query
 * or loading-state updates are never announced. Rendered once in the shell so
 * the live region itself is never remounted.
 */
function RouteAnnouncer() {
  const { pathname } = useLocation();
  const [message, setMessage] = useState('');
  const firstRef = useRef(true);
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    setMessage(routeAnnouncement(pathname) ?? '');
  }, [pathname]);
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {message}
    </div>
  );
}
