import { withAuthDeadline } from "@/lib/authDeadline";
import { useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Json } from "@/integrations/supabase/types";
import { useAuthState } from "@/hooks/useAuthState";
import { getErrorMessage } from "@/lib/getErrorMessage";
import {
  communityJoinMessage, communityJoinSucceeded, invalidateCommunityMembership,
  joinCommunityByCode, joinVisibleCommunity, playerCommunityRequestsKey,
  type CommunityJoinRequest, type CommunityJoinResult,
} from "@/lib/community/membership";

export interface Group {
  id: string;
  name: string;
  description: string | null;
  type:
    | "crew"
    | "league"
    | "open_play"
    | "venue_official"
    | "tournament"
    | "club";
  visibility: "public" | "unlisted" | "private";
  join_method: "open" | "request_to_join" | "invite_only";
  invite_code: string | null;
  /** When set, the invite_code is rejected after this timestamp. NULL = never expires. */
  invite_code_expires_at: string | null;
  cover_url: string | null;
  icon_url: string | null;
  city?: string | null;
  state?: string | null;
  venue_id: string | null;
  court_id: string | null;
  created_by: string;
  settings: Json;
  member_count: number;
  created_at: string;
  updated_at: string;
  is_venue_verified?: boolean;
  venue?: {
    owner_id?: string | null;
    id: string;
    name: string;
    slug: string | null;
    logo_crop?: unknown;
    cover_crop?: unknown;
    logo_url: string | null;
    cover_image_url: string | null;
    logo_image_fit: "cover" | "contain" | null;
    cover_image_fit: "cover" | "contain" | null;
    logo_shape: "circle" | "square" | null;
    cover_focal_point: "top" | "center" | null;
    primary_color: string | null;
    secondary_color: string | null;
    accent_color?: string | null;
    background_color?: string | null;
    surface_color?: string | null;
    text_color?: string | null;
    logo_background_color?: string | null;
    chat_background_color?: string | null;
    chat_incoming_color?: string | null;
    chat_outgoing_color?: string | null;
    tagline: string | null;
    welcome_headline: string | null;
    welcome_message: string | null;
    city?: string | null;
    state?: string | null;
    phone?: string | null;
    email?: string | null;
    website_url?: string | null;
    hours_of_operation?: unknown;
    amenities?: string[] | null;
    timezone?: string | null;
  } | null;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: "owner" | "moderator" | "member";
  status: string;
  last_read_at: string | null;
  last_chat_read_at?: string | null;
  joined_at: string;
  display_order?: number;
  profile?: {
    display_name: string | null;
    full_name: string;
    avatar_url: string | null;
  };
}

export interface GroupWithMembership extends Group {
  membership?: GroupMember;
  unread_count?: number;
}

interface UseGroupsOptions {
  includePublic?: boolean;
  includeUnreadCounts?: boolean;
  includeRequests?: boolean;
}

