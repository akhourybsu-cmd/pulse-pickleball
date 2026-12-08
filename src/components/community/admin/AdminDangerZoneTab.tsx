import { useState } from 'react';
import { AlertTriangle, LogOut, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

interface AdminDangerZoneTabProps {
  groupName: string;
  isOwner: boolean;
  onLeave: () => Promise<boolean>;
  onDelete: () => Promise<boolean>;
}

export function AdminDangerZoneTab({
  groupName,
  isOwner,
  onLeave,
  onDelete,
}: AdminDangerZoneTabProps) {
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const handleLeave = async () => {
    setIsProcessing(true);
    try {
      if (await onLeave()) setLeaveDialogOpen(false);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDelete = async () => {
    setIsProcessing(true);
    try {
      if (await onDelete()) {
        setDeleteDialogOpen(false);
        setDeleteConfirmation('');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const canDelete = deleteConfirmation === groupName;

  return (
    <div className="space-y-6">
      <Card className="border-destructive/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="h-5 w-5" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            These actions are irreversible. Please proceed with caution.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Leave Group */}
          {!isOwner && (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="min-w-0">
                <h4 className="font-medium">Leave community</h4>
                <p className="text-sm text-muted-foreground">
                  Remove yourself from this group. You'll lose access to all group content.
                </p>
              </div>
              <Button
                variant="outline"
                className="min-h-11 shrink-0 border-destructive text-destructive hover:bg-destructive hover:text-destructive-foreground"
                onClick={() => setLeaveDialogOpen(true)}
              >
                <LogOut className="h-4 w-4 mr-2" />
                Leave
              </Button>
            </div>
          )}

          {/* Delete Group (Owner Only) */}
          {isOwner && (
            <div className="flex flex-col items-start gap-3 rounded-lg border border-destructive/30 p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="min-w-0">
                <h4 className="font-medium">Delete community</h4>
                <p className="text-sm text-muted-foreground">
                  Permanently delete this group and all its content. This cannot be undone.
                </p>
              </div>
              <Button
                variant="destructive"
                className="min-h-11 shrink-0"
                onClick={() => setDeleteDialogOpen(true)}
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete
              </Button>
            </div>
          )}

          {isOwner && (
            <p className="text-sm text-muted-foreground">
              As the owner, you cannot leave the group. Transfer ownership first if you want to leave.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Leave Confirmation Dialog */}
      <AlertDialog open={leaveDialogOpen} onOpenChange={open => { if (!isProcessing) setLeaveDialogOpen(open); }}>
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>Leave community?</AlertDialogTitle>
            <AlertDialogDescription className="[overflow-wrap:anywhere]">
              Are you sure you want to leave <strong>{groupName}</strong>? You'll lose access to all group content
              and will need to rejoin (if the group allows it).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={isProcessing}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={event => { event.preventDefault(); void handleLeave(); }}
              disabled={isProcessing}
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isProcessing ? 'Leaving…' : 'Leave community'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={open => {
        if (isProcessing) return;
        setDeleteDialogOpen(open);
        if (!open) setDeleteConfirmation('');
      }}>
        <AlertDialogContent className="max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-2xl p-4 sm:p-6">
          <AlertDialogHeader className="text-left">
            <AlertDialogTitle>Delete community permanently?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3 [overflow-wrap:anywhere]">
                <p>
                  This will permanently delete <strong>{groupName}</strong> and all associated data including:
                </p>
                <ul className="list-disc list-inside text-sm space-y-1">
                  <li>All posts and comments</li>
                  <li>All events and RSVPs</li>
                  <li>All chat messages</li>
                  <li>All uploaded files</li>
                  <li>All member data</li>
                </ul>
                <div className="pt-2">
                  <Label htmlFor="delete-confirm">
                    Type <strong>{groupName}</strong> to confirm:
                  </Label>
                  <Input
                    id="delete-confirm"
                    value={deleteConfirmation}
                    onChange={(e) => setDeleteConfirmation(e.target.value)}
                    placeholder="Enter group name"
                    className="mt-2 h-11 text-base sm:text-sm"
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-11" disabled={isProcessing}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={event => { event.preventDefault(); void handleDelete(); }}
              disabled={!canDelete || isProcessing}
              className="min-h-11 bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isProcessing ? 'Deleting…' : 'Delete permanently'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
