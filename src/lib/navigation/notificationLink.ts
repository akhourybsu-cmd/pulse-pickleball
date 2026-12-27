import { matchHistoryPath } from "./matchLink";

const origin = "https://pulsepb.com";

/** Use the same app route for inbox rows, live alerts and saved match links. */
export function notificationPath(link: string | null, metadata?: Record<string, unknown>): string | null {
  if (typeof link !== "string" || (!link.startsWith("/") && !link.startsWith(origin + "/"))) return null;
  if (link.startsWith("//") || link.includes("\\")) return null;
  let url: URL;
  try {
    url = new URL(link, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin || url.pathname.startsWith("//")) return null;

  // Earlier match_recorded notifications used /matches/:id. Verification
  // requests point to the pending list and carry the match id separately.
  const legacy = /^\/matches\/([^/]+)\/?$/i.exec(url.pathname);
  if (legacy) {
    let path: string;
    try {
      path = matchHistoryPath(decodeURIComponent(legacy[1]));
    } catch {
      return null;
    }
    url.searchParams.delete("match");
    return path + (url.search ? "&" + url.searchParams : "") + url.hash;
  }
  const id = metadata?.match_id;
  if (url.pathname === "/player/matches" && typeof id === "string" && id.trim() && !url.searchParams.has("match")) {
    url.searchParams.set("match", id);
  }
  return url.pathname + url.search + url.hash;
}
