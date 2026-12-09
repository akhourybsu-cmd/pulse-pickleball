import { useState } from 'react';
import { Crown, Shield, ChevronDown, ChevronUp, UserMinus, ArrowRightLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { GroupMemberWithProfile } from '@/hooks/useGroupMembers';

interface AdminRolesTabProps {
  members: GroupMemberWithProfile[];
  currentUserId: string | null;
  isOwner: boolean;
  isVenue?: boolean;
  onPromoteToModerator: (memberId: string) => Promise<boolean>;
  onDemoteToMember: (memberId: string) => Promise<boolean>;
  onTransferOwnership: (newOwnerId: string) => Promise<boolean>;
}

export function AdminRolesTab({
  members,
  currentUserId,
  isOwner,
  isVenue = false,
  onPromoteToModerator,
  onDemoteToMember,
  onTransferOwnership,
}: AdminRolesTabProps) {
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [selectedNewOwner, setSelectedNewOwner] = useState<string>('');
  const [isTransferring, setIsTransferring] = useState(false);
  const [updatingMember, setUpdatingMember] = useState<string | null>(null);

  const owner = members.find((m) => m.role === 'owner');
  const moderators = members.filter((m) => m.role === 'moderator');
  const regularMembers = members.filter((m) => m.role === 'member');
  const transferCandidates = [...moderators, ...regularMembers].filter(m => m.user_id !== currentUserId);
  const changeRole = async (memberId: string, makeModerator: boolean) => {
    if (updatingMember) return;
    setUpdatingMember(memberId);
    try {
      await (makeModerator ? onPromoteToModerator(memberId) : onDemoteToMember(memberId));
    } finally {
      setUpdatingMember(null);
    }
  };

  const handleTransferOwnership = async () => {
    if (!selectedNewOwner) return;
    setIsTransferring(true);
    try {
      const success = await onTransferOwnership(selectedNewOwner);
      if (success) {
        setTransferDialogOpen(false);
        setSelectedNewOwner('');
      }
    } finally {
      setIsTransferring(false);
    }
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className="space-y-6">
      {/* Owner Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Crown className="h-5 w-5 text-yellow-500" />
            Owner
          </CardTitle>
          <CardDescription>
            {isVenue
              ? 'The owner controls the community, venue identity, courts, hours, and staff access.'
              : 'The owner has full control over the group.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {owner && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg bg-muted/50 p-3">
              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <Avatar className="h-10 w-10 shrink-0">
                  <AvatarImage src={owner.profile.avatar_url || undefined} />
                  <AvatarFallback>{getInitials(owner.profile.display_name || owner.profile.full_name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="font-medium [overflow-wrap:anywhere]">{owner.profile.display_name || owner.profile.full_name}</p>
                  <Badge variant="outline" className="text-xs mt-1">
                    <Crown className="h-3 w-3 mr-1" />
                    Owner
                  </Badge>
                </div>
              </div>
              {isOwner && transferCandidates.length > 0 && (
                <Button variant="outline" className="min-h-11 shrink-0 px-2.5" onClick={() => setTransferDialogOpen(true)} disabled={!!updatingMember}>
                  <ArrowRightLeft className="h-4 w-4 mr-2" />
                  Transfer
                </Button>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Moderators Section */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5 text-blue-500" />
            Moderators
            <Badge variant="secondary" className="ml-2">{moderators.length}</Badge>
          </CardTitle>
          <CardDescription>
            Moderators help manage the group based on permissions you've set.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {moderators.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              {isOwner ? 'No moderators yet. Promote a member below.' : 'No moderators to show.'}
            </p>
          ) : (
            moderators.map((mod) => (
              <div key={mod.id} className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg bg-muted/30 p-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar className="h-10 w-10 shrink-0">
                    <AvatarImage src={mod.profile.avatar_url || undefined} />
                    <AvatarFallback>{getInitials(mod.profile.display_name || mod.profile.full_name)}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="font-medium [overflow-wrap:anywhere]">{mod.profile.display_name || mod.profile.full_name}</p>
                    <Badge variant="secondary" className="text-xs mt-1">
                      <Shield className="h-3 w-3 mr-1" />
                      Moderator
                    </Badge>
                  </div>
                </div>
                {isOwner && (
                  <Button
                    variant="ghost"
                    disabled={!!updatingMember}
                    onClick={() => void changeRole(mod.id, false)}
                    className="min-h-11 shrink-0 px-2.5 text-muted-foreground hover:text-foreground"
                  >
                    <ChevronDown className="h-4 w-4 mr-1" />
                    Demote
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Members to Promote */}
      {isOwner && regularMembers.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Promote to Moderator</CardTitle>
            <CardDescription>
              Select members to give moderator privileges.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {regularMembers.map((member) => (
              <div key={member.id} className="flex flex-wrap items-center justify-between gap-2.5 rounded-lg border p-3">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar className="h-10 w-10 shrink-0">
                    <AvatarImage src={member.profile.avatar_url || undefined} />
                    <AvatarFallback>{getInitials(member.profile.display_name || member.profile.full_name)}</AvatarFallback>
                  </Avatar>
                  <p className="min-w-0 font-medium [overflow-wrap:anywhere]">{member.profile.display_name || member.profile.full_name}</p>
                </div>
                <Button
                  variant="outline"
                  className="min-h-11 shrink-0 px-2.5"
                  disabled={!!updatingMember}
                  onClick={() => void changeRole(member.id, true)}
                >
                  <ChevronUp className="h-4 w-4 mr-1" />
                  Promote
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Transfer Ownership Dialog */}
      <AlertDialog open={transferDialogOpen} onOpenChange={open => {
        if (isTransferring) return;
        setTransferDialogOpen(open);
        if (!open) setSelectedNewOwner('');
      }}>
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>Transfer Ownership</AlertDialogTitle>
            <AlertDialogDescription>
                {isVenue
                  ? 'This transfers the community and the venue itself, including branding, courts, hours, operations, feed, chat, and member administration. You will remain a moderator and venue manager.'
                  : 'This transfers full control of the community. You will remain a moderator after the transfer.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div>
                <Select value={selectedNewOwner} onValueChange={setSelectedNewOwner}>
                  <SelectTrigger className="h-11 text-base sm:text-sm" aria-label="New owner">
                    <SelectValue placeholder="Select new owner" />
                  </SelectTrigger>
                  <SelectContent>
                    {transferCandidates.map((member) => (
                      <SelectItem key={member.user_id} value={member.user_id}>
                        {member.profile.display_name || member.profile.full_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={isTransferring}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                // Keep the confirmation open while the transaction runs, and
                // on failure so the owner can retry without reselecting.
                event.preventDefault();
                void handleTransferOwnership();
              }}
              disabled={!selectedNewOwner || isTransferring}
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isTransferring ? 'Transferring...' : 'Transfer Ownership'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
