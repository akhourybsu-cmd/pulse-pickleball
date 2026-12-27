import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Award, Bell, Calendar, CheckCheck, Loader2, MessagesSquare, Settings, Trash2, Trophy, Undo2, X } from "lucide-react";
import { CourtArtwork } from "@/components/layout/CourtArtwork";
import { Paddle } from "@/components/layout/Paddle";
import { PaddleArtwork } from "@/components/layout/PlayerEmptyState";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { NotificationItem } from "./NotificationItem";
import type { Notification } from "@/hooks/useNotifications";
import "./notifications.css";

interface NotificationCenterProps {
  isOpen: boolean;
  notifications: Notification[];
  unreadCount: number;
  /** True while the initial notification fetch is in flight. Drives the
   *  skeleton state inside the active tab body so opening the bell before
   *  the fetch settles doesn't show a misleading "all caught up" message. */
  loading?: boolean;
  error?: boolean;
  onRetry?: () => void;
  groupedByTime: () => {
    today: Notification[];
    yesterday: Notification[];
    thisWeek: Notification[];
    earlier: Notification[];
  };
  onClose: () => void;
  onAfterClose?: () => void;
  onMarkAsRead: (id: string) => Promise<boolean> | void;
  onMarkAllAsRead: () => Promise<boolean> | void;
  onDelete: (id: string) => Promise<boolean> | void;
  onClearAll: () => Promise<boolean> | void;
  onUndo?: (notification: Notification) => Promise<boolean> | void;
}

const categories = [
  { value: "all", label: "All", icon: Bell, empty: "No notifications", detail: "Your match updates, messages and reminders will appear here." },
  { value: "matches", label: "Matches", icon: Paddle, empty: "No match updates", detail: "Look here for scores to confirm and match results." },
  { value: "leagues", label: "Leagues", icon: Trophy, empty: "No league updates", detail: "League scores and requests to confirm them will appear here." },
  { value: "events", label: "Events", icon: Calendar, empty: "No event updates", detail: "Registration updates and reminders will appear here." },
  { value: "social", label: "Social", icon: MessagesSquare, empty: "No social updates", detail: "Look here for messages, friend requests and community activity." },
  { value: "achievements", label: "Awards", icon: Award, empty: "No new awards", detail: "Badges and milestones from your games will appear here." },
];

function matchesTab(notification: Notification, tab: string) {
  if (tab === "all") return true;
  if (tab === "social") return ["messages", "community", "social"].includes(notification.category);
  if (tab === "events") return ["events", "bookings"].includes(notification.category);
  return notification.category === tab;
}

