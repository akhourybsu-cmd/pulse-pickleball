import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, ClipboardCheck, RefreshCw } from 'lucide-react';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { Button } from '@/components/ui/button';
import { useAuthState } from '@/hooks/useAuthState';
import { loadStudy } from '@/lib/pilot/adminApi';
import { complete, packetName, site, type Packet } from '@/lib/pilot/model';
import { PilotPacket } from '@/components/pilot/PilotPacket';
import { PilotResults } from '@/components/pilot/PilotResults';
import { PilotKit } from '@/components/pilot/PilotKit';

function status(p?: Packet) {
  if (!p) return 'Available';
  if (complete(p, 2)) return 'Closed';
  if (complete(p, 1) && !p.repeat) return 'Return due';
  return (
    'Visit ' +
    (p.repeat ? 2 : 1) +
    ' · ' +
    p.sheets.filter((s) => s.visit === (p.repeat ? 2 : 1) && s.sealed).length +
    '/3 closed'
  );
}
const tabs = ['Packets', 'Comparisons', 'Field kit'] as const;
export default function AdminAssessmentPilot() {
  const { user } = useAuthState();
  const [tab, setTab] = useState<(typeof tabs)[number]>('Packets');
  const [code, setCode] = useState(0);
  const query = useQuery({
    queryKey: ['platform-admin', user?.id, 'pilot-v4'],
    queryFn: loadStudy,
    enabled: !!user?.id,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: 'always',
    refetchInterval: 15000,
  });
  const study = query.isError ? null : query.data;
  const people = study?.packets ?? [];
  const selected = people.find((p) => p.code === code);
  function navigate(n: number) {
    setCode(n);
    setTab('Packets');
    window.scrollTo(0, 0);
  }
  return (
    <AdminLayout
      title="Assessment pilot"
      subtitle="V4 doubles · Private field study. No changes to player ratings or saved assessments."
    >
      <div className="min-w-0 space-y-4 px-4 pt-2 sm:px-6 lg:px-8">
        <nav aria-label="Pilot workspace" className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex w-full gap-1 rounded-2xl bg-muted p-1 sm:w-auto">
            {tabs.map((t) => (
              <Button
                key={t}
                className="flex-1 px-2 text-xs sm:px-4 sm:text-sm"
                variant={tab === t ? 'default' : 'ghost'}
                aria-pressed={tab === t}
                onClick={() => {
                  setTab(t);
                  setCode(0);
                }}
              >
                {t}
              </Button>
            ))}
          </div>
          <Button
            variant="ghost"
            className="text-xs"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw className={query.isFetching ? 'animate-spin' : ''} />
            {query.isFetching ? 'Refreshing…' : 'Refresh · every 15s'}
          </Button>
        </nav>
        {tab === 'Field kit' ? (
          <PilotKit />
        ) : query.isError ? (
          <p role="alert">
            Unable to verify pilot data. Check your connection and owner access, then refresh.
          </p>
        ) : !study ? (
          <p role="status">Loading coded packets…</p>
        ) : tab === 'Comparisons' ? (
          <PilotResults people={people} open={navigate} />
        ) : code ? (
          <>
            <Button variant="ghost" onClick={() => navigate(0)}>
              <ArrowLeft />
              All packets
            </Button>
            {!selected && study.used.includes(code) ? (
              <p>This packet has been removed. Its code stays retired.</p>
            ) : (
              <PilotPacket
                key={code}
                code={code}
                packet={selected}
                refresh={async () => {
                  await query.refetch();
                }}
              />
            )}
          </>
        ) : (
          <>
            <section className="relative overflow-hidden rounded-2xl bg-[var(--pulse-ink)] p-5 text-white sm:p-6">
              <ClipboardCheck
                className="absolute -right-5 -top-5 size-36 rotate-12 text-white/5"
                aria-hidden
              />
              <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
                Development cohort · 3 sites
              </p>
              <h2 className="mt-2 text-xl font-bold">
                {people.length ? 'Two visits, independent calls' : 'Start with four situations'}
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-white/80">
                Shuffle packet codes within each site. Confirm permission, run a private baseline and give
                each coach their own QR code. Return in 7–14 days.
              </p>
              <div className="my-4 grid grid-cols-3 gap-3">
                {[
                  [people.length, 'Active'],
                  [people.filter((p) => complete(p, 1)).length, 'Visit 1 closed'],
                  [people.filter((p) => complete(p, 2)).length, 'Both closed'],
                ].map(([v, l]) => (
                  <div key={l}>
                    <strong className="block text-2xl tabular-nums">{v}</strong>
                    <span className="text-xs text-white/80">{l}</span>
                  </div>
                ))}
              </div>
              <Button onClick={() => setTab('Field kit')}>
                Protocol &amp; consent <ArrowRight />
              </Button>
            </section>
            {['A', 'B', 'C'].map((s, i) => (
              <section key={s}>
                <h2 className="mb-2 text-lg font-bold">Site {s}</h2>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  {Array.from({ length: 8 }, (_, j) => 1 + 8 * i + j).map((n) => {
                    const p = people.find((person) => person.code === n);
                    const retired = !p && study.used.includes(n);
                    return (
                      <button
                        key={n}
                        disabled={retired}
                        onClick={() => navigate(n)}
                        aria-label={
                          'Site ' + site(n) + ' ' + packetName(n) + ' ' + (retired ? 'Retired' : status(p))
                        }
                        className={
                          'group rounded-xl border p-3 text-left transition-colors hover:border-primary focus-visible:ring-2 disabled:opacity-50 ' +
                          (p ? 'border-primary/50 bg-primary/10' : 'bg-card')
                        }
                      >
                        <span className="flex items-center justify-between font-bold">
                          {packetName(n)}
                          {!retired && (
                            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                          )}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {retired ? 'Retired' : status(p)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
            <p className="text-xs text-muted-foreground">
              One cohort of 24 coded slots. Withdrawn and expired slots stay retired. Use independent clubs
              and players for any future held-out evaluation.
            </p>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
