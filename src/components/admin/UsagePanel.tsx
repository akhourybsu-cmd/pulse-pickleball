import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, RefreshCw, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { type HealthSummary } from '@/lib/launchHealth';
import { downloadFile } from '@/lib/share';
import { cn } from '@/lib/utils';
import {
  change, featureNames, metrics, percentage, periods, usageCsv,
  type UsageMetric, type UsageReport, type UsageWindow,
} from '@/lib/admin/usage';
import { UsageTrend } from './UsageTrend';

const numeric = new Intl.NumberFormat('en-US');
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const card = 'min-w-0 rounded-2xl border bg-card p-4 sm:p-6';
const note = 'text-xs leading-relaxed text-muted-foreground';

function PlayerAccess({ report }: { report: UsageReport }) {
  return <section className="min-w-0 border-t pt-5 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
    <h3 className="text-base font-semibold">Account access</h3>
    <p className="mt-3 text-3xl font-bold tabular-nums tracking-tight">{numeric.format(report.accounts)}
      <span className="ml-2 text-sm font-normal tracking-normal text-muted-foreground">player accounts</span>
    </p>
    <p className="mt-1 text-sm text-muted-foreground">{numeric.format(report.verified)} email confirmed</p>
    <table className="my-4 w-full text-right text-sm tabular-nums">
      <caption className="sr-only">Unique player accounts in each rolling UTC window</caption>
      <thead className="text-xs text-muted-foreground"><tr>
        <th scope="col" className="py-2 text-left font-medium">Period</th>
        <th scope="col" className="font-medium">Signed in</th>
        <th scope="col" className="font-medium">Engaged</th>
      </tr></thead>
      <tbody>{report.access.map(item => <tr key={item.days} className="border-t">
        <th scope="row" className="py-2.5 text-left font-medium">{item.days === 1 ? 'Today' : item.days + ' days'}</th>
        <td>{numeric.format(item.signedIn)}</td><td className="font-semibold">{numeric.format(item.engaged)}</td>
      </tr>)}</tbody>
    </table>
    <p className={note}>Each account counts once per row. Sign-ins use the latest login. Players can stay signed in and engage again without a new login.</p>
  </section>;
}

function Engagement({ report, signups }: { report: UsageReport; signups: number }) {
  const rows = [
    ['Email confirmed', report.confirmedNew, signups, 'new accounts'],
    ['First action', report.activated, signups, 'new accounts'],
    ['Active on multiple days', report.repeat, report.engaged, 'engaged players'],
    ['Returned this period', report.retained, report.previousEngaged, 'previously engaged players'],
  ] as const;
  return <section className={card}>
    <h3 className="text-base font-semibold">Activation & return</h3>
    <p className={note}>Last {report.days} days</p>
    <dl className="mt-3 divide-y">
      {rows.map(([label, count, base, group]) => <div key={label} className="py-3 last:pb-0">
        <dt className="flex items-baseline justify-between gap-2 text-sm font-medium">
          {label}<span className="text-lg font-semibold tabular-nums">{percentage(count, base)}</span>
        </dt>
        <dd className={note}>{numeric.format(count)} of {numeric.format(base)} {group}</dd>
      </div>)}
    </dl>
  </section>;
}

function FeatureBreakdown({ report, actions }: { report: UsageReport; actions: number }) {
  const top = report.features[0]?.actions;
  return <section className={card}>
    <h3 className="text-base font-semibold">Feature use</h3>
    <p className={note}>Last {report.days} days · Players can use multiple features.</p>
    {!actions && <p className="mt-4 text-sm">No recorded actions in this period.</p>}
    {report.features.length > 0 && <table className="mt-3 w-full text-right text-xs tabular-nums sm:text-sm [&_td]:whitespace-nowrap">
      <caption className="sr-only">Actions by feature compared with the previous period</caption>
      <thead className="text-xs text-muted-foreground"><tr>
        <th scope="col" className="py-2 text-left font-medium">Feature</th>
        <th scope="col" className="pl-2 font-medium">Players</th>
        <th scope="col" className="pl-2 font-medium">Actions</th>
        <th scope="col" className="pl-2 font-medium">Prior</th>
      </tr></thead>
      <tbody>{report.features.map(item => <tr key={item.feature} className="border-t">
        <th scope="row" className="py-3 text-left font-medium sm:w-1/2">
          {featureNames[item.feature] ?? 'Other'}
          <div aria-hidden className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-primary" style={{ width: (top ? item.actions / top * 100 : 0) + '%' }} />
          </div>
        </th>
        <td className="pl-2">{numeric.format(item.players)}</td>
        <td className="pl-2 font-semibold">{numeric.format(item.actions)}</td>
        <td className="pl-2 text-muted-foreground">{numeric.format(item.previous)}</td>
      </tr>)}</tbody>
    </table>}
  </section>;
}

