import { useLaunchHealth } from '@/hooks/useLaunchHealth';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { campaigns, sources, type FailureKind } from '@/lib/launchHealth';

const counters: Record<FailureKind, string> = {
  render: 'App display', signup: 'Sign-up', reset: 'Password reset', resend: 'Resend email', save: 'Report save',
};
const emailLabels: Record<string, string> = {
  signup: 'Account confirmation', recovery: 'Password reset', mfa: 'Verification code',
  sent: 'Accepted', delivered: 'Delivered', rate_limited: 'Rate limited', dlq: 'Retries exhausted',
};
const columns = [
  ['landed', 'Visits'], ['started', 'Starts'], ['completed', 'Finishes'], ['verified', 'New users'], ['saved', 'Saves'],
] as const;

export function LaunchHealth() {
  const results = useLaunchHealth();
  const data = results.data;
  return <Card>
    <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
      <CardTitle>Launch health</CardTitle>
      <Button variant="outline" size="sm" disabled={results.isFetching} onClick={() => void results.refetch()}>
        <RefreshCw className="mr-2 size-4" />Refresh
      </Button>
    </CardHeader>
    <CardContent className="space-y-4">
      {results.isError ? <p role="alert">Couldn’t load the latest counts. Refresh to retry.</p>
        : !data ? <p role="status">Checking launch health…</p> : <>
          <h3 className="font-semibold">Client errors today · UTC</h3>
          <p className="text-sm text-muted-foreground">One signal per type per page load. Email requests reflect app errors only.</p>
          <dl className="flex flex-wrap gap-5">
            {Object.entries(counters).map(([kind, label]) => {
              const total = data.failures[kind as FailureKind] ?? 0;
              return <div key={kind}><dt className="text-sm">{label}</dt>
                <dd className="flex items-center gap-2 text-xl font-semibold">{total}
                  {total > 0 && <AlertTriangle className="size-4 text-amber-700 dark:text-amber-300" aria-label="Check this error" />}
                </dd></div>;
            })}
          </dl>
          {data.latest && <p className="text-sm">Most recent signal · {counters[data.latest.kind]} · {data.latest.area} · PULSE {data.latest.version}</p>}
          <h3 className="font-semibold">Email log today · UTC</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">Accepted means Resend took the request. Delivered means the receiving mail server accepted it. Inbox placement can still vary. Delivery counts depend on provider updates.</p>
          {data.authEmail && Object.keys(data.authEmail).length > 0 && <ul className="divide-y">
            {Object.entries(data.authEmail).map(([kind, counts]) => <li key={kind} className="space-y-2 py-3">
              <h4 className="text-sm font-semibold">{emailLabels[kind] ?? kind}</h4>
              <dl className="grid grid-cols-3 gap-1 text-sm">
                {(['accepted', 'delivered', 'failed'] as const).map(key => <div key={key}>
                  <dt className="capitalize">{key}</dt><dd className="text-xl font-semibold tabular-nums">{counts[key]}</dd>
                </div>)}
              </dl>
            </li>)}
          </ul>}
          <h4 className="text-sm font-medium">All logged email events</h4>
          {!Object.keys(data.email).length ? <p>No mail events logged today.</p> :
            <dl className="flex flex-wrap gap-5">
              {Object.entries(data.email).map(([kind, total]) => <div key={kind}>
                <dt className="text-sm capitalize">{emailLabels[kind] ?? kind}</dt>
                <dd className="flex items-center gap-2 text-xl font-semibold">{total}
                  {kind !== 'sent' && kind !== 'delivered' && <AlertTriangle className="size-4 text-amber-700 dark:text-amber-300" aria-label="Check mail logs" />}
                </dd></div>)}
            </dl>}
          <h3 className="font-semibold">Campaigns · last 7 days</h3>
          <p className="text-sm text-muted-foreground">Opted-in browsers, grouped by first visit. Each step counts once. New users confirmed an account created after arrival. Existing players can save too.</p>
          {!data.campaigns.length && <p>No opted-in visits yet.</p>}
          <ul className="divide-y max-h-96 overflow-auto">
            {data.campaigns.map(row => <li className="py-3" key={row.source + '/' + row.campaign}>
              <h4 className="font-semibold">{row.source} · {row.campaign}</h4>
              <dl className="grid grid-cols-3 gap-3 pt-2 sm:grid-cols-5">{columns.map(([key, label]) =>
                <div key={key}><dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-semibold tabular-nums">{row[key]}</dd></div>)}</dl>
            </li>)}
          </ul>
        </>}
      <details className="text-sm">
        <summary className="cursor-pointer py-2 font-medium">How to tag an assessment link</summary>
        <code className="block break-all bg-muted p-3">https://pulsepb.com/skill-assessment?utm_source=instagram&amp;utm_campaign=pilot-a</code>
        <p className="mt-2">Use a source from {sources.join(', ')}.</p>
        <p>Use a campaign from {campaigns.join(', ')}, or p000 through p999. Other tags appear as “other”. Leave personal details out of links.</p>
      </details>
    </CardContent>
  </Card>;
}
