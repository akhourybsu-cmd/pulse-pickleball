import { communityCodeFromInput, communityInvitePath } from './communityShare';
import { leagueInvitePath } from './leagues/playerNavigation';
import { parseRoundRobinInvite } from './roundRobin/sharing';
import { circleInvitePath, circleTokenFromUrl } from './social/circleInvite';

export type CodeType = 'round-robin' | 'league' | 'community';
type PlayerInvite = { path: string } | { code: string } | { needsType: true };

function parseCode(value: string, type?: CodeType): PlayerInvite | null {
  const code = value.trim();
  if (!/^[a-z0-9 _-]{1,64}$/i.test(code)) return null;
  if (type === 'round-robin') return parseRoundRobinInvite(code);
  const league = /^[a-z0-9_-]{4,32}$/i.test(code);
  if (type === 'league') return league ? { path: leagueInvitePath(code) } : null;
  const community = communityCodeFromInput(code);
  if (type === 'community') return community ? { path: communityInvitePath(community) } : null;
  // Codes can overlap across products. Never probe multiple groups to guess.
  return league || community ? { needsType: true } : null;
}

/** Extract one public invitation from a share message. Only return routes
 * reconstructed from the invite itself, never its origin, tracking or hash. */
export function parsePlayerInvite(input: string, type?: CodeType): PlayerInvite | null {
  const text = input.trim();
  const links = text.match(/https?:\/\/[^\s<>"']+/gi);
  if (!links) return parseCode(text, type);
  if (links.length !== 1) return null;
  const source = links[0].replace(/[).,;!]+$/, '');
  if (!/^https:\/\/(?:www\.)?pulsepb\.com\//i.test(source) || source.includes('\\')) return null;
  try {
    const url = new URL(source);
    if (source.slice(url.origin.length).split(/[?#]/, 1)[0] !== url.pathname) return null;
    const joins = url.searchParams.getAll('join');
    if (url.pathname.startsWith('/round-robin/') || url.pathname === '/player/play') {
      return joins.length ? null : parseRoundRobinInvite(source);
    }
    if (url.searchParams.has('invite')) return null;
    const circle = circleTokenFromUrl(source);
    if (circle) return joins.length ? null : { path: circleInvitePath(circle) };
    const group = url.pathname.match(/^\/player\/(leagues|community)(?:\/join\/([^/]+))?\/?$/i);
    if (!group || joins.length !== (group[2] ? 0 : 1)) return null;
    const code = group[2] ? decodeURIComponent(group[2]) : joins[0];
    return parseCode(code, group[1].toLowerCase() === 'leagues' ? 'league' : 'community');
  } catch {
    return null;
  }
}
