import { useState, useEffect, useCallback, useRef, useMemo, Suspense, lazy } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Home, Trophy, Swords, Users, User, Plus, MessageSquare, MessageCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ThemeToggle } from '@/components/ThemeToggle';
import { NotificationBell } from '@/components/NotificationBell';
import { useNotifications } from '@/hooks/useNotifications';
import { useDirectMessages } from '@/hooks/useDirectMessages';
import { GroupInboxProvider, useGroupInboxUnreadCount } from '@/hooks/useSocialInbox';
import { ShellContentTransition } from '@/components/layout/ShellContentTransition';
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

// Prefetch map for route preloading (hover on desktop, idle on mobile).
const prefetchMap: Record<string, () => Promise<unknown>> = {
  '/player/dashboard': () => import('@/pages/player/PlayerDashboard'),
  '/player/matches': () => import('@/pages/MatchHistory'),
  '/player/leagues': () => import('@/pages/player/PlayerLeagues'),
  '/player/social': () => import('@/pages/player/Social'),
  '/player/community': () => import('@/pages/player/Community'),
  '/player/profile': () => import('@/pages/player/PlayerProfile'),
};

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
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState(false);
  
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
  } = useNotifications(user?.id, { loadDetails: isNotificationCenterOpen });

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

  // Prefetch route on hover
  const handlePrefetch = useCallback((to: string) => {
    const prefetch = prefetchMap[to];
    if (prefetch) prefetch();
  }, []);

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
    const connection = (navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string };
    }).connection;
    if (connection?.saveData || connection?.effectiveType?.includes('2g')) return;

    let cancelled = false;
    const warm = async () => {
      const entries = Object.entries(prefetchMap).filter(([path]) => path !== activeRootPath);
      for (const [, prefetch] of entries) {
        if (cancelled) return;
        try {
          await prefetch();
        } catch {
          // The route still lazy-loads normally if speculative loading fails.
        }
        await new Promise((resolve) => window.setTimeout(resolve, 200));
      }
    };
    const timer = window.setTimeout(() => { void warm(); }, 5000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeRootPath]);

  return (
    <div className="flex min-h-screen flex-col bg-background [--player-shell-header-height:calc(69px+env(safe-area-inset-top))] sm:[--player-shell-header-height:calc(73px+env(safe-area-inset-top))]">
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
            <NavLink
              to="/player/dashboard"
              className="shrink-0 rounded-sm text-secondary-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:col-start-1 lg:row-start-1 lg:justify-self-start"
              aria-label="Go to dashboard"
            >
              <Logo className="h-[42px] w-auto sm:h-[54px] lg:h-[60px]" />
            </NavLink>

            {/* Desktop navigation lives where desktop users expect it: in the
                persistent app bar. Tablet and mobile retain the thumb-first
                bottom navigation below. */}
            <nav aria-label="Primary" className="hidden min-w-0 items-center justify-center lg:col-start-2 lg:row-start-1 lg:flex lg:justify-self-center">
              <div className="flex items-center gap-1 rounded-2xl border border-secondary-foreground/10 bg-secondary-foreground/[0.045] p-1 shadow-[inset_0_1px_0_hsl(var(--secondary-foreground)/0.06)]">
                {navItems.map((item, index) => {
                  const isActive = activeIndex === index;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to === '/player/profile' ? profileDestination : item.to}
                      onMouseEnter={() => handlePrefetch(item.to)}
                      className={cn(
                        'relative flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium transition-[transform,color,background-color,box-shadow] xl:px-4',
                        'active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transform-none',
                        isActive
                          ? 'bg-background/95 text-foreground shadow-sm'
                          : 'text-secondary-foreground/70 hover:bg-secondary-foreground/[0.07] hover:text-secondary-foreground',
                      )}
                    >
                      <span className="relative">
                        <item.icon className={cn('hidden h-[17px] w-[17px] xl:block', isActive && 'text-primary')} />
                        {item.to === '/player/social' && socialUnread > 0 && (
                          <span className="absolute -right-2.5 -top-2 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-primary px-1 text-[8px] font-bold text-primary-foreground">
                            {socialUnread > 9 ? '9+' : socialUnread}
                          </span>
                        )}
                      </span>
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </nav>

            <div className="flex shrink-0 items-center justify-self-end sm:gap-1 lg:col-start-3 lg:row-start-1 xl:gap-2">
              <ThemeToggle />
              <HeaderMessagesButton unreadCount={socialUnread} onOpen={() => navigate('/player/messages')} />
              <NotificationBell unreadCount={unreadCount} onOpen={() => setIsNotificationCenterOpen(true)} />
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
      {isNotificationCenterOpen && (
        <Suspense fallback={null}>
          <NotificationCenter
            isOpen
            onClose={() => setIsNotificationCenterOpen(false)}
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
        <Suspense fallback={<TabContentFallback />}>
          <ShellContentTransition immersive={isImmersiveRoute} />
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
          <button
            onClick={() => navigate('/player/matches/new')}
            aria-label="Record a match"
            className={cn(
              'fixed right-4 z-40 flex items-center gap-2 rounded-full bg-primary text-primary-foreground shadow-lg',
              'h-14 pl-5 pr-6 font-semibold text-sm',
              'hover:bg-primary/90 active:scale-95 transition-all',
              'bottom-[88px] lg:bottom-6 pb-[env(safe-area-inset-bottom)]'
            )}
          >
            <Plus className="h-5 w-5" strokeWidth={2.5} />
            <span>Record Match</span>
          </button>
        );
      })()}

      {/* Bottom Navigation - Mobile Only - Premium Polish */}
      {!isImmersiveRoute && (
        <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/50 bg-card/95 shadow-[0_-10px_30px_-26px_hsl(var(--foreground)/0.55)] backdrop-blur-xl lg:hidden pb-[env(safe-area-inset-bottom)]">
          {/* Sliding active indicator - refined */}
          <div
            className="absolute top-0 h-[2.5px] bg-primary rounded-full transition-all duration-[240ms] ease-out"
            style={{
              width: `${100 / navItems.length * 0.5}%`,
              left: `${(100 / navItems.length) * activeIndex + (100 / navItems.length) * 0.25}%`,
            }}
          />
          <div className="flex items-center justify-around px-1 py-2">
            {navItems.map((item, index) => {
              const isActive = activeIndex === index;

              return (
                <NavLink
                  key={item.to}
                  to={item.to === '/player/profile' ? profileDestination : item.to}
                  onMouseEnter={() => handlePrefetch(item.to)}
                  className={cn(
                    // flex-1 + min-w-0 so N tabs split the row into equal
                    // columns that never overflow (the sliding indicator's
                    // 100/N math assumes equal widths) — matters now that a
                    // sixth tab (Leagues) shares a small phone's width.
                    'flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-0.5 py-1',
                    'transition-all duration-[240ms] ease-out active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary motion-reduce:transform-none',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground/70 hover:text-foreground'
                  )}
                >
                  <span className={cn(
                    "relative flex h-8 w-10 items-center justify-center rounded-xl transition-colors",
                    isActive && "bg-primary/10",
                  )}>
                    <item.icon className={cn(
                      'h-[22px] w-[22px] transition-all duration-[240ms] ease-out',
                      isActive ? 'text-primary' : 'stroke-[1.5]'
                    )} />
                    {item.to === '/player/social' && socialUnread > 0 && (
                      <span className="absolute -top-1.5 -right-2 min-w-[16px] h-[16px] px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center tabular-nums">
                        {socialUnread > 9 ? '9+' : socialUnread}
                      </span>
                    )}
                  </span>
                  <span className={cn(
                    // Fluid type + truncate (not .nav-label's 12px): keeps
                    // the longest label ("Community") inside its equal column
                    // at six tabs on a small phone instead of overflowing.
                    'block max-w-full truncate text-[clamp(8px,2.55vw,10px)] tracking-[-0.035em]',
                    isActive ? 'text-primary font-semibold' : 'font-medium'
                  )}>{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

/**
 * Visually-hidden polite live region that announces meaningful route changes
 * (the five tabs + a short list of known detail pages). It skips the first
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
