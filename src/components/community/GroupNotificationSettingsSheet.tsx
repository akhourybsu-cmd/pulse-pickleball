import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BellOff, MessageSquare, Megaphone, Calendar, MessageCircle } from 'lucide-react';
import { CourtArtwork } from '@/components/layout/CourtArtwork';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Skeleton } from '@/components/ui/skeleton';
import { supabase } from '@/integrations/supabase/client';
import { useAuthState } from '@/hooks/useAuthState';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { VenueEmailPreference } from '@/components/venue/VenueEmailPreference';

const defaults = { muted_all: false, posts: true, announcements: true, events: true, chat: true };
type Prefs = typeof defaults;

const channels = [
  { key: 'announcements', label: 'Announcements', desc: 'Pinned posts and community alerts', icon: Megaphone },
  { key: 'posts', label: 'Posts & replies', desc: 'New posts, comments and mentions', icon: MessageSquare },
  { key: 'events', label: 'Events', desc: 'New events, RSVPs and reminders', icon: Calendar },
  { key: 'chat', label: 'Chat', desc: 'New messages in community chat', icon: MessageCircle },
] as const;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupId: string;
  groupName?: string;
  circle?: boolean;
}

function Preferences({ groupId, userId, circle }: { groupId: string; userId: string; circle?: boolean }) {
  const { toast } = useToast();
  const client = useQueryClient();
  const queryKey = ['group-notification-prefs', groupId, userId];
  const query = useQuery({
    queryKey,
    staleTime: 0,
    retry: false,
    networkMode: 'always',
    queryFn: async () => {
      const { data, error } = await supabase
        .from('group_notification_prefs')
        .select('muted_all,posts,announcements,events,chat')
        .eq('group_id', groupId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      return data ?? defaults;
    },
  });

  const save = useMutation({
    networkMode: 'always',
    mutationFn: async ({ key, checked }: { key: keyof Prefs; checked: boolean }) => {
      // The API takes an enabled flag, while the master switch represents muting.
      const { error } = await supabase.rpc('set_group_notification_pref', {
        p_group_id: groupId,
        p_channel: key === 'muted_all' ? 'all' : key,
        p_enabled: key === 'muted_all' ? !checked : checked,
      });
      if (error) throw error;
    },
    onMutate: async ({ key, checked }) => {
      await client.cancelQueries({ queryKey });
      const previous = client.getQueryData<Prefs>(queryKey);
      if (previous) client.setQueryData(queryKey, { ...previous, [key]: checked });
      return previous;
    },
    onError: (_error, _change, previous) => {
      if (previous) client.setQueryData(queryKey, previous);
      toast({ title: 'Couldn’t save this setting', description: 'Your previous choice was restored. Try again.', variant: 'destructive' });
    },
    onSuccess: () => { void client.invalidateQueries({ queryKey: ['group-inbox', userId] }); },
    onSettled: () => client.invalidateQueries({ queryKey, refetchType: 'none' }),
  });

  if (query.isPending) return (
    <div className="space-y-3" role="status">
      <span className="sr-only">Loading notification settings</span>
      {channels.map(({ key }) => <Skeleton key={key} className="h-16 w-full" />)}
    </div>
  );
  if (query.isError) return (
    <div role="alert" className="space-y-3 p-3 text-sm">
      <p>We couldn’t load your notification settings.</p>
      <Button type="button" disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</Button>
    </div>
  );

  const prefs = query.data;
  const toggle = (key: keyof Prefs, label: string, disabled = false) => (
    <Switch
      aria-label={label}
      checked={prefs[key]}
      disabled={save.isPending || disabled}
      onCheckedChange={checked => save.mutate({ key, checked })}
    />
  );

  if (circle) return (
    <label className="flex min-h-14 items-center gap-3 rounded-xl bg-muted/70 p-3">
      <BellOff aria-hidden className="h-5 w-5 shrink-0" />
      <span className="flex-1 text-sm font-semibold">Mute circle notifications</span>
      {toggle('muted_all', 'Mute circle notifications')}
    </label>
  );

  return (
    <>
      <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl bg-muted/70 p-3">
        <BellOff aria-hidden className="h-5 w-5 shrink-0" />
        <span className="flex-1 text-sm font-semibold">Mute this community
          <span className="mt-0.5 block text-xs font-normal text-muted-foreground">Announcements have their own setting.</span>
        </span>
        {toggle('muted_all', 'Mute this community')}
      </label>
      <p className="menu-caption mt-2">Notify me about</p>
      <div className="divide-y divide-border/60">
        {channels.map(({ key, icon: Icon, label, desc }) => {
          const muted = prefs.muted_all && key !== 'announcements';
          return (
            <label key={key} className={cn('flex min-h-14 items-center gap-3 px-3 py-3', muted ? 'opacity-60' : 'cursor-pointer hover:bg-muted/40')}>
              <Icon aria-hidden className="h-5 w-5 shrink-0 text-muted-foreground" />
              <span className="flex-1 text-sm font-semibold">{label}
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{desc}</span>
              </span>
              {toggle(key, label, muted)}
            </label>
          );
        })}
      </div>
    </>
  );
}

export function GroupNotificationSettingsSheet({ open, onOpenChange, groupId, groupName, circle }: Props) {
  const { user, loading } = useAuthState();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="menu-panel mx-auto flex max-h-[90dvh] max-w-lg flex-col rounded-t-3xl p-0">
        <SheetHeader className="menu-band">
          <CourtArtwork />
          <SheetTitle>Notifications</SheetTitle>
          <SheetDescription className="line-clamp-2 break-words">{groupName || 'Community preferences'}</SheetDescription>
        </SheetHeader>
        <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {!user && !loading && <p role="alert" className="p-3 text-sm">Sign in to manage community notifications.</p>}
          {user && groupId && (
            <>
              {!circle && <VenueEmailPreference groupId={groupId} />}
              <Preferences circle={circle} key={`${groupId}:${user.id}`} groupId={groupId} userId={user.id} />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
