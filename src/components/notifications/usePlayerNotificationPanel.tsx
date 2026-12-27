import { lazy, Suspense, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { NotificationBell } from "@/components/NotificationBell";
import { useNotifications } from "@/hooks/useNotifications";

const NotificationCenter = lazy(() =>
  import('@/components/notifications/NotificationCenter').then((module) => ({
    default: module.NotificationCenter,
  })),
);

export function usePlayerNotificationPanel(userId: string | undefined) {
  const location = useLocation();
  const navigate = useNavigate();
  // Keep the current rows until the closing sheet has left the screen.
  const [notificationPanel, setNotificationPanel] = useState<'closed' | 'open' | 'closing'>('closed');
  
  useEffect(() => {
    if (!location.state?.openNotifications) return;
    setNotificationPanel('open');
    // Consume this once so returning from a notification won't reopen the sheet.
    const { openNotifications: _consumed, ...rest } = location.state;
    navigate(location.pathname + location.search + location.hash, { replace: true, state: Object.keys(rest).length ? rest : null });
  }, [location, navigate]);

  // Real-time notifications
  const {
    notifications,
    loading: notificationsLoading,
    error: notificationsError,
    refetch: retryNotifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    restoreNotification,
    groupedByTime,
  } = useNotifications(userId, { loadDetails: notificationPanel !== 'closed', onNavigate: navigate });


  return {
    bell: <NotificationBell unreadCount={unreadCount} onOpen={() => setNotificationPanel('open')} />,
    panel: notificationPanel !== 'closed' && (
      <Suspense fallback={null}>
        <NotificationCenter
          key={userId}
          isOpen={notificationPanel === 'open'}
          error={notificationsError}
          onRetry={retryNotifications}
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
    ),
  };
}

/** Standalone event routes have no persistent PlayerShell. */
export function StandaloneNotificationBell({ userId }: { userId: string }) {
  const { bell, panel } = usePlayerNotificationPanel(userId);
  return <>{bell}{panel}</>;
}
