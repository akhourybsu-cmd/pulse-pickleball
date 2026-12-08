import { useState, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CommunityBrandMark } from '../CommunityBrandMark';
import { Button } from '@/components/ui/button';
import { Camera, Loader2, X } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getErrorMessage } from '@/lib/getErrorMessage';
import {
  IMAGE_FILE_ACCEPT,
  prepareImageForUpload,
  storagePathFromPublicUrl,
  type ImageFit,
} from '@/lib/images/prepareImageUpload';
import { cn } from '@/lib/utils';

export type GroupType = 'crew' | 'league' | 'open_play' | 'tournament' | 'venue_official' | 'club';

interface AdminGeneralTabProps {
  city?: string; state?: string; onCityChange?: (value: string) => void; onStateChange?: (value: string) => void;
  name: string;
  description: string;
  type: GroupType;
  groupId: string;
  iconUrl: string | null;
  editable?: boolean;
  communityStyle?: boolean;
  onNameChange: (name: string) => void;
  onDescriptionChange: (description: string) => void;
  onTypeChange: (type: GroupType) => void;
  onIconUrlChange: (url: string | null) => void;
}

const GROUP_TYPES: { value: GroupType; label: string; description: string }[] = [
  { value: 'crew', label: 'Crew', description: 'A tight-knit group of regular players' },
  { value: 'league', label: 'League', description: 'Organized competitive play' },
  { value: 'open_play', label: 'Open Play', description: 'Drop-in sessions open to all' },
  { value: 'tournament', label: 'Tournament', description: 'Tournament teams and brackets' },
  { value: 'club', label: 'Pickleball Club', description: 'A community for your club and its programming' },
];

