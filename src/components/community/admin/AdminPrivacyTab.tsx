import { useState } from 'react';
import { Copy, RefreshCw, Eye, EyeOff, Lock, Globe, UserPlus, Link2, Clock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import type { Group } from '@/hooks/useGroups';
import { communityInviteUrl, copyCommunityText } from '@/lib/communityShare';

interface AdminPrivacyTabProps {
  playerCommunity?: boolean;
  visibility: Group['visibility'];
  joinMethod: Group['join_method'];
  inviteCode: string | null;
  /** When set, the current invite code stops working after this timestamp. */
  inviteCodeExpiresAt: string | null;
  inviteLoading?: boolean;
  inviteError?: boolean;
  onRetryInvite?: () => void;
  canRegenerate?: boolean;
  editable?: boolean;
  onVisibilityChange: (visibility: Group['visibility']) => void;
  onJoinMethodChange: (method: Group['join_method']) => void;
  /** Pass the rotation duration in seconds, or null for "never expires". */
  onRegenerateCode: (expiresInSeconds: number | null) => Promise<void>;
}

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expires', seconds: null },
  { value: '24h',   label: '24 hours',     seconds: 24 * 60 * 60 },
  { value: '7d',    label: '7 days',       seconds: 7 * 24 * 60 * 60 },
  { value: '30d',   label: '30 days',      seconds: 30 * 24 * 60 * 60 },
] as const;

const VISIBILITY_OPTIONS = [
  { value: 'public', label: 'Public', description: 'Players can find your venue', icon: Globe },
  { value: 'unlisted', label: 'Unlisted', description: 'Hidden from search. Share a link or invite.', icon: EyeOff },
  { value: 'private', label: 'Private', description: 'Available to members and players with an invitation', icon: Lock },
] satisfies { value: Group['visibility']; label: string; description: string; icon: typeof Globe }[];

const JOIN_OPTIONS = [
  { value: 'open', label: 'Open', description: 'Anyone can join instantly', icon: Globe },
  { value: 'request_to_join', label: 'Request to Join', description: 'New members wait for approval', icon: UserPlus },
  { value: 'invite_only', label: 'Invite Only', description: 'Players need a valid invite code to join', icon: Link2 },
] satisfies { value: Group['join_method']; label: string; description: string; icon: typeof Globe }[];

