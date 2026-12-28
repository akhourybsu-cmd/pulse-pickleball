import { createContext, useContext } from "react";

/**
 * App-wide friends presence.
 *
 * A single subscription to the global `friends-presence` channel, mounted once
 * in PlayerShell. It does two things for as long as the player is in the app:
 *   1. tracks the current user's presence, so they show as "online" to their
 *      friends anywhere in the app (not only while on the Friends tab), and
 *   2. exposes the set of all currently-online user ids via context.
 *
 * `useFriendsPresence` reads this context and intersects it with a given
 * friend-id list. Keeping ONE channel avoids duplicate-subscription conflicts
 * and makes the green presence dots actually meaningful.
 */

interface FriendsPresenceValue {
  onlineUserIds: Set<string>;
  isConnected: boolean;
}

export const FriendsPresenceContext = createContext<FriendsPresenceValue>({
  onlineUserIds: new Set(),
  isConnected: false,
});

export function useFriendsPresenceContext(): FriendsPresenceValue {
  return useContext(FriendsPresenceContext);
}