function CampaignSummary({ campaigns }: { campaigns: HealthSummary['campaigns'] }) {
  return <section className={card}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div><h3 className="text-base font-semibold">Where visitors came from</h3>
        <p className={note}>Last 7 days · Top campaigns by opted-in browser visits. A visitor can count at several steps.</p>
      </div>
      <Link to="/admin/system-health" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium underline underline-offset-4">
        All campaigns & health<ArrowUpRight aria-hidden className="size-4" />
      </Link>
    </div>
    {campaigns.length === 0 && <p className="mt-3 text-sm">No opted-in visits in the last week.</p>}
    <ul className="mt-2 divide-y">{campaigns.slice(0, 3).map(row => (
      <li key={row.source + '/' + row.campaign} className="grid min-w-0 gap-3 py-3 last:pb-0 md:grid-cols-[1fr_2fr] md:items-center">
        <span className="break-words text-sm font-medium capitalize">{row.source} {row.campaign !== 'none' && '· ' + row.campaign}</span>
        <dl className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {([['landed', 'Visits'], ['started', 'Starts'], ['completed', 'Finishes'], ['verified', 'Sign-ups'], ['saved', 'Saves']] as const)
            .map(([key, label]) => <div key={key}>
              <dt className={note}>{label}</dt><dd className="font-semibold tabular-nums">{numeric.format(row[key])}</dd>
            </div>)}
        </dl>
      </li>
    ))}</ul>
  </section>;
}

function Activity({ report, metric, setMetric }: {
  report: UsageReport; metric: UsageMetric; setMetric: (value: UsageMetric) => void;
}) {
  const { total, prior, current, previous } = periods(report);
  const span = (period: typeof current) => date.format(new Date(period[0].day)) + ' – ' + date.format(new Date(period[period.length - 1].day));
  return <>
    <div className={cn(card, 'grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,0.44fr)]')}>
      <section className="min-w-0 space-y-5">
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs leading-5 text-muted-foreground">
          <p><strong className="font-semibold text-foreground">{span(current)}</strong> vs {span(previous)}</p>
          <p>Through {time.format(new Date(report.asOf))} UTC today</p>
        </div>
        <div role="group" aria-label="Choose a daily trend" className="grid grid-cols-3 gap-1.5 sm:gap-3">
          {(Object.keys(metrics) as UsageMetric[]).map(key => {
            const selected = metric === key;
            return <button key={key} type="button" aria-pressed={selected} onClick={() => setMetric(key)}
              className={cn('min-w-0 rounded-xl border p-2 text-left tabular-nums motion-safe:transition-colors sm:p-4',
                selected ? 'border-primary bg-primary/10 ring-1 ring-inset ring-primary' : 'border-transparent bg-muted/55 hover:bg-muted')}>
              <span className="block text-xs font-medium sm:text-sm">{metrics[key]}</span>
              <strong className="my-1 block text-xl tracking-tight [overflow-wrap:anywhere] sm:text-3xl">{numeric.format(total[key])}</strong>
              <span className="block text-xs text-muted-foreground">{change(total[key], prior[key])}
                <span className="hidden sm:inline"> · was {numeric.format(prior[key])}</span>
              </span>
            </button>;
          })}
        </div>
        <UsageTrend key={report.days} current={current} previous={previous} metric={metric} />
      </section>
      <PlayerAccess report={report} />
      <section className="grid gap-4 border-t pt-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] md:items-center xl:col-span-2">
        <div>
          <h3 className="text-base font-semibold">On the court</h3>
          <p className={note}>Approved matches logged in the last {report.days} days with at least one registered player.
            A player can appear in a match without using the app.</p>
        </div>
        <dl className="grid grid-cols-3 divide-x text-center">
          {([['Matches', report.play.matches], ['Players', report.play.players], ['Played twice or more', report.play.multiple]] as const)
            .map(([label, count]) => <div key={label} className="flex min-w-0 flex-col-reverse justify-end gap-1 px-1">
              <dt className={note}>{label}</dt>
              <dd className="text-xl font-semibold tabular-nums tracking-tight [overflow-wrap:anywhere] sm:text-2xl">{numeric.format(count)}</dd>
            </div>)}
        </dl>
      </section>
      <details className="border-t pt-2 xl:col-span-2">
        <summary className="cursor-pointer py-2 text-sm font-medium">How these numbers are counted</summary>
        <p className={note}>Engaged players took at least one action in Feature use. Each player counts once per period.
          Actions count saved records, including scores, messages and completed assessments. Deleted records can change past totals.
          Sign-ups count new accounts, including those awaiting confirmation. We exclude the platform owner, test accounts,
          anonymous users and deleted accounts. Dates use UTC and include today so far. The comparison covers the preceding {report.days} full days.
          Campaign visits are measured separately.</p>
      </details>
    </div>
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <FeatureBreakdown report={report} actions={total.actions} />
      <Engagement report={report} signups={total.signups} />
    </div>
  </>;
}

