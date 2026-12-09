import type { QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { withAuthDeadline } from "@/lib/authDeadline";
import type { Group } from "@/hooks/useGroups";

export type CommunityJoinStatus = "joined" | "already_member" | "pending" | "banned" | "expired" | "invite_required" | "not_found" | "error";
export interface CommunityJoinResult {
  status: CommunityJoinStatus;
  group_id?: string;
  group_name?: string;
  message?: string;
}

export interface CommunityJoinRequest {
  id: string;
  group_id: string;
  name: string;
}

const joinMessages: Partial<Record<CommunityJoinStatus, string>> = {
  banned: "This account cannot join this community. Contact a community admin.",
  expired: "This invite code has expired. Ask a member for a new invitation.",
  invite_required: "You need an invitation to join this community.",
  not_found: "The community or invitation could not be found.",
};
const joinStatuses = new Set<string>(["joined", "already_member", "pending", "banned", "expired", "invite_required", "not_found", "error"]);

function readJoinResult(value: unknown): CommunityJoinResult {
  if (!value || typeof value !== "object") return { status: "error" };
  const { status, group_id, group_name, message } = value as Record<string, unknown>;
  if (typeof status !== "string" || !joinStatuses.has(status)) return { status: "error" };
  return {
    status: status as CommunityJoinStatus,
    group_id: typeof group_id === "string" ? group_id : undefined,
    group_name: typeof group_name === "string" ? group_name : undefined,
    message: typeof message === "string" ? message : undefined,
  };
}

export const playerCommunityRequestsKey = (userId: string | null) =>
  ["player-community-join-requests", userId] as const;

export function invalidateCommunityMembership(cache: QueryClient, userId: string, groupId: string) {
  void cache.invalidateQueries({ queryKey: ["groups", "joined", userId] });
  void cache.invalidateQueries({ queryKey: playerCommunityRequestsKey(userId) });
  void cache.invalidateQueries({ queryKey: ["group-detail", groupId] });
  void cache.invalidateQueries({ queryKey: ["group-members", groupId] });
}

export function communityJoinSucceeded(result: CommunityJoinResult | undefined): result is CommunityJoinResult & { group_id: string } {
  return !!result?.group_id && ["joined", "already_member", "pending"].includes(result.status);
}

export function communityJoinMessage(result: CommunityJoinResult | undefined) {
  return result ? joinMessages[result.status] || result.message : undefined;
}

export async function joinCommunityByCode(code: string): Promise<CommunityJoinResult> {
  const { data, error } = await withAuthDeadline((signal) =>
    supabase.rpc("join_group_by_code", { p_code: code.trim() }).abortSignal(signal)
  );
  if (error) throw error;
  return readJoinResult(data);
}

type JoinableCommunity = Pick<Group, "id" | "name" | "type" | "venue_id" | "visibility" | "join_method">;

export async function joinVisibleCommunity(group: JoinableCommunity, userId: string): Promise<CommunityJoinResult> {
  if (group.visibility !== "public" || group.join_method === "invite_only") return { status: "invite_required" };
  if (group.type !== "venue_official" && !group.venue_id) {
    const { data, error } = await withAuthDeadline((signal) =>
      supabase.rpc("join_player_community" as never, { p_group_id: group.id } as never).abortSignal(signal)
    );
    if (error) throw error;
    const result = readJoinResult(data);
    if (communityJoinSucceeded(result) && result.group_id !== group.id) return { status: "error" };
    return result;
  }

  const status = group.join_method === "request_to_join" ? "pending" : "active";
  const insert = await withAuthDeadline((signal) =>
    supabase.from("group_members").insert({ group_id: group.id, user_id: userId, role: "member", status }).abortSignal(signal)
  );
  if (insert.error && insert.error.code !== "23505") throw insert.error;
  if (!insert.error) {
    return { status: status === "pending" ? "pending" : "joined", group_id: group.id, group_name: group.name };
  }
  const existing = await withAuthDeadline((signal) =>
    supabase.from("group_members").select("status").eq("group_id", group.id).eq("user_id", userId).abortSignal(signal).maybeSingle()
  );
  if (existing.error) throw existing.error;
  if (existing.data?.status === "banned") return { status: "banned" };
  if (existing.data?.status === "active" || existing.data?.status === "pending") {
    return { status: existing.data.status === "active" ? "already_member" : "pending", group_id: group.id, group_name: group.name };
  }
  return { status: "error" };
}
