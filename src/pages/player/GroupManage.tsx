import { VenueAdminPageActions } from "@/components/venue/VenueAdminPageHeader";
import { useVenueAdminLayout } from '@/components/venue/VenueAdminLayout';
import { VenueTheme } from '@/components/venue/VenueTheme';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  LayoutDashboard,
  LayoutGrid,
  Lock,
  Palette,
  Plug,
  Save,
  Settings,
  Shield,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useToast } from '@/hooks/use-toast';
import { useGroupSettings } from '@/hooks/useGroupSettings';
import { useGroupMembers } from '@/hooks/useGroupMembers';
import { useGroupRealtime } from '@/hooks/useGroupRealtime';
import { useIsMobile } from '@/hooks/use-mobile';
import { useReturnNavigation } from '@/hooks/useReturnNavigation';
import { usePlayerCommunityInvite } from '@/hooks/usePlayerCommunityInvite';
import { communityAbilities } from '@/lib/community/navigation';
import { withAuthDeadline } from '@/lib/authDeadline';
import { CommunityBrandMark } from '@/components/community/CommunityBrandMark';
import { AdminPeopleTab } from '@/components/community/admin/AdminPeopleTab';
import { AdminGeneralTab, GroupType } from '@/components/community/admin/AdminGeneralTab';
import { AdminPrivacyTab } from '@/components/community/admin/AdminPrivacyTab';
import { AdminPermissionsTab } from '@/components/community/admin/AdminPermissionsTab';
import { AdminRolesTab } from '@/components/community/admin/AdminRolesTab';
import { AdminDangerZoneTab } from '@/components/community/admin/AdminDangerZoneTab';
import { AdminVenueTab } from '@/components/community/admin/AdminVenueTab';
import { VenueStaffSection } from '@/components/community/admin/VenueStaffSection';
import { VenueAdminOverview } from '@/components/community/admin/VenueAdminOverview';
import {
  VenueAdminShell,
  type VenueAdminNavItem,
} from '@/components/community/admin/VenueAdminShell';
import type { VenueRole } from '@/components/venue/VenueStaffContext';
import { getErrorMessage } from '@/lib/getErrorMessage';
import type { Group } from '@/hooks/useGroups';
import { useVenueModules } from '@/hooks/useVenueModules';
import { VenueModulesPanel } from '@/components/venue/VenueModulesPanel';
import { usePrivateVenueSandbox } from '@/hooks/usePrivateVenueSandbox';
import { PrivateVenueNotice } from '@/components/venue/PrivateVenueNotice';
import { resolveVenueAdminTab } from '@/lib/venues/navigation';
import { VenueIntegrationsPanel } from '@/components/venue/VenueIntegrationsPanel';

const PLAYER_ADMIN_TABS = [
  { value: 'general', label: 'Profile', icon: Settings, ownerOnly: true },
  { value: 'people', label: 'People', icon: Users },
  { value: 'privacy', label: 'Privacy', icon: Lock, ownerOnly: true },
  { value: 'permissions', label: 'Permissions', icon: Shield, ownerOnly: true },
  { value: 'roles', label: 'Roles', icon: ShieldCheck },
  { value: 'danger', label: 'Danger zone', icon: AlertTriangle },
] as const;

