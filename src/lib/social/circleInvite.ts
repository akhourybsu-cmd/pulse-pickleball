import { publicAppUrl } from "@/lib/share";

export const circleTokenPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const circleInvitePath = (token: string) => "/player/circles/join/" + encodeURIComponent(token);
export const circleInviteUrl = (token: string) => publicAppUrl(circleInvitePath(token));

// Treat only an exact, first-party invitation as in-app navigation.
// The share sheet can put an introductory sentence before the URL.
export function circleTokenFromUrl(link: string) {
  const token = /^https:\/\/(?:www\.)?pulsepb\.com\/player\/circles\/join\/([a-f0-9-]+)\/?(?:[?#]\S*)?$/i.exec(link)?.[1];
  return token && circleTokenPattern.test(token) ? token.toLowerCase() : null;
}

export function circleTokenFromText(value: string) {
  const url = value.match(/https?:\/\/[^\s<>"']+/i)?.[0];
  return url ? circleTokenFromUrl(url.replace(/[.,!;)]+$/, "")) : null;
}

export type InviteState =
  | { status: "preview"; name: string; players: number }
  | { status: "member"; name: string; group_id: string }
  | { status: "joined"; group_id: string }
  | { status: "full" | "unavailable" };

export function readInviteState(value: unknown): InviteState {
  if (!value || typeof value !== "object" || !("status" in value)) throw new Error("Invalid invitation response");
  if (value.status === "full" || value.status === "unavailable") return { status: value.status };
  if (value.status === "preview" && "name" in value && typeof value.name === "string" &&
    "players" in value && typeof value.players === "number") {
    return { status: "preview", name: value.name, players: value.players };
  }
  if ("group_id" in value && typeof value.group_id === "string" && value.group_id) {
    if (value.status === "joined") return { status: "joined", group_id: value.group_id };
    if (value.status === "member" && "name" in value && typeof value.name === "string") {
      return { status: "member", group_id: value.group_id, name: value.name };
    }
  }
  throw new Error("Invalid invitation response");
}
