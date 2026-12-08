import { useId, useState } from 'react';
import { Search, UserCheck, Users } from 'lucide-react';
import type { GroupMemberWithProfile } from '@/hooks/useGroupMembers';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';

type Member = GroupMemberWithProfile;
type Action = 'approve' | 'reject' | 'remove' | 'ban';
const actionLabels = { approve: 'Approve', reject: 'Decline', remove: 'Remove', ban: 'Ban' } as const;
const memberName = (member: Member) => member.profile.display_name?.trim() || member.profile.full_name || 'Player';
const memberPageSize = 30;

function Person({ member, showRole = false }: { member: Member; showRole?: boolean }) {
  const name = memberName(member);
  return (
    <div className="flex min-w-0 flex-1 basis-32 items-center gap-2.5">
      <Avatar className="h-10 w-10 shrink-0 ring-1 ring-border/75">
        <AvatarImage src={member.profile.avatar_url || undefined} />
        <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <span className="block text-sm font-semibold leading-snug [overflow-wrap:anywhere]">{name}</span>
        {showRole && member.role !== 'member' && <span className="mt-0.5 block text-xs capitalize text-muted-foreground">{member.role}</span>}
      </div>
    </div>
  );
}

export function AdminPeopleTab({ members, pendingMembers, currentUserId, isOwner, canApproveMembers, canRemoveMembers, onAction }: {
  members: Member[];
  pendingMembers: Member[];
  currentUserId: string | null;
  isOwner: boolean;
  canApproveMembers: boolean;
  canRemoveMembers: boolean;
  onAction: Record<Action, (memberId: string) => Promise<unknown>>;
}) {
  const searchId = useId();
  const [search, setSearch] = useState('');
  const [memberLimit, setMemberLimit] = useState(memberPageSize);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<{ action: 'remove' | 'ban'; member: Member } | null>(null);
  const filtered = members.filter(member => memberName(member).toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const perform = async (action: Action, memberId: string) => {
    if (pendingId) return;
    setPendingId(memberId);
    try {
      await onAction[action](memberId);
      setConfirmation(null);
    } catch {
      // Mutation feedback is shown by the shared membership hook.
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4">
      {canApproveMembers && <Card className="overflow-hidden rounded-2xl border-border/75 hover:shadow-sm">
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b border-border/60 bg-primary/[0.05] px-3.5 py-3 sm:px-5">
          <CardTitle className="flex items-center gap-2.5 text-base"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><UserCheck className="h-4 w-4" aria-hidden /></span>Join requests</CardTitle>
          <Badge variant="outline" className="min-w-7 justify-center rounded-full border-primary/20 bg-card text-primary tabular-nums">{pendingMembers.length}</Badge>
        </CardHeader>
        <CardContent className="px-3.5 py-3 sm:px-5">
          {pendingMembers.length ? <ul className="divide-y divide-border/70" aria-label="Pending members">
            {pendingMembers.map(member => <li key={member.id} className="flex flex-wrap items-center gap-2.5 py-2 first:pt-0 last:pb-0" aria-busy={pendingId === member.id || undefined}>
              <Person member={member} />
              <div className="ml-auto flex shrink-0 gap-1.5">
                <Button type="button" variant="subtle" className="min-h-11 rounded-xl px-2.5 sm:px-4" disabled={!!pendingId} onClick={() => void perform('reject', member.id)} aria-label={`Decline ${memberName(member)}`}>Decline</Button>
                <Button type="button" className="min-h-11 rounded-xl px-2.5 sm:px-4" disabled={!!pendingId} onClick={() => void perform('approve', member.id)} aria-label={`Approve ${memberName(member)}`}>Approve</Button>
              </div>
            </li>)}
          </ul> : <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">No pending join requests.</p>}
        </CardContent>
      </Card>}
      <Card className="overflow-hidden rounded-2xl border-border/75 hover:shadow-sm">
        <CardHeader className="border-b border-border/60 px-3.5 py-3 sm:px-5">
          <div className="flex items-center justify-between gap-3">
            <CardTitle className="flex items-center gap-2.5 text-base"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"><Users className="h-4 w-4" aria-hidden /></span>Members</CardTitle>
            <Badge variant="outline" className="min-w-7 justify-center rounded-full border-border bg-card text-muted-foreground tabular-nums">{members.length}</Badge>
          </div>
          {!isOwner && !canRemoveMembers && <CardDescription>Member removal is handled by the owner.</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-3 px-3.5 py-3 sm:px-5">
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">Search community members</label>
            <Search className="pointer-events-none absolute left-3 top-1/2 z-10 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input id={searchId} type="search" value={search} onChange={event => {
              setSearch(event.target.value);
              setMemberLimit(memberPageSize);
            }} placeholder="Search members" className="h-11 rounded-xl bg-muted/30 pl-9 text-base sm:text-sm" />
          </div>
          {filtered.length ? <ul className="divide-y divide-border/70" aria-label="Community members">
            {filtered.slice(0, memberLimit).map(member => {
              const canAct = canRemoveMembers && member.user_id !== currentUserId && member.role !== 'owner' && (isOwner || member.role === 'member');
              return <li key={member.id} className="flex flex-wrap items-center gap-2.5 py-2" aria-busy={pendingId === member.id || undefined}>
                <Person member={member} showRole />
                {canAct && <div className="ml-auto flex gap-1.5">
                  {(['remove', 'ban'] as const).map(action => <Button key={action} type="button" variant="ghost" className="min-h-11 rounded-lg px-2.5 text-destructive hover:bg-destructive/10 hover:text-destructive" disabled={!!pendingId} aria-label={`${actionLabels[action]} ${memberName(member)}`} onClick={() => setConfirmation({ action, member })}>{actionLabels[action]}</Button>)}
                </div>}
              </li>;
            })}
          </ul> : <p className="text-sm text-muted-foreground" role="status">{search.trim() ? 'No members match your search.' : 'No members to show.'}</p>}
          {filtered.length > memberLimit && <Button type="button" variant="outline" className="min-h-11 w-full sm:w-auto" onClick={() => setMemberLimit(limit => limit + memberPageSize)}>Show more members</Button>}
        </CardContent>
      </Card>
      <AlertDialog open={!!confirmation} onOpenChange={open => { if (!open && !pendingId) setConfirmation(null); }}>
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>{confirmation?.action === 'ban' ? 'Ban member?' : 'Remove member?'}</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              {confirmation && (confirmation.action === 'ban'
                ? `${memberName(confirmation.member)} will lose access and cannot rejoin this community.`
                : `${memberName(confirmation.member)} will lose access. They can join again if your community allows it.`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={!!pendingId}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={!!pendingId} onClick={event => {
              event.preventDefault();
              if (confirmation) void perform(confirmation.action, confirmation.member.id);
            }}>{confirmation && actionLabels[confirmation.action]}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
