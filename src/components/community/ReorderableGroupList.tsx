import type { GroupWithMembership } from "@/hooks/useGroups";
import type { ReturnContext } from "@/lib/navigation/returnContext";
import { GroupCard } from "./GroupCard";
/** Shared cards keep discovery and joined communities visually consistent. */
export function ReorderableGroupList({
  groups,
  returnState,
}: {
  groups: GroupWithMembership[];
  returnState?: { returnContext: ReturnContext };
  onReorder?: (groups: GroupWithMembership[]) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {groups.map((group) => (
        <GroupCard key={group.id} group={group} returnState={returnState} />
      ))}
    </div>
  );
}
