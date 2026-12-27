import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuthState } from "@/hooks/useAuthState";
import type { Group, GroupMember } from "@/hooks/useGroups";
import { communityJoinMessage, communityJoinSucceeded, invalidateCommunityMembership, joinVisibleCommunity } from "@/lib/community/membership";

/** Public venue pages can offer direct access. Player communities always require a code. */
export function CommunityJoinAction({
  group,
  membership,
}: {
  group: Group;
  membership: GroupMember | null;
}) {
  const { user } = useAuthState();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const joining = useRef(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<{ scope: string; status: string } | null>(null);
  const scope = `${user?.id}:${group.id}`;
  const status =
    membership?.status ?? (confirmed?.scope === scope ? confirmed.status : null);
  if (status === "active") return null;
  if (status === "pending")
    return (
      <p role="status" className="text-sm leading-6 text-muted-foreground">
        Your join request is pending approval.
      </p>
    );
  if (status === "banned")
    return (
      <p className="text-sm leading-6 text-muted-foreground">
        This account cannot join this community. Contact a community admin.
      </p>
    );
  if ((!group.venue_id && group.type !== "venue_official") || group.visibility !== "public" || group.join_method === "invite_only")
    return (
      <p className="text-sm leading-6 text-muted-foreground">
        Ask a member for an invitation link to join this community.
      </p>
    );

  const join = async () => {
    if (!user || joining.current) return;
    joining.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await joinVisibleCommunity(group, user.id);
      if (communityJoinSucceeded(result)) {
        setConfirmed({ scope, status: result.status === "pending" ? "pending" : "active" });
        invalidateCommunityMembership(cache, user.id, group.id);
      } else if (result.status === "banned") {
        setConfirmed({ scope, status: "banned" });
      } else {
        setError(communityJoinMessage(result) || "We couldn’t confirm your membership. Please try again.");
      }
    } catch {
      setError("We couldn’t confirm your membership. Please try again.");
    } finally {
      joining.current = false;
      setBusy(false);
    }
  };
  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="text-sm leading-5 text-destructive">
          {error}
        </p>
      )}
      <Button
        onClick={() => void join()}
        disabled={busy || !user}
        className="min-h-11 w-full gap-2"
      >
        <UserPlus className="h-4 w-4" />
        {busy
          ? "Joining…"
          : group.join_method === "request_to_join"
          ? "Request to join"
          : "Join the community"}
      </Button>
    </div>
  );
}