export function AdminPrivacyTab({
  playerCommunity = false,
  visibility,
  joinMethod,
  inviteCode,
  inviteCodeExpiresAt,
  inviteLoading = false,
  inviteError = false,
  onRetryInvite,
  canRegenerate = true,
  editable = true,
  onVisibilityChange,
  onJoinMethodChange,
  onRegenerateCode,
}: AdminPrivacyTabProps) {
  const { toast } = useToast();
  const [pendingExpiry, setPendingExpiry] = useState<typeof EXPIRY_OPTIONS[number]['value']>('never');
  const [regenerating, setRegenerating] = useState(false);

  // Compute the current code's expiry display state. NULL means
  // "never expires"; past = "expired", future = "expires …".
  const expiryState = (() => {
    if (!inviteCode) return null;
    if (!inviteCodeExpiresAt) return { tone: 'neutral' as const, label: 'Never expires' };
    const at = new Date(inviteCodeExpiresAt);
    const expired = at.getTime() < Date.now();
    if (expired) return { tone: 'danger' as const, label: `Expired ${at.toLocaleString()}` };
    return { tone: 'info' as const, label: `Expires ${at.toLocaleString()}` };
  })();

  const handleRegenerate = async () => {
    const opt = EXPIRY_OPTIONS.find((o) => o.value === pendingExpiry);
    setRegenerating(true);
    try {
      await onRegenerateCode(opt?.seconds ?? null);
    } finally {
      setRegenerating(false);
    }
  };

  const copy = async (value: string, label: string) => {
    try { await copyCommunityText(value); toast({ title: `${label} copied` }); }
    catch { toast({ title: 'Could not copy', description: 'Please try again.', variant: 'destructive' }); }
  };
  const copyInviteCode = () => inviteCode && copy(inviteCode, 'Invite code');
  const copyInviteLink = () => inviteCode && copy(communityInviteUrl(inviteCode), 'Invite link');
  const inviteUnavailable = !inviteCode || expiryState?.tone === 'danger' || inviteError || regenerating;

  return (
    <div className="space-y-6">
      {playerCommunity ? (
        <div className="flex gap-3 rounded-2xl bg-emerald-600/10 p-4">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-emerald-800 dark:text-emerald-300" aria-hidden />
          <div>
            <p className="font-semibold">Private community</p>
            <p className="mt-1 text-sm leading-5">Only members can see this community. Members can share the invite code, link or QR code.</p>
          </div>
        </div>
      ) : <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Eye className="h-5 w-5" />
            Visibility
          </CardTitle>
          <CardDescription>
            Control who can find and view your group.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RadioGroup value={visibility} disabled={!editable} onValueChange={value => {
            const next = VISIBILITY_OPTIONS.find(option => option.value === value);
            if (next) onVisibilityChange(next.value);
          }} className="gap-2" aria-label="Visibility">
            {VISIBILITY_OPTIONS.map((option) => (
              <div key={option.value} className="flex min-h-11 items-start gap-2.5">
                <RadioGroupItem value={option.value} id={`visibility-${option.value}`} className="mt-1" />
                <Label htmlFor={`visibility-${option.value}`} className="flex flex-col cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <option.icon className="h-4 w-4" />
                    {option.label}
                  </span>
                  <span className="text-sm text-muted-foreground">{option.description}</span>
                </Label>
              </div>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>}

      {/* Join Method */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5" />
            Join Method
          </CardTitle>
          <CardDescription>
            {playerCommunity ? 'Choose whether players with an invite also need approval.' : 'How can new members join your group?'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RadioGroup value={joinMethod} disabled={!editable} onValueChange={value => {
            const next = JOIN_OPTIONS.find(option => option.value === value);
            if (next) onJoinMethodChange(next.value);
          }} className="gap-2" aria-label="Join method">
            {JOIN_OPTIONS.filter(option => !playerCommunity || option.value !== 'open').map((option) => (
              <div key={option.value} className="flex min-h-11 items-start gap-2.5">
                <RadioGroupItem value={option.value} id={`join-${option.value}`} className="mt-1" />
                <Label htmlFor={`join-${option.value}`} className="flex flex-col cursor-pointer">
                  <span className="flex items-center gap-2 font-medium">
                    <option.icon className="h-4 w-4" />
                    {option.label}
                  </span>
                  <span className="text-sm text-muted-foreground">{playerCommunity && option.value === 'invite_only' ? 'A valid invitation lets players in right away' : option.description}</span>
                </Label>
              </div>
            ))}
          </RadioGroup>
        </CardContent>
      </Card>

      {/* Invite Code */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            Invite Code
          </CardTitle>
          <CardDescription>
            Share this code to invite new members.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {inviteError && <div className="flex flex-wrap items-center gap-2 text-sm" role="alert">Could not load the invite code. <Button type="button" variant="outline" className="min-h-11" onClick={onRetryInvite}>Try again</Button></div>}
          <div className="flex min-w-0 items-center gap-2 rounded-lg bg-muted p-2.5 font-mono text-base sm:text-lg">
            <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{inviteLoading ? 'Loading invite…' : inviteCode || 'No active code'}</span>
            <Button type="button" variant="ghost" size="icon" className="h-11 w-11 shrink-0" onClick={copyInviteCode} aria-label="Copy invite code" disabled={inviteUnavailable}>
              <Copy className="h-4 w-4" />
            </Button>
          </div>

          {/* Current-code expiry state line — only renders when there's
              an actual code. Color-coded by tone for at-a-glance read. */}
          {expiryState && (
            <div
              className={`flex items-center gap-2 text-xs ${
                expiryState.tone === 'danger'
                  ? 'text-destructive'
                  : expiryState.tone === 'info'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-muted-foreground'
              }`}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>{expiryState.label}</span>
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="outline" className="min-h-11 flex-1" onClick={copyInviteLink} disabled={inviteUnavailable}>
              <Link2 className="h-4 w-4 mr-2" />
              Copy Invite Link
            </Button>
          </div>

          {/* Rotate row — duration picker + Regenerate together so the
              owner doesn't accidentally regenerate without a chance to
              set expiry. Defaults to "Never" so prior behavior is
              preserved unless the user opts in. */}
          {canRegenerate && <div className="flex flex-col sm:flex-row gap-2">
            <Select
              value={pendingExpiry}
              disabled={regenerating}
              onValueChange={(v) => setPendingExpiry(v as typeof pendingExpiry)}
            >
              <SelectTrigger className="h-11 sm:max-w-[200px]" aria-label="New invite expiry">
                <Clock className="h-4 w-4 mr-2 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EXPIRY_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button variant="outline" className="min-h-11" onClick={handleRegenerate} disabled={regenerating || inviteLoading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${regenerating ? 'animate-spin' : ''}`} />
              {regenerating ? 'Regenerating…' : 'Regenerate'}
            </Button>
          </div>}

          {canRegenerate && <p className="text-xs text-muted-foreground">
            Regenerating immediately invalidates the old code. Anyone with the old code won't be able to join.
          </p>}
        </CardContent>
      </Card>
    </div>
  );
}