export function AdminGeneralTab({
  city, state, onCityChange, onStateChange,
  name,
  description,
  type,
  groupId,
  iconUrl,
  editable = true,
  communityStyle = false,
  onNameChange,
  onDescriptionChange,
  onTypeChange,
  onIconUrlChange,
}: AdminGeneralTabProps) {
  const [uploading, setUploading] = useState(false);
  const [avatarFit, setAvatarFit] = useState<ImageFit>('contain');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const cardStyle = communityStyle && 'rounded-2xl border-border/75 hover:shadow-sm';

  const handleAvatarClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editable || uploading) return;

    setUploading(true);
    try {
      const prepared = await prepareImageForUpload(file, {
        maxInputMB: 12,
        maxOutputMB: 5,
        maxDimension: 1024,
        minWidth: 320,
        minHeight: 320,
        quality: 0.92,
        squareFit: avatarFit,
      });
      // IMPORTANT: storage RLS expects the first folder segment to be the groupId UUID.
      const filePath = `${groupId}/avatar-${Date.now()}.${prepared.extension}`;

      const { error: uploadError } = await supabase.storage
        .from('groups')
        .upload(filePath, prepared.blob, {
          upsert: false,
          contentType: prepared.blob.type,
          cacheControl: '31536000',
        });

      if (uploadError) throw uploadError;

      const { data: { publicUrl } } = supabase.storage
        .from('groups')
        .getPublicUrl(filePath);

      // Update group icon_url in database
      const previousPath = storagePathFromPublicUrl(iconUrl, 'groups');
      const update = supabase
        .from('groups')
        .update({ icon_url: publicUrl })
        .eq('id', groupId);
      const { data, error: updateError } = await (iconUrl ? update.eq('icon_url', iconUrl) : update.is('icon_url', null)).select('id').maybeSingle();

      if (updateError || !data) {
        await supabase.storage.from('groups').remove([filePath]);
        throw updateError ?? new Error('The avatar was not saved. Reload the community and try again.');
      }

      onIconUrlChange(publicUrl);
      if (previousPath?.startsWith(`${groupId}/`) && previousPath !== filePath) {
        void supabase.storage.from('groups').remove([previousPath]);
      }
      toast({
        title: 'Avatar updated',
        description: `${avatarFit === 'contain' ? 'Full image shown' : 'Frame filled'} at ${prepared.width}×${prepared.height}px.`,
      });
    } catch (error: unknown) {
      console.error('Error uploading avatar:', error);
      toast({
        title: 'Upload failed',
        description: getErrorMessage(error, 'Failed to upload image'),
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleRemoveAvatar = async () => {
    if (!iconUrl || !editable || uploading) return;
    setUploading(true);
    try {
      const previousPath = storagePathFromPublicUrl(iconUrl, 'groups');
      const { data, error } = await supabase
        .from('groups')
        .update({ icon_url: null })
        .eq('id', groupId)
        .eq('icon_url', iconUrl)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('The avatar was not removed. Reload the community and try again.');

      onIconUrlChange(null);
      if (previousPath?.startsWith(`${groupId}/`)) void supabase.storage.from('groups').remove([previousPath]);
      toast({ title: 'Avatar removed' });
    } catch (error: unknown) {
      console.error('Error removing avatar:', error);
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to remove avatar'), variant: 'destructive' });
    } finally {
      setUploading(false);
    }
  };

  return (
    <fieldset className={cn('min-w-0 space-y-5', communityStyle && 'space-y-3 sm:space-y-4')} disabled={!editable}>
      {/* Avatar Upload Card */}
      <Card className={cn('overflow-hidden border-border/60', cardStyle)}>
        <CardHeader className={cn('pb-3', communityStyle && 'border-b border-border/60 bg-primary/[0.04] p-4 sm:px-5')}>
          <CardTitle className="text-base">{communityStyle ? 'Community photo' : 'Group Avatar'}</CardTitle>
          <CardDescription>
            A square image works best. Shown across feeds, chat, and member lists.
          </CardDescription>
        </CardHeader>
        <CardContent className={communityStyle ? 'p-4 sm:p-5' : undefined}>
          <div className={cn('flex flex-col items-center gap-5 sm:flex-row sm:items-start', communityStyle && 'flex-row items-start gap-3 sm:gap-4')}>
            <button
              type="button"
              onClick={handleAvatarClick}
              disabled={uploading}
              className={cn('group relative h-28 w-28 shrink-0 overflow-hidden rounded-2xl bg-muted ring-1 ring-border focus:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60', communityStyle && 'h-16 w-16 rounded-xl sm:h-24 sm:w-24 sm:rounded-2xl')}
              aria-label="Upload group avatar"
            >
              <CommunityBrandMark group={{name: name || 'Your community', icon_url: iconUrl}} className={cn('h-full w-full text-[112px]', communityStyle && 'text-[64px] sm:text-[96px]')} />
              <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-center justify-center">
                <Camera className="h-6 w-6 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              {uploading && (
                <div className="absolute inset-0 flex items-center justify-center bg-background/80">
                  <Loader2 className="h-6 w-6 animate-spin text-primary" />
                </div>
              )}
            </button>
            <div className={cn('min-w-0 flex-1 space-y-3 text-center sm:text-left', communityStyle && 'text-left')}>
              <div className={cn('flex flex-wrap justify-center gap-2 sm:justify-start', communityStyle && 'justify-start gap-1.5')}>
                <Button variant="default" className={cn('min-h-11', communityStyle && 'gap-1.5 rounded-xl px-2.5 sm:px-3')} onClick={handleAvatarClick} disabled={uploading}>
                  <Camera className="h-4 w-4 mr-2" />
                  {iconUrl ? 'Change photo' : 'Upload photo'}
                </Button>
                {iconUrl && (
                  <Button variant="ghost" className="min-h-11" onClick={handleRemoveAvatar} disabled={uploading}>
                    <X className="h-4 w-4 mr-2" />
                    Remove
                  </Button>
                )}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-foreground">Frame the next upload</p>
                <div role="group" aria-label="Avatar image fit" className="inline-flex max-w-full rounded-lg border border-border bg-background p-1">
                  {([['contain', 'Show full image'], ['cover', 'Fill frame']] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setAvatarFit(value)}
                      aria-pressed={avatarFit === value}
                      className={cn(
                        'min-h-11 min-w-0 rounded-md px-2 py-1.5 text-xs font-semibold leading-tight transition-colors sm:px-2.5',
                        avatarFit === value
                          ? 'bg-foreground text-background shadow-sm'
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                JPG, PNG or WebP · Up to 12MB · At least 320×320px
              </p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept={IMAGE_FILE_ACCEPT}
              className="hidden"
              onChange={handleFileChange}
            />
          </div>
        </CardContent>
      </Card>

      {/* Basic Info Card */}
      <Card className={cn('border-border/60', cardStyle)}>
        <CardHeader className={cn('pb-3', communityStyle && 'border-b border-border/60 bg-primary/[0.04] p-4 sm:px-5')}>
          <CardTitle className="text-base">Basic Information</CardTitle>
          <CardDescription>
            Update your group's name, description, and type.
          </CardDescription>
        </CardHeader>
        <CardContent className={cn('space-y-5', communityStyle && 'p-4 sm:p-5')}>
          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="group-name">Group Name</Label>
              <span className="text-[10px] text-muted-foreground tabular-nums">{name.length}/50</span>
            </div>
            <Input
              id="group-name"
              value={name}
              onChange={(e) => onNameChange(e.target.value)}
              placeholder="Enter group name"
              className="h-11 text-base sm:text-sm"
              maxLength={50}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="group-description">Description</Label>
              <span className="text-[10px] text-muted-foreground tabular-nums">{description.length}/500</span>
            </div>
            <Textarea
              id="group-description"
              value={description}
              onChange={(e) => onDescriptionChange(e.target.value)}
              placeholder="What is this group about?"
              rows={4}
              className="text-base sm:text-sm"
              maxLength={500}
            />
          </div>

          {type!=='venue_official' && onCityChange && onStateChange && <div className="space-y-2"><p className="text-xs text-muted-foreground">Optional home area for local discovery. This is shown on public community cards.</p><div className="grid gap-3 sm:grid-cols-2"><label className="space-y-1 text-sm">City / town<Input value={city??''} onChange={e=>onCityChange(e.target.value)} maxLength={80}/></label><label className="space-y-1 text-sm">State / region<Input value={state??''} onChange={e=>onStateChange(e.target.value)} maxLength={80}/></label></div></div>}
          <div className="space-y-1.5">
            <Label htmlFor="group-type">Group Type</Label>
            <Select value={type} onValueChange={onTypeChange} disabled={!editable || type === 'venue_official'}>
              <SelectTrigger id="group-type" className="h-auto min-h-11 text-left text-base sm:text-sm">
                <SelectValue placeholder="Select type" />
              </SelectTrigger>
              <SelectContent>
                {type === 'venue_official' && <SelectItem value="venue_official">Official venue community</SelectItem>}
                {GROUP_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value} textValue={t.label} className="min-h-11">
                    <div className="flex max-w-[min(25rem,calc(100vw-6rem))] flex-col whitespace-normal">
                      <span>{t.label}</span>
                      <span className="text-xs text-muted-foreground">{t.description}</span>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>
    </fieldset>
  );
}