export function NotificationCenter({
  isOpen, notifications, unreadCount, loading = false, error, onRetry, groupedByTime,
  onClose, onAfterClose, onMarkAsRead, onMarkAllAsRead, onDelete, onClearAll, onUndo,
}: NotificationCenterProps) {
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  const [activeCategory, setActiveCategory] = useState("all");
  const [showClearDialog, setShowClearDialog] = useState(false);
  const [dismissed, setDismissed] = useState<Notification | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [failure, setFailure] = useState("");
  const busy = useRef(false);
  const opening = useRef(false);

  function select(notification: Notification, linked: boolean) {
    if (opening.current) return;
    if (!notification.read) void onMarkAsRead(notification.id);
    // The link handles navigation immediately. A slow read receipt should
    // never prevent a player from reviewing a score.
    if (linked) {
      opening.current = true;
      onClose();
    }
  }

  async function save(key: string, operation: () => Promise<boolean> | void, success?: () => void) {
    if (busy.current) return;
    busy.current = true;
    setPending(key);
    setFailure("");
    try {
      if (await operation() === false) {
        setFailure("Couldn’t save that change. Please try again.");
        return;
      }
      success?.();
    } catch {
      setFailure("Couldn’t save that change. Please try again.");
    } finally {
      busy.current = false;
      setPending(null);
    }
  }

  const grouped = groupedByTime();
  const current = categories.find(cat => cat.value === activeCategory) ?? categories[0];
  const hasItems = notifications.some(n => matchesTab(n, activeCategory));

  function renderGroup(title: string, rows: Notification[]) {
    const items = rows.filter(n => matchesTab(n, activeCategory));
    if (!items.length) return null;
    return (
      <section className="notice-group">
        <h3>{title}</h3>
        <AnimatePresence initial={false}>
          {items.map(notification => (
            <motion.div
              key={notification.id}
              initial={reduceMotion ? false : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.17 }}
              className="overflow-hidden"
            >
              <NotificationItem
                notification={notification}
                onSelect={select}
                dismissing={pending === notification.id}
                disabled={pending === "clear" || pending === notification.id}
                dismissDisabled={!!pending}
                onDismiss={item => void save(item.id, () => onDelete(item.id), () => setDismissed(item))}
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </section>
    );
  }

  return (
    <>
      <Sheet open={isOpen} onOpenChange={open => { if (!open) onClose(); }}>
        <SheetContent
          side="right"
          hideCloseButton
          aria-describedby={undefined}
          className="notice-panel flex h-dvh w-full flex-col gap-0 p-0 sm:max-w-[440px]"
          onOpenAutoFocus={event => {
            event.preventDefault();
            opening.current = false;
            heading.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={onAfterClose}
        >
          <div className="menu-band notification-band flex shrink-0 items-center justify-between">
            <CourtArtwork />
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <SheetTitle ref={heading} tabIndex={-1} className="outline-none">Notifications</SheetTitle>
              {unreadCount > 0 && (
                <span className="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-bold text-slate-950">
                  {unreadCount > 99 ? "99+" : unreadCount}<span className="sr-only"> unread</span>
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button variant="ghost" size="icon" className="pulse-dismiss h-11 w-11"
                onClick={() => { onClose(); navigate("/player/profile/notifications"); }}>
                <Settings aria-hidden /><span className="sr-only">Settings</span>
              </Button>
              <Button variant="ghost" size="icon" onClick={onClose} className="pulse-dismiss h-11 w-11">
                <X aria-hidden /><span className="sr-only">Close</span>
              </Button>
            </div>
          </div>

          <Tabs value={activeCategory} onValueChange={setActiveCategory} className="flex min-h-0 flex-1 flex-col">
            <TabsList aria-label="Notification categories" className="notice-tabs grid w-full shrink-0 grid-cols-6 rounded-none bg-transparent">
              {categories.map(({ value, icon: Icon, label }) => {
                const count = value === "all" ? unreadCount :
                  notifications.filter(n => !n.read && matchesTab(n, value)).length;
                return (
                  <TabsTrigger key={value} value={value} className="flex-col gap-1 px-0"
                    aria-label={count > 0 ? `${label}, ${count} unread` : label}>
                    <span className="relative">
                      <Icon aria-hidden className="h-[18px] w-[18px]" />
                      {count > 0 && <span className="notice-dot" aria-hidden />}
                    </span>
                    {label}
                  </TabsTrigger>
                );
              })}
            </TabsList>

            <div className="notice-actions">
              <Button variant="ghost" size="sm" onClick={() => void save("read", onMarkAllAsRead)}
                disabled={!unreadCount || !!pending}>
                {pending === "read" ? <Loader2 className="motion-safe:animate-spin" /> : <CheckCheck />} Mark all read
              </Button>
              <Button variant="ghost" size="sm" onClick={() => { setFailure(""); setShowClearDialog(true); }}
                disabled={!notifications.length || !!pending}>
                <Trash2 /> Clear all
              </Button>
            </div>
            {error && (
              <div role="alert" className="notice-feedback">
                <span>{hasItems ? "Updates may be out of date." : "Couldn’t load notifications."}</span>
                <Button variant="outline" size="sm" disabled={loading} onClick={onRetry}>Try again</Button>
              </div>
            )}
            <TabsContent key={activeCategory} value={activeCategory} className="notice-feed pulse-panel-in m-0 min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {loading && !notifications.length ? (
                <div role="status" className="p-4">
                  <span className="sr-only">Loading notifications</span>
                  {[1, 2, 3, 4].map(i => (
                    <div key={i} className="flex gap-3 py-4">
                      <Skeleton className="h-10 w-10 shrink-0 rounded-full" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-3 w-full" />
                        <Skeleton className="h-3 w-1/3" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : hasItems ? (
                <>
                  {renderGroup("Today", grouped.today)}
                  {renderGroup("Yesterday", grouped.yesterday)}
                  {renderGroup("This week", grouped.thisWeek)}
                  {renderGroup("Earlier", grouped.earlier)}
                </>
              ) : !error && (
                <div className="notice-empty">
                  <PaddleArtwork icon={current.icon} />
                  <h3>{current.empty}</h3>
                  <p>{current.detail}</p>
                </div>
              )}
            </TabsContent>
            {failure && !showClearDialog && (
              <div role="alert" className="notice-feedback">
                <span>{failure}</span>
                <Button variant="ghost" size="icon" aria-label="Close message" onClick={() => setFailure("")}><X /></Button>
              </div>
            )}
            {dismissed && onUndo && (
              <div className="notice-feedback pulse-panel-in">
                <span role="status">Notification dismissed</span>
                <Button variant="outline" size="sm" disabled={!!pending}
                  onClick={() => void save("undo", () => onUndo(dismissed), () => setDismissed(null))}>
                  <Undo2 aria-hidden /> Undo
                </Button>
                <Button variant="ghost" size="icon" aria-label="Close confirmation" disabled={!!pending} onClick={() => setDismissed(null)}><X /></Button>
              </div>
            )}
          </Tabs>
        </SheetContent>
      </Sheet>

      <AlertDialog open={showClearDialog} onOpenChange={open => {
        if (pending !== "clear") { setShowClearDialog(open); setFailure(""); }
      }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Clear all notifications?</AlertDialogTitle>
            <AlertDialogDescription>
              This clears every category, including older notifications. Your messages, scores and events stay in place. You can’t undo this.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {failure && <p role="alert" className="text-sm">{failure}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending === "clear"}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={pending === "clear"}
              onClick={event => {
                event.preventDefault();
                void save("clear", onClearAll, () => { setShowClearDialog(false); setDismissed(null); });
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {pending === "clear" ? "Clearing…" : "Clear all"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
