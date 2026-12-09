import { useState, useEffect, useCallback, memo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Users, Crown, Shield, MoreVertical, UserMinus, ShieldPlus, ShieldMinus, Ban, Check, X, UserPlus, Share2, MessageCircle, Clock } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { GroupEmptyState } from './GroupEmptyState';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useGroupMembers, type GroupMemberWithProfile } from '@/hooks/useGroupMembers';
import { useFriends } from '@/hooks/useFriends';
import { useDirectMessages } from '@/hooks/useDirectMessages';
import { OnlineIndicator } from './OnlineIndicator';
import { MemberActionSheet, type MemberActionTarget } from './MemberActionSheet';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { CommunityLoadError } from './CommunityLoadError';
import { returnContextState } from '@/lib/navigation/returnContext';

type CommunityRosterPermissions = { approve: boolean; remove: boolean };

interface GroupMembersProps {
  groupId: string;
  isAdmin: boolean;
  isOwner: boolean;
  currentUserId: string | null;
  onInviteClick?: () => void;
  isOnline?: (userId: string) => boolean;
  communityPermissions?: CommunityRosterPermissions;
}

// Memoized member card for better performance
const MemberCard = memo(function MemberCard({
  member,
  isPending = false,
  isSelf,
  isAdmin,
  isOwner,
  isOnline,
  communityPermissions,
  onApprove,
  onReject,
  onUpdateRole,
  onRemove,
  onBan,
  onStartDM,
  onSendFriendRequest,
  getFriendshipStatus,
  onOpenSheet,
}: {
  member: GroupMemberWithProfile;
  isPending?: boolean;
  isSelf: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  isOnline: boolean;
  communityPermissions?: CommunityRosterPermissions;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onUpdateRole: (id: string, role: 'moderator' | 'member') => void;
  onRemove: (member: GroupMemberWithProfile) => void;
  onBan: (member: GroupMemberWithProfile) => void;
  onStartDM: (userId: string) => void;
  onSendFriendRequest: (userId: string) => void;
  getFriendshipStatus: (userId: string) => string;
  /** Opens the call/text/message/profile bottom sheet for this member. */
  onOpenSheet?: (member: GroupMemberWithProfile) => void;
}) {
  const canManage = !isSelf && member.role !== 'owner' && (communityPermissions
    ? communityPermissions.remove && (isOwner || member.role === 'member')
    : isAdmin);
  const canChangeRole = isOwner && !isSelf && member.role !== 'owner';
  const name = member.profile.display_name || member.profile.full_name || 'Community member';
  const rating = member.profile.current_rating != null && (
    <Badge variant="outline" className="h-5 shrink-0 text-xs">{member.profile.current_rating.toFixed(2)}</Badge>
  );
  const initials = name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const friendshipStatus = !isSelf ? getFriendshipStatus(member.user_id) : 'none';

  return (
    <Card className="hover:bg-muted/30 transition-colors">
      <CardContent className={cn('flex items-center gap-3 py-3', communityPermissions && 'gap-2 px-3 py-2 sm:gap-3 sm:px-4')}>
        <div className="relative">
          <Avatar className="h-10 w-10 flex-shrink-0">
            <AvatarImage src={member.profile?.avatar_url || undefined} />
            <AvatarFallback>{initials}</AvatarFallback>
          </Avatar>
          <OnlineIndicator 
            isOnline={isOnline} 
            size="sm" 
            showPulse={false}
            className="absolute -bottom-0.5 -right-0.5 ring-2 ring-card"
          />
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={() => !isPending && onOpenSheet?.(member)}
          className={cn(
            'flex-1 min-w-0 text-left rounded-md -mx-1 px-1 py-0.5',
            communityPermissions && 'min-h-11',
            !isPending && 'hover:bg-muted/30 active:bg-muted/50 transition-colors',
          )}
        >
          <div className="flex items-center gap-2">
            <span className={cn('font-medium', communityPermissions ? 'line-clamp-2 leading-tight [overflow-wrap:anywhere]' : 'truncate')}>
              {name}
            </span>
            {!communityPermissions && rating}
          </div>
          <div className={cn('text-xs text-muted-foreground', communityPermissions && 'mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1')}>
            <span>{communityPermissions && isSelf ? 'You' : `${isPending ? 'Requested' : 'Joined'} ${formatDistanceToNow(new Date(member.joined_at), { addSuffix: true })}`}</span>
            {communityPermissions && rating}
          </div>
        </button>

        {/* Role Badge */}
        {!isPending && member.role !== 'member' && (
          <Badge 
            variant="secondary" 
            className={cn(
              'gap-1',
              member.role === 'owner' && 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/35',
              member.role === 'moderator' && 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/35'
            )}
          >
            {member.role === 'owner' && <Crown className="h-3 w-3" />}
            {member.role === 'moderator' && <Shield className="h-3 w-3" />}
            <span className="sr-only sm:not-sr-only">{member.role.charAt(0).toUpperCase() + member.role.slice(1)}</span>
          </Badge>
        )}

        {/* Pending Actions */}
        {isPending && isAdmin && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className={cn('h-10 w-10 text-green-700 hover:bg-green-500/10 dark:text-green-300', communityPermissions && 'h-11 w-11')}
              onClick={() => onApprove(member.id)}
              aria-label={`Approve ${name}`}
            >
              <Check className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className={cn('h-10 w-10 text-destructive hover:bg-destructive/10', communityPermissions && 'h-11 w-11')}
              onClick={() => onReject(member.id)}
              aria-label={`Reject ${name}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {/* Quick Actions for non-self members */}
        {!isPending && !isSelf && (
          <div className={cn('flex items-center gap-1', communityPermissions && 'gap-0 sm:gap-1')}>
            {/* Message Button */}
            <Button
              variant="ghost"
              size="icon"
              className={cn('h-10 w-10', communityPermissions && 'h-11 w-11', communityPermissions && canManage && 'hidden sm:inline-flex')}
              onClick={() => onStartDM(member.user_id)}
              aria-label={`Message ${name}`}
            >
              <MessageCircle className="h-4 w-4" />
            </Button>

            {/* Friend Action Button */}
            {friendshipStatus === 'none' && (
              <Button
                variant="ghost"
                size="icon"
                className={cn('h-10 w-10', communityPermissions && 'h-11 w-11')}
                onClick={() => onSendFriendRequest(member.user_id)}
                aria-label={`Add ${name} as a friend`}
              >
                <UserPlus className="h-4 w-4" />
              </Button>
            )}
            {friendshipStatus === 'pending_sent' && (
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 text-muted-foreground"
                aria-label="Friend request sent"
                disabled
              >
                <Clock className="h-4 w-4" />
              </Button>
            )}
            {friendshipStatus === 'accepted' && (
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 text-primary"
                aria-label="Already friends"
                disabled
              >
                <Check className="h-4 w-4" />
              </Button>
            )}
          </div>
        )}

        {/* Member Actions */}
        {!isPending && canManage && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className={cn('h-10 w-10', communityPermissions && 'h-11 w-11')} aria-label={`Manage ${name}`}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canChangeRole && member.role === 'member' && (
                <DropdownMenuItem onClick={() => onUpdateRole(member.id, 'moderator')}>
                  <ShieldPlus className="h-4 w-4 mr-2" />
                  Make Moderator
                </DropdownMenuItem>
              )}
              {canChangeRole && member.role === 'moderator' && (
                <DropdownMenuItem onClick={() => onUpdateRole(member.id, 'member')}>
                  <ShieldMinus className="h-4 w-4 mr-2" />
                  Remove Moderator
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem 
                onClick={() => onRemove(member)}
                className="text-destructive"
              >
                <UserMinus className="h-4 w-4 mr-2" />
                Remove from Group
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => onBan(member)}
                className="text-destructive"
              >
                <Ban className="h-4 w-4 mr-2" />
                Ban Member
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </CardContent>
    </Card>
  );
});

export function GroupMembers({ 
  groupId, 
  isAdmin, 
  isOwner, 
  currentUserId, 
  onInviteClick,
  isOnline: isOnlineProp,
  communityPermissions,
}: GroupMembersProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { 
    members, 
    pendingMembers, 
    loading,
    isError,
    refetch,
    approveMember, 
    rejectMember, 
    updateRole, 
    removeMember, 
    banMember 
  } = useGroupMembers(groupId);

  const { sendFriendRequest, getFriendshipStatus } = useFriends();
  const { startConversation } = useDirectMessages();

  // Render the roster in windows so a large group doesn't mount every member
  // card at once. "Show more" reveals the next window.
  const MEMBERS_PAGE = 30;
  const [membersShown, setMembersShown] = useState(MEMBERS_PAGE);
  const [search, setSearch] = useState('');
  const needle = search.trim().toLocaleLowerCase();
  const filteredMembers = needle ? members.filter(member =>
    [member.profile.display_name, member.profile.full_name].some(name => name?.toLocaleLowerCase().includes(needle))
  ) : members;
  const pendingRequests = communityPermissions ? pendingMembers.filter(member => member.role === 'member') : pendingMembers;
  const showPendingRequests = (communityPermissions?.approve ?? isAdmin) && pendingRequests.length > 0;

  const [actionDialog, setActionDialog] = useState<{
    type: 'remove' | 'ban' | null;
    member: GroupMemberWithProfile | null;
  }>({ type: null, member: null });
  const [acting, setActing] = useState(false);

  // Bottom-sheet target for the per-member contact actions. Opens on
  // row tap (avatar+name area) — replaces the prior pattern where DM
  // was the only one-click affordance on the row.
  const [sheetTarget, setSheetTarget] = useState<MemberActionTarget | null>(null);

  const handleOpenSheet = useCallback((member: GroupMemberWithProfile) => {
    setSheetTarget({
      userId: member.user_id,
      displayName: member.profile?.display_name || member.profile?.full_name || 'Community member',
      avatarUrl: member.profile?.avatar_url ?? null,
      rating: member.profile?.current_rating ?? null,
    });
  }, []);

  const handleAction = useCallback(async () => {
    if (!actionDialog.member || acting) return;
    setActing(true);
    try {
      if (actionDialog.type === 'remove') await removeMember(actionDialog.member.id);
      if (actionDialog.type === 'ban') await banMember(actionDialog.member.id);
      setActionDialog({ type: null, member: null });
    } catch {
      // The mutation reports its error and leaves the confirmation available.
    } finally {
      setActing(false);
    }
  }, [actionDialog, acting, removeMember, banMember]);

  const handleApprove = useCallback((id: string) => { void approveMember(id).catch(() => {}); }, [approveMember]);
  const handleReject = useCallback((id: string) => { void rejectMember(id).catch(() => {}); }, [rejectMember]);
  const handleUpdateRole = useCallback((id: string, role: 'moderator' | 'member') => { void updateRole(id, role).catch(() => {}); }, [updateRole]);

  const handleStartDM = useCallback(async (userId: string) => {
    const conversationId = await startConversation(userId);
    if (conversationId) {
      navigate(`/player/messages/${conversationId}`, communityPermissions ? { state: returnContextState(location, 'Community members') } : undefined);
    }
  }, [startConversation, navigate, communityPermissions, location]);

  const handleRemove = useCallback((member: GroupMemberWithProfile) => {
    setActionDialog({ type: 'remove', member });
  }, []);

  const handleBan = useCallback((member: GroupMemberWithProfile) => {
    setActionDialog({ type: 'ban', member });
  }, []);

  // Default isOnline function if not provided
  const checkIsOnline = useCallback((userId: string) => {
    return isOnlineProp ? isOnlineProp(userId) : false;
  }, [isOnlineProp]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (isError) return <CommunityLoadError subject="members" onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-3">
        <Input type="search" aria-label="Search community members" placeholder="Find a member by name…" value={search} onChange={event => { setSearch(event.target.value); setMembersShown(MEMBERS_PAGE); }} className="h-11 min-w-0 flex-1 rounded-xl bg-card" />
        {onInviteClick && <Button variant="outline" className="h-11 gap-2 rounded-xl" onClick={onInviteClick}><UserPlus className="h-4 w-4" />Invite</Button>}
      </div>
      {/* Pending Requests */}
      {showPendingRequests && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
            <Badge variant="secondary" className="h-5">{pendingRequests.length}</Badge>
            Pending Requests
          </h3>
          {pendingRequests.map(m => (
            <MemberCard
              key={m.id}
              member={m}
              isPending
              isSelf={currentUserId === m.user_id}
              isAdmin={isAdmin}
              isOwner={isOwner}
              isOnline={checkIsOnline(m.user_id)}
              communityPermissions={communityPermissions}
              onApprove={handleApprove}
              onReject={handleReject}
              onUpdateRole={handleUpdateRole}
              onRemove={handleRemove}
              onBan={handleBan}
              onStartDM={handleStartDM}
              onSendFriendRequest={sendFriendRequest}
              getFriendshipStatus={getFriendshipStatus}
              onOpenSheet={handleOpenSheet}
            />
          ))}
        </div>
      )}

      {/* Active Members */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-muted-foreground flex items-center gap-2">
          <Users className="h-4 w-4" />
          {members.length} Members
        </h3>
        {members.length === 0 ? (
          <GroupEmptyState
            icon={Users}
            title="No members to display"
            description="Members will appear here when they join the community."
            actions={onInviteClick ? [
              { label: 'Invite Players', onClick: () => onInviteClick?.(), icon: UserPlus },
              { label: 'Share Link', onClick: () => onInviteClick?.(), variant: 'outline', icon: Share2 },
            ] : []}
          />
        ) : (
          <>
            {filteredMembers.length === 0 && <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">No members match “{search}”. Try another name.</p>}
            {filteredMembers.slice(0, membersShown).map(m => (
              <MemberCard
                key={m.id}
                member={m}
                isSelf={currentUserId === m.user_id}
                isAdmin={isAdmin}
                isOwner={isOwner}
                isOnline={checkIsOnline(m.user_id)}
                communityPermissions={communityPermissions}
                onApprove={handleApprove}
                onReject={handleReject}
                onUpdateRole={handleUpdateRole}
                onRemove={handleRemove}
                onBan={handleBan}
                onStartDM={handleStartDM}
                onSendFriendRequest={sendFriendRequest}
                getFriendshipStatus={getFriendshipStatus}
                onOpenSheet={handleOpenSheet}
              />
            ))}
            {filteredMembers.length > membersShown && (
              <div className="flex justify-center pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className={cn('h-8 rounded-full text-xs text-muted-foreground', communityPermissions && 'min-h-11')}
                  onClick={() => setMembersShown((c) => c + MEMBERS_PAGE)}
                >
                  Show more members
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      <MemberActionSheet
        target={sheetTarget}
        onClose={() => setSheetTarget(null)}
        onMessage={handleStartDM}
        canMessage={!communityPermissions || sheetTarget?.userId !== currentUserId}
      />

      {/* Confirmation Dialog */}
      <AlertDialog
        open={actionDialog.type !== null} 
        onOpenChange={(open) => { if (!open && !acting) setActionDialog({ type: null, member: null }); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {actionDialog.type === 'remove' ? 'Remove Member' : 'Ban Member'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {actionDialog.type === 'remove' 
                ? `Are you sure you want to remove ${actionDialog.member?.profile?.display_name || 'this member'} from the group? They can rejoin using the invite code.`
                : `Are you sure you want to ban ${actionDialog.member?.profile?.display_name || 'this member'}? They will not be able to rejoin the group.`
              }
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => { event.preventDefault(); void handleAction(); }}
              disabled={acting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {actionDialog.type === 'remove' ? 'Remove' : 'Ban'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
