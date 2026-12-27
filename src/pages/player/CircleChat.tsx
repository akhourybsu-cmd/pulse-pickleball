import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bell, LogOut, UserMinus, UserPlus, Users } from "lucide-react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { GroupChat } from "@/components/community/GroupChat";
import { GroupNotificationSettingsSheet } from "@/components/community/GroupNotificationSettingsSheet";
import { MessageFriendPickerSheet } from "@/components/messaging/MessageFriendPickerSheet";
import { socialSheetClassName } from "@/components/social/_shared";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthState } from "@/hooks/useAuthState";
import { useGroupDetail } from "@/hooks/useGroupDetail";
import { useGroupMembers, type GroupMemberWithProfile } from "@/hooks/useGroupMembers";
import { useGroupPresence } from "@/hooks/useGroupPresence";
import { useGroupRealtime } from "@/hooks/useGroupRealtime";
import { useReturnNavigation } from "@/hooks/useReturnNavigation";
import { useVisualViewportPane } from "@/hooks/useVisualViewportPane";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import { friendName } from "@/lib/social/friends";
import { cn } from "@/lib/utils";

export default function CircleChat() {
  const { groupId } = useParams();
  const { user } = useAuthState();
  const back = useReturnNavigation("/player/social?filter=circles", "Circles", true);
  const { group, membership, loading, isError, refetch } = useGroupDetail(groupId, true);
  if (loading) return <div className="p-4"><Skeleton className="h-[80dvh] w-full rounded-2xl" /></div>;
  if (!user || !group?.is_circle || membership?.status !== "active" || isError) {
    return <section className="mx-auto max-w-md space-y-3 p-6">
      <h1 className="text-xl font-semibold">Circle unavailable</h1>
      <p className="text-sm text-muted-foreground">Check your connection and make sure you’re still a member.</p>
      <Button variant="outline" onClick={back.goBack}>Back to {back.label}</Button>
      <Button className="ml-2" onClick={() => void refetch()}>Try again</Button>
    </section>;
  }
  return <CircleThread key={user.id + group.id} id={group.id} name={group.name} userId={user.id}
    owner={membership.role === "owner"} onBack={back.goBack}
    lastRead={membership.last_chat_read_at ?? membership.last_read_at} />;
}

interface ThreadProps {
  id: string;
  name: string;
  userId: string;
  owner: boolean;
  lastRead: string | null;
  onBack: () => void;
}