export default function GroupManage() {
  const inVenueConsole = useVenueAdminLayout();
  const { groupId } = useParams<{ groupId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const mobile = useIsMobile();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [group, setGroup] = useState<Group | null>(null);
  const modules = useVenueModules(group?.venue_id);
  const privateSample = usePrivateVenueSandbox(group?.venue_id);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [isVenueOwner, setIsVenueOwner] = useState(false);
  const [venueVerified, setVenueVerified] = useState(false);
  const [canManageCommunity, setCanManageCommunity] = useState(false);
  const [venueRole, setVenueRole] = useState<VenueRole | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const groupPath = `/player/community/group/${groupId}`;
  const communityReturn = useReturnNavigation(groupPath, 'Community');
  const setActiveTab = (tab: string) => {
    if(tab==='competitions'){navigate(`/player/community/group/${groupId}/competitions`);return;}
    if(tab==='events'){navigate(`/player/community/group/${groupId}/events/manage`);return;}
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    navigate({ search: `?${next}`, hash: location.hash }, { state: location.state });
  };
  
  // Form state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [type, setType] = useState<GroupType>('crew');
  const [visibility, setVisibility] = useState<Group['visibility']>('unlisted');
  const [joinMethod, setJoinMethod] = useState<Group['join_method']>('open');
  const [iconUrl, setIconUrl] = useState<string | null>(null);
  
  // Hooks
  const authorizedGroupId = group?.id === groupId ? groupId : undefined;
  const playerCommunity = group && !group.venue_id && group.type !== 'venue_official';
  const { settings, loading: loadingSettings, error: settingsError, saving: savingSettings, updateSetting, refetch: refetchSettings } = useGroupSettings(authorizedGroupId);
  const {
    members, pendingMembers, loading: loadingMembers, isError: membersError, approveMember, rejectMember,
    removeMember, banMember, updateRole, refetch: refetchMembers,
  } = useGroupMembers(authorizedGroupId);
  const invite = usePlayerCommunityInvite(playerCommunity && isOwner && requestedTab === 'privacy' ? authorizedGroupId : undefined);
  useGroupRealtime(playerCommunity ? authorizedGroupId : undefined);

  const fetchGroup = useCallback(async () => {
    if (!groupId) return;
    const request = requestSequence.current + 1;
    requestSequence.current = request;
    const current = () => request === requestSequence.current;
    setLoading(true);
    setLoadError(false);
    try {
      const { data: { user }, error: authError } = await withAuthDeadline(() => supabase.auth.getUser());
      if (!current()) return;
      if (authError) throw authError;
      if (!user) {
        navigate('/auth');
        return;
      }
      setCurrentUserId(user.id);

      // Community moderation and venue management are separate authorities.
      // Resolve both before deciding access so a venue manager can edit the
      // facility without also being handed chat/member moderation powers.
      const [groupResult, membershipResult] = await withAuthDeadline(signal => Promise.all([
        supabase
          .from('groups')
          .select(
            '*, venues:venue_id (id, owner_id, verification_approved_at, name, slug, logo_url, cover_image_url, logo_crop, cover_crop, logo_image_fit, cover_image_fit, logo_shape, cover_focal_point, primary_color, secondary_color, accent_color, background_color, surface_color, text_color, logo_background_color, tagline, welcome_headline, welcome_message, city, state, phone, email, website_url, hours_of_operation)',
          )
          .eq('id', groupId)
          .abortSignal(signal)
          .single(),
        supabase
          .from('group_members')
          .select('role,status')
          .eq('group_id', groupId)
          .eq('user_id', user.id)
          .abortSignal(signal)
          .maybeSingle(),
      ]));

      if (!current()) return;
      if (groupResult.error) throw groupResult.error;
      if (membershipResult.error) throw membershipResult.error;
      const groupData = groupResult.data as typeof groupResult.data & { venues?: Group['venue'] };
      const membership = membershipResult.data?.status === 'active' ? membershipResult.data : null;
      const communityAccess = membership?.role === 'owner' || membership?.role === 'moderator';

      let resolvedVenueRole: VenueRole | null = null;
      if (groupData.venue_id) {
        const { data: staffRows, error: staffError } = await withAuthDeadline(signal => supabase
          .from('venue_staff_public')
          .select('role')
          .eq('venue_id', groupData.venue_id)
          .eq('user_id', user.id)
          .abortSignal(signal));
        if (!current()) return;
        if (staffError) throw staffError;
        resolvedVenueRole = ((staffRows?.[0] as { role?: VenueRole } | undefined)?.role ?? null);
      }

      const facilityAccess =
        groupData.venues?.owner_id === user.id ||
        resolvedVenueRole === 'owner' ||
        resolvedVenueRole === 'manager' ||
        membership?.role === 'owner';

      if (!communityAccess && !facilityAccess) {
        toast({ title: 'Access denied', description: 'Community management requires an active organizer role.', variant: 'destructive' });
        navigate(`/player/community/group/${groupId}`, { replace: true });
        return;
      }

      setIsOwner(membership?.role === 'owner');
      setIsVenueOwner(groupData.venues?.owner_id === user.id);
      setVenueVerified(!!groupData.venues?.verification_approved_at);
      setCanManageCommunity(communityAccess);
      setVenueRole(resolvedVenueRole);

      const normalizedGroup = {
        ...groupData,
        venue: groupData.venues ?? null,
      } as Group;
      setGroup(normalizedGroup);
      setName(groupData.name);
      setDescription(groupData.description || '');
      setCity(groupData.city || '');
      setState(groupData.state || '');
      setType((groupData.type as GroupType) || 'crew');
      setVisibility(groupData.visibility);
      setJoinMethod(groupData.join_method);
      setIconUrl(groupData.icon_url);
    } catch (error) {
      if (!current()) return;
      console.error('Error fetching group:', error);
      setLoadError(true);
    } finally {
      if (current()) setLoading(false);
    }
  }, [groupId, navigate, toast]);

  useEffect(() => {
    if (groupId) void fetchGroup();
    return () => { requestSequence.current = requestSequence.current + 1; };
  }, [fetchGroup, groupId]);

  const invalidateGroup = () => {
    void queryClient.invalidateQueries({ queryKey: ['groups'] });
    void queryClient.invalidateQueries({ queryKey: ['community-discovery'] });
    void queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] });
  };
  const profile = {
    name: name.trim(), description: description.trim() || null,
    city: city.trim() || null, state: state.trim() || null, type,
  };
  const privacy = { visibility, join_method: joinMethod };
  const profileChanged = group && (profile.name !== group.name || profile.description !== group.description ||
    profile.city !== (group.city || null) || profile.state !== (group.state || null) || profile.type !== group.type);
  const privacyChanged = group && (privacy.visibility !== group.visibility || privacy.join_method !== group.join_method);

  const handleSave = async (section: 'general' | 'privacy') => {
    if (!groupId || !group || !isOwner || saving || (section === 'general' && !profile.name)) return;
    const updates = group.venue_id ? { ...profile, ...privacy } : section === 'general' ? profile : privacy;

    setSaving(true);
    try {
      const { data, error } = await supabase
        .from('groups')
        .update(updates)
        .eq('id', groupId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Community settings were not saved. Check your access and try again.');

      setGroup(current => current?.id === groupId ? { ...current, ...updates } : current);
      toast({ title: 'Changes saved' });
      invalidateGroup();
    } catch (error: unknown) {
      console.error('Error saving group:', error);
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to save settings'), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  // Optional expiry duration in seconds — null means "never expires".
  // 86400 = 24h, 604800 = 7 days. Driven by the duration picker in
  // AdminPrivacyTab.
  //
  // The live function signature is regenerate_group_invite_code(
  //   p_group_id uuid, p_expires_in_seconds int DEFAULT NULL
  // ) per migration 20260702000000. A later commit on main had the
  // client calling p_ttl_hours and discarding the expiresInSeconds
  // arg, which throws at runtime ("function ... does not exist") AND
  // silently drops the duration picker's value. This restores both
  // the correct param name and the wiring from the picker.
  const regenerateInviteCode = async (expiresInSeconds: number | null = null) => {
    if (!groupId || !isOwner) return;

    try {
      const { data, error } = await supabase.rpc('regenerate_group_invite_code' as never, {
        p_group_id: groupId,
        p_expires_in_seconds: expiresInSeconds,
      } as never);

      if (error) throw error;
      const result = (data ?? {}) as { invite_code?: string; expires_at?: string | null };
      if (!result.invite_code) throw new Error('Failed to generate invite code');

      setGroup(prev =>
        prev && !playerCommunity
          ? {
              ...prev,
              invite_code: result.invite_code!,
              invite_code_expires_at: result.expires_at ?? null,
            }
          : prev,
      );
      if (playerCommunity) void queryClient.invalidateQueries({ queryKey: ['player-community-invite', groupId] });
      invalidateGroup();
      toast({
        title: 'Regenerated',
        description: result.expires_at
          ? `New invite code generated · expires ${new Date(result.expires_at).toLocaleString()}`
          : 'New invite code generated',
      });
    } catch (error: unknown) {
      toast({
        title: 'Error',
        description: getErrorMessage(error, 'Failed to regenerate code'),
        variant: 'destructive',
      });
    }
  };

  const handleLeave = async () => {
    if (!groupId || !currentUserId || isOwner) return false;

    try {
      const { data, error } = await supabase
        .from('group_members')
        .delete()
        .eq('group_id', groupId)
        .eq('user_id', currentUserId)
        .eq('status', 'active')
        .neq('role', 'owner')
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('Your membership has changed. Refresh this page and try again.');

      invalidateGroup();
      void queryClient.invalidateQueries({ queryKey: ['group-members', groupId] });
      void queryClient.invalidateQueries({ queryKey: ['player-community-invite', groupId] });
      toast({ title: 'You left the community' });
      navigate('/player/community', { replace: true });
      return true;
    } catch (error: unknown) {
      console.error('Error leaving group:', error);
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to leave group'), variant: 'destructive' });
      return false;
    }
  };

  const handleDelete = async () => {
    if (!groupId || !isOwner) return false;

    try {
      const { data, error } = await supabase
        .from('groups')
        .delete()
        .eq('id', groupId)
        .select('id')
        .maybeSingle();

      if (error) throw error;
      if (!data) throw new Error('This community was not deleted. Check your access and try again.');

      invalidateGroup();
      void queryClient.invalidateQueries({ queryKey: ['group-members', groupId] });
      void queryClient.invalidateQueries({ queryKey: ['player-community-invite', groupId] });
      toast({ title: 'Community deleted' });
      navigate('/player/community', { replace: true });
      return true;
    } catch (error: unknown) {
      console.error('Error deleting group:', error);
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to delete group'), variant: 'destructive' });
      return false;
    }
  };

  const handlePromoteToModerator = async (memberId: string): Promise<boolean> => {
    if (!isOwner) return false;
    try {
      await updateRole(memberId, 'moderator');
      return true;
    } catch {
      return false;
    }
  };

  const handleDemoteToMember = async (memberId: string): Promise<boolean> => {
    if (!isOwner) return false;
    try {
      await updateRole(memberId, 'member');
      return true;
    } catch {
      return false;
    }
  };

  const handleTransferOwnership = async (newOwnerId: string): Promise<boolean> => {
    if (!groupId || !currentUserId || !isOwner) return false;

    try {
      const newOwnerMember = members.find(m => m.user_id === newOwnerId && m.user_id !== currentUserId && m.status === 'active' && m.role !== 'owner');

      if (!newOwnerMember) {
        toast({ title: 'Error', description: 'Could not find the selected member', variant: 'destructive' });
        return false;
      }

      // One transaction moves the community owner and, for official venues,
      // venues.owner_id plus the venue_staff owner role. The old two-request
      // flow could partially fail and leave two owners behind.
      const { data: transferResult, error } = await supabase.rpc('transfer_group_ownership', {
        p_group_id: groupId,
        p_new_owner_id: newOwnerId,
      });
      if (error) throw error;
      const venueTransferred =
        !!transferResult &&
        typeof transferResult === 'object' &&
        !Array.isArray(transferResult) &&
        transferResult.venue_transferred === true;

      setIsOwner(false);
      if (venueTransferred) {
        setVenueRole('manager');
        setIsVenueOwner(false);
      }
      await Promise.all([
        refetchMembers(),
        fetchGroup(),
        queryClient.invalidateQueries({ queryKey: ['groups'] }),
        queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] }),
        queryClient.invalidateQueries({ queryKey: ['group-members', groupId] }),
        group?.venue_id
          ? queryClient.invalidateQueries({ queryKey: ['venue-staff', group.venue_id] })
          : Promise.resolve(),
        group?.venue_id
          ? queryClient.invalidateQueries({ queryKey: ['my-venue-role', group.venue_id] })
          : Promise.resolve(),
      ]);

      const nextName =
        newOwnerMember.profile?.display_name ||
        newOwnerMember.profile?.full_name ||
        'The selected member';
      toast({
        title: 'Ownership transferred',
        description: venueTransferred
          ? `${nextName} now owns the community and venue settings. You are now a moderator and venue manager.`
          : `${nextName} now owns this community. You are now a moderator.`,
      });
      return true;
    } catch (error: unknown) {
      console.error('Error transferring ownership:', error);
      toast({ title: 'Error', description: getErrorMessage(error, 'Failed to transfer ownership'), variant: 'destructive' });
      return false;
    }
  };

  if (loading || (!loadError && group && group.id !== groupId)) {
    return (
      <div className="container max-w-3xl mx-auto px-4 py-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (!group || loadError) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-12 text-center" role="alert">
        <h1 className="text-xl font-semibold">Couldn’t load community management</h1>
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="outline" onClick={communityReturn.goBack}>Back to community</Button>
          {loadError && <Button onClick={() => void fetchGroup()}>Try again</Button>}
        </div>
      </div>
    );
  }

  // Once a group is linked to a venue, its managers must always receive the
  // venue console. Gating this shell behind the player-facing feature flag can
  // otherwise leave a valid manager with an empty generic settings page.
  const showsVenueAdmin = !!group.venue_id;
  const canManageFacility =
    isVenueOwner || venueRole === 'owner' || venueRole === 'manager' || isOwner;
  const standardTabs = PLAYER_ADMIN_TABS.filter(tab => isOwner || !('ownerOnly' in tab));
  const activeTab = showsVenueAdmin
    ? resolveVenueAdminTab(requestedTab, canManageFacility, canManageCommunity, modules.booking || modules.facility || modules.loading)
    : standardTabs.find(tab => tab.value === requestedTab)?.value ?? standardTabs[0].value;
  const abilities = communityAbilities(settingsError || loadingSettings ? group.settings : settings, {
    status: 'active', role: isOwner ? 'owner' : 'moderator',
  });

  const venueItems: VenueAdminNavItem[] = [
    ...(canManageFacility
      ? [
          { value: 'overview', label: 'Overview', description: 'Venue health and shortcuts', icon: LayoutDashboard, section: 'venue' as const },
          { value: 'competitions', label: 'Round robins & leagues', shortLabel: 'Competitions', description: 'Match play, league seasons, rosters and standings', icon: LayoutDashboard, section: 'venue' as const },
          { value: 'events', label: 'Events & registrations', shortLabel: 'Events', description: 'Schedule, court allocations, pricing and attendance', icon: LayoutDashboard, section: 'venue' as const },
          { value: 'profile', label: 'Profile & brand', shortLabel: 'Profile', description: 'Identity, imagery, and contact details', icon: Palette, section: 'venue' as const },
          { value: 'integrations', label: 'Integrations', description: 'Your PULSE address and connected services', icon: Plug, section: 'venue' as const },
          { value: 'modules', label: privateSample ? 'Included features' : 'Plan & upgrades', shortLabel: privateSample ? 'Features' : 'Upgrades', description: privateSample ? 'Sample access · no subscription' : 'Free plan, ownership and $10/month features', icon: ShieldCheck, section: 'venue' as const },
          ...((modules.booking || modules.facility) ? [{ value: 'facility', label: 'Courts & hours', shortLabel: 'Facility', description: 'Booking inventory and availability', icon: LayoutGrid, section: 'venue' as const }] : []),
          { value: 'staff', label: 'Staff access', shortLabel: 'Staff', description: 'Venue roles and operations access', icon: ShieldCheck, section: 'venue' as const },
        ]
      : []),
    ...(canManageCommunity
      ? [
          { value: 'general', label: 'Community profile', shortLabel: 'Community', description: 'Name, description, and identity', icon: Settings, section: 'community' as const },
          { value: 'permissions', label: 'Member permissions', shortLabel: 'Permissions', description: 'Venue posting and chat controls', icon: Shield, section: 'community' as const },
          { value: 'privacy', label: 'Access & privacy', shortLabel: 'Access', description: 'Visibility, joining, and invite codes', icon: Lock, section: 'community' as const },
          { value: 'roles', label: 'Community roles', shortLabel: 'Roles', description: 'Owner and moderator authority', icon: Users, section: 'community' as const },
          { value: 'danger', label: 'Danger zone', shortLabel: 'Danger', description: 'Leave or permanently remove the space', icon: AlertTriangle, section: 'advanced' as const },
        ]
      : []),
  ];

  const memberContentState = loadingMembers
    ? <Skeleton className="h-28 rounded-2xl" aria-label="Loading members" />
    : membersError ? (
      <div className="space-y-3 rounded-2xl border bg-card p-4" role="alert">
        <p className="text-sm">Couldn’t load community members.</p>
        <Button variant="outline" onClick={() => void refetchMembers()}>Try again</Button>
      </div>
    ) : null;

  const panels = (
    <>
      {showsVenueAdmin && canManageFacility && group.venue_id && (
        <>
          <TabsContent value="overview" className="mt-0">
            <VenueAdminOverview
              venueId={group.venue_id}
              groupId={groupId!}
              venueName={group.venue?.name ?? group.name}
              memberCount={members.length}
              accent={group.venue?.primary_color}
              canManageCommunity={canManageCommunity}
              chatEnabled={settings.chat_enabled}
              bookingEnabled={modules.booking}
              operationsEnabled={modules.facility}
              accessLoading={modules.loading}
              accessError={modules.isError}
              onRetryAccess={() => void modules.refetch()}
              viewerId={currentUserId}
              verified={venueVerified}
              isOwner={isVenueOwner}
              privateSample={privateSample}
              onMembers={() => navigate(`/player/community/group/${groupId}?view=community&tab=members`)}
              onVerification={() => navigate(`/player/venue-requests?venue=${group.venue_id}`)}
              onOpenTab={setActiveTab}
              onOperations={() => navigate(`/player/community/group/${groupId}/ops`)}
              onOpenVenueTab={(tab) =>
                navigate(
                  `/player/community/group/${groupId}${tab === 'home' ? '' : `?tab=${tab}`}`,
                )
              }
            />
          </TabsContent>
          <TabsContent value="modules" className="mt-0"><VenueModulesPanel venueId={group.venue_id} venueName={group.venue?.name ?? group.name} verified={venueVerified} canVerify={isVenueOwner} privateSample={privateSample} /></TabsContent>
          <TabsContent value="integrations" className="mt-0"><VenueIntegrationsPanel venueId={group.venue_id} groupId={groupId!} canManageCommunity={canManageCommunity} /></TabsContent>
          <TabsContent value="profile" className="mt-0">
            <AdminVenueTab
              groupId={groupId!}
              venueId={group.venue_id}
              isVerified={!!group.is_venue_verified}
              mode="profile"
              onBrandSaved={brand => setGroup(current => current?.venue ? { ...current, venue: { ...current.venue, ...brand } } : current)}
            />
          </TabsContent>
          <TabsContent value="facility" className="mt-0">
            {(modules.booking || modules.facility) && <AdminVenueTab
              groupId={groupId!}
              venueId={group.venue_id}
              isVerified={!!group.is_venue_verified}
              mode="facility"
            />}
          </TabsContent>
          <TabsContent value="staff" className="mt-0">
            <VenueStaffSection
              venueId={group.venue_id}
              members={members}
              canAssignManagers={isVenueOwner || venueRole === 'owner' || isOwner}
              currentUserId={currentUserId}
            />
          </TabsContent>
        </>
      )}

      {canManageCommunity && (
        <>
          {(showsVenueAdmin || isOwner) && <>
          <TabsContent value="general" className="mt-0 min-w-0 space-y-4">
            {showsVenueAdmin && <PanelSaveBar onSave={() => void handleSave('general')} saving={saving} disabled={!isOwner || !name.trim()} />}
            <AdminGeneralTab
              name={name}
              description={description}
              type={type}
              groupId={groupId!}
              iconUrl={iconUrl}
              editable={isOwner}
              communityStyle={!showsVenueAdmin}
              city={city} state={state} onCityChange={setCity} onStateChange={setState}
              onNameChange={setName}
              onDescriptionChange={setDescription}
              onTypeChange={setType}
              onIconUrlChange={url => { setIconUrl(url); invalidateGroup(); }}
            />
            {!showsVenueAdmin && <CommunitySaveBar onSave={() => void handleSave('general')} saving={saving} disabled={!profile.name || !profileChanged} />}
          </TabsContent>

          <TabsContent value="privacy" className="mt-0 min-w-0 space-y-4">
            {privateSample ? <p className="rounded-2xl border bg-card p-5 text-sm leading-6">Only your account can access this sample. Its visibility, membership and ownership are locked so your testing stays private.</p> : <>
            {showsVenueAdmin && <PanelSaveBar onSave={() => void handleSave('privacy')} saving={saving} disabled={!isOwner || !name.trim()} />}
            <AdminPrivacyTab
              visibility={visibility}
              joinMethod={joinMethod}
              inviteCode={playerCommunity ? invite.rawInviteCode : group.invite_code}
              inviteCodeExpiresAt={playerCommunity ? invite.expiresAt : group.invite_code_expires_at}
              inviteLoading={!!playerCommunity && invite.isLoading}
              inviteError={!!playerCommunity && invite.isError}
              onRetryInvite={() => void invite.refetch()}
              canRegenerate={isOwner}
              editable={isOwner}
              onVisibilityChange={setVisibility}
              onJoinMethodChange={setJoinMethod}
              onRegenerateCode={regenerateInviteCode}
            />
            {!showsVenueAdmin && <CommunitySaveBar onSave={() => void handleSave('privacy')} saving={saving} disabled={!privacyChanged} />}
            </>}
          </TabsContent>

          <TabsContent value="permissions" className="mt-0 min-w-0">
            {loadingSettings ? <Skeleton className="h-28 rounded-2xl" aria-label="Loading permissions" /> : settingsError ? (
              <div className="space-y-3 rounded-2xl border bg-card p-4" role="alert">
                <p className="text-sm">Couldn’t load community permissions.</p>
                <Button variant="outline" onClick={() => void refetchSettings()}>Try again</Button>
              </div>
            ) : <AdminPermissionsTab
              settings={settings}
              saving={savingSettings || !isOwner}
              venueMode={showsVenueAdmin}
              onSettingChange={updateSetting}
            />}
          </TabsContent>
          </>}

          {!showsVenueAdmin && <TabsContent value="people" className="mt-0 min-w-0">
            {memberContentState ?? <AdminPeopleTab
              members={members}
              pendingMembers={pendingMembers}
              currentUserId={currentUserId}
              isOwner={isOwner}
              canApproveMembers={abilities.approveMembers}
              canRemoveMembers={abilities.removeMembers}
              onAction={{ approve: approveMember, reject: rejectMember, remove: removeMember, ban: banMember }}
            />}
          </TabsContent>}

          <TabsContent value="roles" className="mt-0 min-w-0">
            {memberContentState ?? <AdminRolesTab
              members={members}
              currentUserId={currentUserId}
              isOwner={isOwner}
              isVenue={showsVenueAdmin}
              onPromoteToModerator={handlePromoteToModerator}
              onDemoteToMember={handleDemoteToMember}
              onTransferOwnership={handleTransferOwnership}
            />}
          </TabsContent>

          <TabsContent value="danger" className="mt-0 min-w-0">
            {privateSample ? <p className="rounded-2xl border p-5 text-sm leading-6">This owner-only sample cannot be transferred or made public. Ask PULSE to reset or remove the sample venue when you are finished testing it.</p> : <AdminDangerZoneTab
              groupName={group.name}
              isOwner={isOwner}
              onLeave={handleLeave}
              onDelete={handleDelete}
            />}
          </TabsContent>
        </>
      )}
    </>
  );

  if (showsVenueAdmin) {
    const venuePanels = <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">{panels}</Tabs>;
    if (inVenueConsole) return <>{privateSample && <PrivateVenueNotice />}{venuePanels}</>;
    const roleLabel =
      isVenueOwner || venueRole === 'owner'
        ? 'Owner'
        : venueRole === 'manager'
          ? 'Manager'
          : isOwner
            ? 'Owner'
          : canManageCommunity
            ? 'Community moderator'
            : 'Venue staff';
    return (
      <VenueTheme brand={group.venue} variant="admin"><VenueAdminShell
        brand={group.venue}
        venueName={group.venue?.name ?? group.name}
        verified={!!group.is_venue_verified}
        roleLabel={roleLabel}
        accent={group.venue?.primary_color}
        activeTab={activeTab}
        items={venueItems}
        onTabChange={setActiveTab}
        onBack={() => navigate(`/player/community/group/${groupId}`)}
        onViewVenue={() => navigate(`/player/community/group/${groupId}`)}
        onOperations={() => navigate(`/player/community/group/${groupId}/ops`)}
        showOperations={canManageFacility && modules.facility}
      >
        {privateSample && <div className="mb-5"><PrivateVenueNotice /></div>}
        {venuePanels}
      </VenueAdminShell></VenueTheme>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl min-w-0 space-y-3 px-3 pb-8 pt-2 [--accent-foreground:0_0%_100%] [--accent:151_29%_31%] [--primary-foreground:0_0%_100%] [--primary:151_29%_31%] [--ring:151_29%_31%] dark:[--accent-foreground:155_45%_13%] dark:[--accent:81_68%_73%] dark:[--primary-foreground:155_45%_13%] dark:[--primary:81_68%_73%] dark:[--ring:81_68%_73%] sm:px-6 md:space-y-5 md:pt-4">
      <header className="space-y-2">
        <Button type="button" variant="ghost" className="h-11 gap-1.5 rounded-xl px-2.5 hover:bg-primary/10 hover:text-foreground" onClick={communityReturn.goBack}>
          <ArrowLeft className="h-4 w-4" aria-hidden /> Back to {communityReturn.label.toLocaleLowerCase()}
        </Button>
        <div className="relative isolate flex min-w-0 items-center gap-3 overflow-hidden rounded-[1.25rem] bg-[#163e37] p-3.5 text-white shadow-sm sm:gap-4 sm:p-6">
          {group.cover_url && <img src={group.cover_url} alt="" className="pointer-events-none absolute inset-y-0 right-0 -z-10 h-full w-2/3 object-cover opacity-35" />}
          <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-[#163e37] via-[#163e37]/95 to-[#316053]/60" aria-hidden />
          <div className="pointer-events-none absolute -bottom-14 right-5 -z-10 hidden h-40 w-52 -rotate-12 rounded-[3rem] border border-lime-100/15 md:block" aria-hidden>
            <div className="absolute inset-5 rounded-[2.25rem] border border-lime-100/15" />
          </div>
          <CommunityBrandMark group={{ name: group.name, icon_url: iconUrl }} className="h-11 w-11 shrink-0 text-[44px] ring-1 ring-white/20 ring-offset-2 ring-offset-[#163e37] sm:h-14 sm:w-14 sm:text-[56px]" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="text-xs font-medium text-[#d2e5df]">Manage community</p>
              <Badge variant="outline" className="h-auto rounded-full border-lime-100/30 px-1.5 py-0 text-[0.625rem] font-medium text-lime-100">{isOwner ? 'Owner' : 'Moderator'}</Badge>
            </div>
            <h1 className="font-display text-lg font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{group.name}</h1>
          </div>
        </div>
      </header>
      <Tabs value={activeTab} onValueChange={setActiveTab} orientation={mobile ? 'horizontal' : 'vertical'} activationMode="manual" className="grid min-w-0 gap-3 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-5">
        <TabsList aria-label="Community management sections" className="grid h-auto w-full grid-cols-3 items-stretch gap-1 self-start rounded-2xl border border-border/75 bg-card p-1.5 shadow-sm md:grid-cols-1 md:p-2">
          {standardTabs.map(({ value, label, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="min-h-11 min-w-0 gap-1.5 whitespace-normal rounded-xl border border-transparent px-1.5 text-xs leading-tight transition-colors hover:bg-muted/60 hover:text-foreground data-[state=active]:border-primary/20 data-[state=active]:bg-primary/10 data-[state=active]:font-semibold data-[state=active]:text-primary data-[state=active]:shadow-none sm:text-sm md:justify-start md:gap-2.5 md:px-3">
              <Icon className="hidden h-4 w-4 shrink-0 sm:block" aria-hidden />{label}
              {value === 'people' && abilities.approveMembers && pendingMembers.length > 0 && <Badge aria-hidden className="min-w-5 justify-center rounded-full px-1.5 text-[0.6875rem] tabular-nums md:ml-auto">{Math.min(99, pendingMembers.length)}{pendingMembers.length > 99 ? '+' : ''}</Badge>}
            </TabsTrigger>
          ))}
        </TabsList>
        <div className="min-w-0">{panels}</div>
      </Tabs>
    </div>
  );
}

function CommunitySaveBar({ onSave, saving, disabled }: { onSave: () => void; saving: boolean; disabled: boolean }) {
  return <div className="flex justify-end">
    <Button type="button" onClick={onSave} disabled={saving || disabled} className="min-h-11 w-full gap-2 rounded-xl sm:w-auto">
      <Save className="h-4 w-4" aria-hidden />{saving ? 'Saving…' : 'Save changes'}
    </Button>
  </div>;
}

function PanelSaveBar({
  onSave,
  saving,
  disabled,
}: {
  onSave: () => void;
  saving: boolean;
  disabled: boolean;
}) {
  return (
    <VenueAdminPageActions>
      <Button onClick={onSave} disabled={saving || disabled} size="sm" className="rounded-full px-4">
        <Save className="mr-2 h-4 w-4" />{saving ? 'Saving' : 'Save changes'}
      </Button>
    </VenueAdminPageActions>
  );
}
