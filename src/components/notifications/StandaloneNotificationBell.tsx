import { usePlayerNotificationPanel } from "./usePlayerNotificationPanel";

/** Standalone event routes have no persistent PlayerShell. */
export function StandaloneNotificationBell({ userId }: { userId: string }) {
  const { bell, panel } = usePlayerNotificationPanel(userId);
  return <>{bell}{panel}</>;
}
