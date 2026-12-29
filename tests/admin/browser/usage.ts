import { type UsageReport, type UsageWindow } from '@/lib/admin/usage';

export function sampleUsage(days: UsageWindow, empty: boolean): UsageReport {
  const daily = Array.from({ length: days * 2 }, (_, i) => {
    const age = 2 * days - i - 1;
    const engaged = empty ? 0 : Math.round((i < days ? 29 : 41) + 14 * Math.sin(i * 2.3) + 10 * Math.cos(i * 0.8));
    return {
      day: new Date(Date.UTC(2026, 11, 29 - age)).toISOString().slice(0, 10),
      engaged, actions: engaged * (i % 5 + 2), signups: Math.floor(engaged / 12),
    };
  });
  const total = daily.slice(days).reduce((sum, d) => sum + d.actions, 0);
  const prior = daily.slice(0, days).reduce((sum, d) => sum + d.actions, 0);
  return {
    play: { matches: empty ? 0 : 295, players: empty ? 0 : 379, multiple: empty ? 0 : 186 },
    days, daily, asOf: '2026-12-29T12:13:00Z', accounts: empty ? 0 : 1447, verified: empty ? 0 : 1308,
    engaged: empty ? 0 : 248, previousEngaged: empty ? 0 : 186, confirmedNew: empty ? 0 : 17, activated: empty ? 0 : 12,
    repeat: empty ? 0 : 146, retained: empty ? 0 : 103,
    access: [{ days: 1, signedIn: empty ? 0 : 23, engaged: daily[daily.length - 1].engaged },
      { days: 7, signedIn: empty ? 0 : 178, engaged: empty ? 0 : 122 }, { days: 30, signedIn: empty ? 0 : 410, engaged: empty ? 0 : 248 }],
    features: empty ? [] : [
      { feature: 'matches', players: 210, actions: total - 505, previous: prior - 315 },
      { feature: 'groupMessages', players: 133, actions: 238, previous: 155 },
      { feature: 'directMessages', players: 110, actions: 123, previous: 89 },
      { feature: 'leagueScores', players: 65, actions: 67, previous: 44 },
      { feature: 'assessments', players: 52, actions: 52, previous: 16 },
      { feature: 'roundRobins', players: 17, actions: 25, previous: 11 },
    ],
  };
}