export function UsagePanel({ userId, campaigns, onRefresh }: {
  userId?: string; campaigns?: HealthSummary['campaigns']; onRefresh: () => void;
}) {
  const [days, setDays] = useState<UsageWindow>(30);
  const [metric, setMetric] = useState<UsageMetric>('engaged');
  const [exportFailed, setExportFailed] = useState(false);
  const usage = useQuery({
    queryKey: ['admin-usage', userId, days],
    enabled: !!userId,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.rpc('admin_usage', { p_days: days }).abortSignal(signal);
      if (error || !data || data.days !== days || !data.play || data.daily?.length !== days * 2) throw new Error('Usage unavailable');
      return data;
    },
    gcTime: 0, staleTime: 60_000, retry: false,
  });
  const report = usage.isError || usage.isPaused ? undefined : usage.data;
  const refresh = () => { void usage.refetch(); onRefresh(); };
  function download() {
    if (!report) return;
    try {
      const filename = 'pulse-usage-' + report.days + 'd-' + report.daily[report.daily.length - 1].day + '.csv';
      downloadFile(new File([usageCsv(report)], filename, { type: 'text/csv;charset=utf-8' }));
      setExportFailed(false);
    } catch { setExportFailed(true); }
  }
  return <section aria-labelledby="usage-title" className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="usage-title" className="text-lg font-semibold">Player activity</h2>
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Reporting period" className="flex gap-0.5 rounded-xl border bg-card p-1">
          {([7, 30, 90] as const).map(n => <button key={n} type="button" aria-pressed={days === n} aria-label={`Last ${n} days`}
            onClick={() => { setDays(n); setExportFailed(false); }}
            className={cn('min-h-10 min-w-11 rounded-lg px-2 text-sm font-semibold motion-safe:transition-colors sm:px-4',
              days === n ? 'bg-foreground text-background' : 'text-muted-foreground hover:bg-muted')}>{n}d</button>)}
        </div>
        <Button variant="outline" size="icon" className="size-11" aria-label="Refresh dashboard" title="Refresh dashboard"
          onClick={refresh} disabled={usage.isFetching}><RefreshCw className={cn('size-4', usage.isFetching && 'motion-safe:animate-spin')} /></Button>
        <Button variant="outline" className="min-h-11 gap-1.5 px-3" disabled={!report || usage.isFetching}
          aria-label="Download usage CSV" onClick={download}><Download className="size-4" />CSV</Button>
      </div>
    </div>
    {exportFailed && <p role="alert" className="text-sm">Couldn’t export these counts. Refresh the dashboard and try again.</p>}
    {usage.isError || usage.isPaused ? <div role="alert" className={card}>
      <p className="mb-3 text-sm">Player activity is unavailable. Check your connection and try again.</p>
      <Button variant="outline" onClick={refresh}>Retry analytics</Button>
    </div> : !report ? <p className={card} role="status">Loading {days} days of activity…</p> : <Activity report={report} metric={metric} setMetric={setMetric} />}
    {campaigns && <CampaignSummary campaigns={campaigns} />}
  </section>;
}
