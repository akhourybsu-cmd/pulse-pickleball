export const featureNames = {
  matches: 'Matches recorded',
  roundRobinScores: 'Round robin scores',
  leagueScores: 'League scores',
  roundRobins: 'Round robins created',
  leagues: 'Leagues created',
  circles: 'Circles created',
  communities: 'Communities created',
  assessments: 'Assessments finished',
  directMessages: 'Direct messages',
  groupMessages: 'Group & channel messages',
};

export type UsageWindow = 7 | 30 | 90;
export type UsageMetric = 'engaged' | 'signups' | 'actions';
export type ActivityDay = Record<UsageMetric, number> & { day: string };
export interface UsageReport {
  asOf: string;
  days: UsageWindow;
  daily: ActivityDay[];
  features: { feature: keyof typeof featureNames; players: number; actions: number; previous: number }[];
  access: { days: 1 | 7 | 30; signedIn: number; engaged: number }[];
  play: { matches: number; players: number; multiple: number };
  accounts: number;
  verified: number;
  confirmedNew: number;
  activated: number;
  engaged: number;
  previousEngaged: number;
  repeat: number;
  retained: number;
}

export const metrics = {
  engaged: 'Engaged',
  signups: 'Sign-ups',
  actions: 'Actions',
} as const;

export function periods(report: UsageReport) {
  const previous = report.daily.slice(0, report.days);
  const current = report.daily.slice(report.days);
  // Engaged accounts are distinct over the whole period. Daily counts overlap.
  const totals = (days: ActivityDay[], engaged: number) => ({
    engaged,
    signups: days.reduce((sum, d) => sum + d.signups, 0),
    actions: days.reduce((sum, d) => sum + d.actions, 0),
  });
  return {
    current, previous,
    total: totals(current, report.engaged),
    prior: totals(previous, report.previousEngaged),
  };
}

export function percentage(value: number, base: number) {
  return base ? new Intl.NumberFormat('en', { style: 'percent', maximumFractionDigits: 1 }).format(value / base) : '—';
}

export function change(value: number, previous: number) {
  if (value === previous) return 'No change';
  if (!previous) return 'New';
  return (value > previous ? '+' : '−') + percentage(Math.abs(value - previous), previous);
}

export function usageCsv(report: UsageReport) {
  const { current, previous, total, prior } = periods(report);
  const lines = ['Scope,From (UTC),Through (UTC),Measure,Count'];
  function row(scope: string, dates: ActivityDay[], label: string, count: number) {
    const start = dates[0].day;
    const end = dates[dates.length - 1].day;
    if (![start, end].every(day => /^\d{4}-\d\d-\d\d$/.test(day)) || !Number.isSafeInteger(count) || count < 0) {
      throw new Error('Cannot export an invalid usage count');
    }
    lines.push([scope, start, end, label, count].join(','));
  }
  for (const key of Object.keys(metrics) as UsageMetric[]) {
    row('Current', current, metrics[key], total[key]);
    row('Previous', previous, metrics[key], prior[key]);
    for (const day of report.daily) row('Daily', [day], metrics[key], day[key]);
  }
  row('Current', current, 'Approved matches with registered players', report.play.matches);
  row('Current', current, 'Registered players in approved matches', report.play.players);
  row('Current', current, 'Players in multiple approved matches', report.play.multiple);
  row('Current', current, 'New accounts confirmed', report.confirmedNew);
  row('Current', current, 'New accounts engaged', report.activated);
  row('Current', current, 'Engaged in both periods', report.retained);
  row('Current', current, 'Engaged on multiple days', report.repeat);
  row('Snapshot', current.slice(-1), 'Accounts', report.accounts);
  row('Snapshot', current.slice(-1), 'Confirmed accounts', report.verified);
  for (const entry of report.access) {
    for (const [key, label] of [['signedIn', 'Signed in'], ['engaged', 'Engaged']] as const) {
      row('Snapshot', current.slice(-1), label + ' in last ' + entry.days + 'd', entry[key]);
    }
  }
  for (const item of report.features) {
    const name = featureNames[item.feature] ?? 'Other';
    row('Feature actions', current, name, item.actions);
    row('Feature actions', previous, name, item.previous);
    row('Feature players', current, name, item.players);
  }
  return lines.join('\r\n') + '\r\n';
}