function CircleThread({ id, name, userId, owner, lastRead, onBack }: ThreadProps) {
  const viewport = useVisualViewportPane();
  const navigate = useNavigate();
  const location = useLocation();
  const cache = useQueryClient();
  const [params, setParams] = useSearchParams();
  const [panel, setPanel] = useState<"members" | "add" | "settings" | null>(params.has("members") ? "members" : null);
  const [confirm, setConfirm] = useState<"leave" | GroupMemberWithProfile | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(false);
  const lock = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const { members, loading, isError, refetch, removeMember } = useGroupMembers(id);
  const presence = useGroupPresence(id);
  const connection = useGroupRealtime(id);
  const count = members.length;
  const closePanel = () => {
    setPanel(null);
    if (params.has("members")) setParams({}, { replace: true, state: location.state });
  };
  const changeMembership = async () => {
    if (!confirm || lock.current) return;
    lock.current = true;
    setBusy(true);
    setFailure(false);
    try {
      if (confirm === "leave") {
        const { error } = await withAuthDeadline(signal =>
          supabase.rpc("leave_friend_circle", { p_group_id: id }).abortSignal(signal));
        if (error) throw error;
        navigate("/player/social?filter=circles", { replace: true });
        for (const key of ["group-messages", "group-members", "group-detail", "group-notification-prefs"]) {
          cache.removeQueries({ queryKey: [key, id, userId] });
        }
      } else {
        await removeMember(confirm.id);
        setConfirm(null);
      }
      void cache.invalidateQueries({ queryKey: ["group-inbox", userId] });
    } catch {
      setFailure(true);
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };
  const target = confirm && confirm !== "leave" ? friendName(confirm.profile) : "";
  return <div className="mx-auto flex min-h-0 w-full max-w-4xl flex-col bg-background" style={viewport}>
    <h1 className="sr-only">{name}</h1>
    <GroupChat groupId={id} currentUserId={userId} title={name} immersive onBack={onBack} isAdmin={owner}
      subtitle={count ? `Circle · ${count} ${count === 1 ? "player" : "players"}` : "Circle"}
      connection={connection} lastReadAt={lastRead} onlineCount={presence.onlineCount} isConnected={presence.isConnected}
      headerAction={<Button ref={button} variant="ghost" size="icon" className="h-11 w-11 shrink-0 rounded-full"
        aria-label="Circle members and settings" onClick={() => setPanel("members")}><Users className="h-5 w-5" /></Button>} />

    <Sheet open={panel === "members"} onOpenChange={open => { if (!open) closePanel(); }}>
      <SheetContent side="bottom" className={cn(socialSheetClassName, "max-h-[85dvh]")}
        onCloseAutoFocus={event => { event.preventDefault(); if (!panel) button.current?.focus(); }}>
        <SheetHeader className="border-b bg-primary/10 py-5 pl-5 pr-14 text-left">
          <SheetTitle className="break-words text-xl">{name}</SheetTitle>
          <SheetDescription>Private circle{count > 0 && ` · ${count} of 32 players`}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex flex-wrap gap-2">
            {owner && <Button disabled={loading || isError || count >= 32} className="play-action min-h-11 flex-1 gap-2 rounded-full" onClick={() => setPanel("add")}>
              <UserPlus className="h-4 w-4" />Add friends
            </Button>}
            <Button variant="outline" className="min-h-11 flex-1 gap-2 rounded-full" onClick={() => setPanel("settings")}>
              <Bell className="h-4 w-4" />Notifications
            </Button>
          </div>
          {loading ? <Skeleton className="my-4 h-24" /> : isError ? <div role="alert" className="py-3 text-sm">
            Couldn't load members. <Button variant="ghost" onClick={() => void refetch()}>Retry</Button>
          </div> : <ul className="my-3 divide-y divide-border/50">
            {members.map(member => {
              const label = friendName(member.profile);
              return <li key={member.id} className="flex min-h-14 items-center gap-3 py-2">
                <Avatar className="h-9 w-9">
                  <AvatarImage src={member.profile.avatar_url || undefined} alt="" />
                  <AvatarFallback>{label[0]}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">{label}{member.user_id === userId && " (you)"}</span>
                {member.role === "owner" ? <span className="text-xs text-muted-foreground">Owner</span> : owner &&
                  <Button aria-label={`Remove ${label}`} variant="ghost" size="icon" className="h-11 w-11 rounded-full" onClick={() => { setFailure(false); setConfirm(member); }}>
                    <UserMinus className="h-4 w-4" />
                  </Button>}
              </li>;
            })}
          </ul>}
          <Button variant="ghost" className="min-h-11 w-full justify-start gap-2 text-destructive" onClick={() => { setFailure(false); setConfirm("leave"); }}>
            <LogOut className="h-4 w-4" />Leave circle
          </Button>
        </div>
      </SheetContent>
    </Sheet>
    {owner && <MessageFriendPickerSheet open={panel === "add"} onOpenChange={open => { if (!open) setPanel("members"); }}
      returnFocusRef={button} circle={{ id, memberIds: members.map(m => m.user_id) }} />}
    <GroupNotificationSettingsSheet circle groupId={id} groupName={name} open={panel === "settings"}
      onOpenChange={open => { if (!open) setPanel("members"); }} />
    <AlertDialog open={!!confirm} onOpenChange={open => { if (!open && !busy) setConfirm(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{confirm === "leave" ? "Leave this circle?" : `Remove ${target}?`}</AlertDialogTitle>
          <AlertDialogDescription>{confirm !== "leave" ? "This player will lose access to the chat. Previous messages stay in the circle."
            : owner ? "The longest-standing remaining member becomes the owner. If you’re the last member, the circle and its messages will be deleted."
            : "The group chat will leave your inbox. The owner can add you back."}</AlertDialogDescription>
        </AlertDialogHeader>
        {failure && <p role="alert" className="text-sm text-destructive">Couldn’t confirm that change. Please try again.</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
          <AlertDialogAction disabled={busy} onClick={event => { event.preventDefault(); void changeMembership(); }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
            {busy ? "Updating…" : confirm === "leave" ? "Leave circle" : "Remove player"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>;
}
