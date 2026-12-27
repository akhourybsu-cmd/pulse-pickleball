// Shared links must work outside the installed app, whose origin can be localhost.
export const communityPath = (id: string) =>
  `/player/community/group/${encodeURIComponent(id)}`;
export const communityInvitePath = (code: string) =>
  `/player/community/join/${encodeURIComponent(code.trim())}`;
export const communityUrl = (id: string) =>
  `https://pulsepb.com${communityPath(id)}`;
export const communityInviteUrl = (code: string) =>
  `https://pulsepb.com${communityInvitePath(code)}`;

/** Accept a bare code or a PULSE invitation copied from a message. */
export function communityCodeFromInput(value: string): string | null {
  const text = value.trim();
  const link = text.match(/https?:\/\/[^\s]+/i)?.[0];
  let code = text;
  if (link) {
    try {
      const url = new URL(link);
      if (!["pulsepb.com", "www.pulsepb.com"].includes(url.hostname)) return null;
      const path = url.pathname.match(/^\/player\/community\/join\/([^/]+)\/?$/i);
      code = path ? decodeURIComponent(path[1]) :
        /^\/player\/community\/?$/i.test(url.pathname) ? (url.searchParams.get("join") ?? "") : "";
    } catch {
      return null;
    }
  }
  return /^[a-z0-9][a-z0-9\s_-]{0,63}$/i.test(code.trim()) ? code.trim().toUpperCase() : null;
}

export const communityShareTarget = (shareUrl?: string, inviteCode?: string | null) =>
  shareUrl || (inviteCode ? communityInviteUrl(inviteCode) : undefined);

export function communityShareData(name: string, url: string): ShareData {
  return {
    title: `Join ${name}`,
    text: `Join ${name} on PULSE. Find your people and your next game.`,
    url,
  };
}

export { copyText as copyCommunityText, shareLink as shareCommunity } from './share';
