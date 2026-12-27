import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { useEffect, useRef, useState } from "react";

interface NotificationBellProps {
  unreadCount: number;
  onOpen: () => void;
}

export function NotificationBell({ unreadCount, onOpen }: NotificationBellProps) {
  const hasUnread = unreadCount > 0;
  const [isAnimating, setIsAnimating] = useState(false);
  const previousCount = useRef(unreadCount);

  useEffect(() => {
    const incoming = unreadCount > previousCount.current;
    previousCount.current = unreadCount;
    setIsAnimating(incoming);
    if (!incoming) return;
    const timer = setTimeout(() => setIsAnimating(false), 450);
    return () => clearTimeout(timer);
  }, [unreadCount]);

  return (
    <button
      onClick={onOpen}
      aria-label="Open notifications"
      aria-haspopup="dialog"
      aria-description={hasUnread ? `${unreadCount} unread` : undefined}
      className="pulse-dismiss relative grid h-11 w-11 place-items-center rounded-full hover:bg-white/10"
    >
      <Bell
        className={cn(
          "w-5 h-5 text-white",
          hasUnread && "drop-shadow-[0_0_8px_hsl(var(--primary)/0.7)]",
          isAnimating && "pulse-bell-ring"
        )}
      />
      {hasUnread && (
        <div className={cn(
          "absolute top-0 right-0 bg-primary text-slate-950 text-[10px] font-bold rounded-full min-w-[18px] h-[18px] flex items-center justify-center px-[4px] shadow-[0_0_8px_hsl(var(--primary)/0.7)]",
          isAnimating && "pulse-choice-in"
        )}>
          {unreadCount > 99 ? "99+" : unreadCount}
        </div>
      )}
    </button>
  );
}