export function useGroups(options: UseGroupsOptions = {}) {
  const { includePublic = false, includeUnreadCounts = true, includeRequests = false } = options;
  const { user } = useAuthState();
  const [publicGroups, setPublicGroups] = useState<Group[]>([]);
  const currentUserId = user?.id ?? null;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const groupsKey = [
    "groups",
    "joined",
    currentUserId,
    includeUnreadCounts,
  ] as const;
  const joined = useQuery({
    queryKey: groupsKey,
    enabled: !!currentUserId,
    staleTime: 0,
    queryFn: loadMyGroups,
  });
  const requests = useQuery({
    queryKey: playerCommunityRequestsKey(currentUserId),
    enabled: !!currentUserId && includeRequests,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc("list_my_player_community_join_requests" as never).abortSignal(signal);
      if (error) throw error;
      return (data ?? []) as unknown as CommunityJoinRequest[];
    },
  });
  const myGroups = joined.data ?? [];
  const loading = !!currentUserId && joined.isPending;
  const setMyGroups = (
    value:
      | GroupWithMembership[]
      | ((groups: GroupWithMembership[]) => GroupWithMembership[]),
  ) =>
    queryClient.setQueryData<GroupWithMembership[]>(groupsKey, (old) =>
      typeof value === "function" ? value(old ?? []) : value,
    );
  const fetchMyGroups = () =>
    queryClient.invalidateQueries({
      queryKey: ["groups", "joined", currentUserId],
    });
  useEffect(() => {
    if (currentUserId && includePublic) void fetchPublicGroups();
    else setPublicGroups([]);
  }, [currentUserId, includePublic]);

  async function loadMyGroups() {
    if (!currentUserId) return [];
    // Get groups where user is a member (with venue data for venue_official groups)
    const { data: memberships, error: memberError } = await supabase
      .from("group_members")
      .select(
        `
          *,
          groups (
            *,
            venues:venue_id (id, name, slug, logo_url, cover_image_url, logo_crop, cover_crop, logo_image_fit, cover_image_fit, logo_shape, cover_focal_point, primary_color, secondary_color, accent_color, background_color, surface_color, text_color, logo_background_color, tagline, welcome_headline, welcome_message, city, state)
          )
        `,
      )
      .eq("user_id", currentUserId)
      .eq("status", "active");

    if (memberError) throw memberError;

    const groups: GroupWithMembership[] = (memberships || [])
      .filter((m: any) => m.groups)
      .map((m: any) => ({
        ...m.groups,
        venue: m.groups.venues || null,
        membership: {
          id: m.id,
          group_id: m.group_id,
          user_id: m.user_id,
          role: m.role,
          status: m.status,
          last_read_at: m.last_read_at,
          last_chat_read_at: m.last_chat_read_at ?? m.last_read_at,
          joined_at: m.joined_at,
          display_order: m.display_order ?? 0,
        },
      }));

    // Calculate unread counts in parallel — the sequential loop was an
    // N+1 that added one round-trip of latency per joined group.
    if (includeUnreadCounts) {
      await Promise.all(
        groups.map(async (group) => {
          if (!group.membership) return;
          const { count, error } = await supabase
            .from("group_posts")
            .select("*", { count: "exact", head: true })
            .eq("group_id", group.id)
            .eq("approval_status", "published")
            .neq("user_id", currentUserId)
            .gt(
              "created_at",
              group.membership.last_read_at ?? group.membership.joined_at,
            );
          if (error) throw error;

          group.unread_count = count || 0;
        }),
      );
    }

    // Any group with unread activity floats to the very top — a group
    // "with a notification" should always be the first thing you see.
    // Below that, honor any custom display_order, then most-recent
    // activity as the final tiebreaker.
    groups.sort((a, b) => {
      const aUnread = (a.unread_count || 0) > 0;
      const bUnread = (b.unread_count || 0) > 0;
      if (aUnread !== bUnread) return aUnread ? -1 : 1;
      const orderA = a.membership?.display_order ?? 999;
      const orderB = b.membership?.display_order ?? 999;
      if (orderA !== orderB) return orderA - orderB;
      return (
        new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime()
      );
    });

    return groups;
  }

  const fetchPublicGroups = async () => {
    if (!includePublic) return;
    const { data, error } = await supabase.rpc("discover_communities", {});
    if (error) {
      console.error("Error fetching public groups", error);
      return;
    }
    setPublicGroups((data as unknown as { items: Group[] })?.items ?? []);
  };

  const createGroup = async (groupData: {
    name: string;
    description?: string;
    type: Group["type"];
    visibility: Group["visibility"];
    join_method: Group["join_method"];
    city?: string;
    state?: string;
  }): Promise<Group | null> => {
    if (!currentUserId) return null;
    try {
      const { data, error } = await supabase.rpc("create_player_community" as never, {
        p_name: groupData.name,
        p_type: groupData.type,
        p_visibility: groupData.visibility,
        p_join_method: groupData.join_method,
        p_description: groupData.description || null,
        p_city: groupData.city || null,
        p_state: groupData.state || null,
      } as never);
      if (error) throw error;
      const group = data as unknown as Group | null;
      if (!group?.id) throw new Error("The community could not be confirmed.");
      void fetchMyGroups();
      void queryClient.invalidateQueries({ queryKey: ["community-discovery"] });
      toast({ title: "Community created", description: group.name });
      return group;
    } catch (error) {
      toast({ title: "Couldn’t create community", description: getErrorMessage(error), variant: "destructive" });
      return null;
    }
  };

  const joinedCommunity = (result: CommunityJoinResult) => {
    if (!currentUserId || !communityJoinSucceeded(result)) return;
    invalidateCommunityMembership(queryClient, currentUserId, result.group_id);
    if (result.status === "pending") {
      toast({ title: "Request sent", description: "You can track it under Join requests." });
    }
  };

  const joinGroupByCode = async (code: string): Promise<CommunityJoinResult> => {
    const result = await joinCommunityByCode(code);
    joinedCommunity(result);
    return result;
  };

  const leaveGroup = async (groupId: string) => {
    if (!currentUserId) return false;
    try {
      const { data, error } = await supabase
        .from("group_members")
        .delete()
        .eq("group_id", groupId)
        .eq("user_id", currentUserId)
        .eq("status", "active")
        .select("id")
        .maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your membership could not be changed. Check your access and try again.");

      setMyGroups((groups) => groups.filter((group) => group.id !== groupId));
      invalidateCommunityMembership(queryClient, currentUserId, groupId);
      for (const key of ["group-posts", "group-events", "group-chat", "group-files"]) {
        queryClient.removeQueries({ queryKey: [key, groupId] });
      }
      toast({ title: "You left the community" });
      return true;
    } catch (error) {
      toast({ title: "Couldn’t leave community", description: getErrorMessage(error), variant: "destructive" });
      return false;
    }
  };

  const withdrawJoinRequest = async (request: CommunityJoinRequest) => {
    if (!currentUserId) return false;
    try {
      const { data, error } = await supabase.from("group_members").delete()
        .eq("id", request.id).eq("user_id", currentUserId).eq("status", "pending").select("id").maybeSingle();
      if (error) throw error;
      if (!data) throw new Error("Your request has already changed.");
      toast({ title: "Request withdrawn" });
      return true;
    } catch (error) {
      toast({ title: "Couldn’t withdraw request", description: getErrorMessage(error), variant: "destructive" });
      return false;
    } finally {
      invalidateCommunityMembership(queryClient, currentUserId, request.group_id);
    }
  };

  const joinPublicGroup = async (groupId: string) => {
    if (!currentUserId) return null;
    try {
      const { data: group, error } = await withAuthDeadline((signal) =>
        supabase.from("groups").select("id,name,type,venue_id,visibility,join_method").eq("id", groupId).abortSignal(signal).single()
      );
      if (error) throw error;
      const result = await joinVisibleCommunity(group, currentUserId);
      if (!communityJoinSucceeded(result)) throw new Error(communityJoinMessage(result) || "Your membership could not be confirmed.");
      joinedCommunity(result);
      void fetchPublicGroups();
      return result;
    } catch (error) {
      toast({ title: "Couldn’t join community", description: getErrorMessage(error), variant: "destructive" });
      return null;
    }
  };

  const updateGroupOrder = async (orderedGroups: GroupWithMembership[]) => {
    if (!currentUserId) return;

    // Optimistic update
    setMyGroups(orderedGroups);

    try {
      // Batch update display_order for all groups
      const updates = orderedGroups.map((group, index) => ({
        id: group.membership!.id,
        display_order: index,
      }));

      // Each row targets a distinct membership id, so the updates are
      // independent — run them in parallel instead of serially.
      const results = await Promise.all(
        updates.map((update) =>
          supabase
            .from("group_members")
            .update({ display_order: update.display_order })
            .eq("id", update.id),
        ),
      );
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
    } catch (error) {
      console.error("Error updating group order:", error);
      // Revert on error
      await fetchMyGroups();
    }
  };

  return {
    myGroups,
    publicGroups,
    loading,
    currentUserId,
    error: joined.error,
    createGroup,
    joinGroupByCode,
    joinPublicGroup,
    joinRequests: requests.data ?? [],
    joinRequestsLoading: includeRequests && requests.isLoading,
    joinRequestsError: requests.error,
    refetchJoinRequests: requests.refetch,
    withdrawJoinRequest,
    leaveGroup,
    updateGroupOrder,
    refetch: fetchMyGroups,
  };
}
