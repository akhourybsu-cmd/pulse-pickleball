import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LogOut, User as UserIcon } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Logo } from "@/components/Logo";
import { NotificationBell } from "@/components/NotificationBell";
import { NotificationCenter } from "@/components/notifications/NotificationCenter";
import { useState } from "react";
import { useNotifications } from "@/hooks/useNotifications";

interface PageHeaderProps {
  userId?: string | null;
}

export function PageHeader({ userId }: PageHeaderProps) {
  const navigate = useNavigate();
  const [isNotificationDrawerOpen, setIsNotificationDrawerOpen] = useState(false);

  // Use the new real-time notifications hook
  const {
    notifications,
    loading,
    error,
    refetch,
    unreadCount,
    markAsRead,
    markAllAsRead,
    deleteNotification,
    clearAll,
    restoreNotification,
    groupedByTime,
  } = useNotifications(userId, { onNavigate: navigate, loadDetails: isNotificationDrawerOpen });

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <nav className="bg-[var(--pulse-ink)] text-white">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-2 px-3 sm:h-[72px] sm:px-6">
        <Link to={userId ? "/player/dashboard" : "/"} className="flex min-h-11 min-w-0 items-center transition-opacity hover:opacity-80">
          <Logo compact className="h-auto w-20 sm:w-24" />
        </Link>
        <div className="menu-theme flex shrink-0 items-center gap-0.5 sm:gap-2">
          {userId && (
            <>
              <NotificationBell 
                unreadCount={unreadCount} 
                onOpen={() => setIsNotificationDrawerOpen(true)}
              />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate('/player/profile')}
                className="h-11 w-11 rounded-full text-white hover:bg-white/10 hover:text-white"
              >
                <UserIcon className="h-[1.2rem] w-[1.2rem]" />
                <span className="sr-only">View Profile</span>
              </Button>
            </>
          )}
          <ThemeToggle />
          {userId && (
            <Button variant="ghost" title="Sign out" onClick={handleSignOut}
              className="h-11 w-11 rounded-full px-0 text-white hover:bg-white/10 hover:text-white sm:w-auto sm:px-3">
              <LogOut aria-hidden className="h-4 w-4" />
              <span className="sr-only sm:not-sr-only">Sign out</span>
            </Button>
          )}
        </div>
      </div>

      <NotificationCenter
        key={userId}
        isOpen={isNotificationDrawerOpen}
        loading={loading}
        error={error}
        onRetry={refetch}
        notifications={notifications}
        unreadCount={unreadCount}
        groupedByTime={groupedByTime}
        onClose={() => setIsNotificationDrawerOpen(false)}
        onMarkAsRead={markAsRead}
        onMarkAllAsRead={markAllAsRead}
        onDelete={deleteNotification}
        onClearAll={clearAll}
        onUndo={restoreNotification}
      />
    </nav>
  );
}
