import { describe, expect, it } from 'vitest';
import { parsePlayerInvite } from '@/lib/playerInvite';
import { isAuthCallbackReturnPath, sanitizeRedirectPath } from '@/lib/authRedirect';
import { leagueInviteUrl } from '@/lib/leagues/playerNavigation';
import { communityInviteUrl } from '@/lib/communityShare';
import { circleInviteUrl } from '@/lib/social/circleInvite';
import { roundRobinUrl } from '@/lib/roundRobin/sharing';

const id = '095edaae-a147-4fe0-8a39-2affbfb72b85';
const host = 'https://pulsepb.com';

describe('player invitations', () => {
  it.each([
    [leagueInviteUrl('Cup_1-A'), '/player/leagues/join/Cup_1-A'],
    [communityInviteUrl('Club Night'), '/player/community/join/CLUB%20NIGHT'],
    [circleInviteUrl(id), '/player/circles/join/' + id],
    [roundRobinUrl(id, 'abc-123'), '/round-robin/' + id + '?invite=ABC-123'],
    [roundRobinUrl(id), '/round-robin/' + id],
    [host + '/player/leagues?join=aBcD', '/player/leagues/join/aBcD'],
    [host + '/player/community?join=Club+Night', '/player/community/join/CLUB%20NIGHT'],
  ])('preserves only the invitation across signup from %s', (url, path) => {
    const share =
      'Join our game! ' +
      url.replace('https://', 'https://www.') +
      (url.includes('?') ? '&' : '?') +
      'utm_source=qr#ignored';
    expect(parsePlayerInvite(share, 'round-robin')).toEqual({ path });
    expect(sanitizeRedirectPath(path)).toEqual(path);
    expect(isAuthCallbackReturnPath(path)).toBe(true);
  });

  it('asks which product issued a bare code and honors its own format', () => {
    expect(parsePlayerInvite(' aBcD ')).toEqual({ needsType: true });
    expect(parsePlayerInvite(' aBcD ', 'league')).toEqual({ path: '/player/leagues/join/aBcD' });
    expect(parsePlayerInvite(' aBcD ', 'community')).toEqual({ path: '/player/community/join/ABCD' });
    expect(parsePlayerInvite(' aBcD ', 'round-robin')).toEqual({ code: 'ABCD' });
    expect(parsePlayerInvite(host + '/player/play?invite=abc-123')).toEqual({ code: 'ABC-123' });
    expect(parsePlayerInvite('abc', 'league')).toBeNull();
    expect(parsePlayerInvite('my group', 'round-robin')).toBeNull();
  });

  it.each([
    '',
    '//pulsepb.com/player/leagues/join/LEAG',
    'http://pulsepb.com/player/community/join/HOME',
    'https://user@pulsepb.com/player/leagues/join/LEAG',
    'https://pulsepb.com.evil.test/player/community/join/HOME',
    'https://pulsepb.com:444/player/leagues/join/LEAG',
    host + '/auth?redirect=/player/leagues/join/TEST',
    host + '/player/leagues?join=Test&join=More',
    host + '/player/community/join/CLUB?join=next',
    host + '/player/leagues/join/%2Fother',
    host + '/player/community/join/%zz',
    host + '/player/community/join/https%3A%2F%2Fpulsepb.com%2Fplayer%2Fcommunity%2Fjoin%2FClub',
    host + '/player/circles/join/bad',
    host + '/admin/../player/community/join/TEST',
    host + '/player/community/join/TEST/../TEST',
    host + '/player/leagues/join/LEAG/extra',
    host + '/round-robin/' + id + '?invite=GOOD&invite=BAD',
    circleInviteUrl(id) + ' ' + leagueInviteUrl('TEST'),
  ])('rejects ambiguous, malformed and unrelated destinations %s', (input) => {
    expect(parsePlayerInvite(input)).toBeNull();
  });
});
