import { useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { LockKeyhole, QrCode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { pilotCommand } from '@/lib/pilot/adminApi';
import {
  type Packet,
  type Visit,
  type Lane,
  items,
  rotation,
  complete,
  sheet,
  site,
  packetName,
} from '@/lib/pilot/model';
import { PermissionNotice } from './PilotKit';

const input = 'w-full min-w-0 rounded-xl border bg-background px-3 py-3 text-base';
const panel = 'min-w-0 space-y-4 rounded-2xl border bg-card p-4 sm:p-5';
const laneName = (lane: Lane, visit: Visit) =>
  lane === 'P' ? (visit === 1 ? 'Private baseline' : 'Private retake') : 'Coach ' + lane;
type Action = Parameters<typeof pilotCommand>[0];
type LinkInfo = { visit: Visit; lane: Lane; until: string; url: string };

function Consent({ agreed, change }: { agreed: boolean; change: (value: boolean) => void }) {
  return (
    <>
      <PermissionNotice />
      <label className="flex items-start gap-3 rounded-xl border p-3 text-sm font-semibold leading-6">
        <input
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-primary"
          checked={agreed}
          onChange={(e) => change(e.target.checked)}
        />
        Site approved. Every adult on court agreed to this visit and cloud collection. I explained withdrawal
        and gave them the code.
      </label>
    </>
  );
}

export function PilotPacket({
  packet: p,
  code,
  refresh,
}: {
  packet?: Packet;
  code: number;
  refresh: () => Promise<void>;
}) {
  const [context, setContext] = useState('Club');
  const [focus, setFocus] = useState(() => rotation(code));
  const [permission, setPermission] = useState(false);
  const [returnState, setReturnState] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [qr, setQr] = useState<LinkInfo>();
  const [copy, setCopy] = useState('');
  const [closing, setClosing] = useState('');
  const [retire, setRetire] = useState(false);
  const [confirm, setConfirm] = useState('');
  const label = packetName(code);
  const day = p ? Math.floor(Date.now() / 86400000) - Math.floor(Date.parse(p.started) / 86400000) : 0;
  const openVisit: Visit = p?.repeat ? 2 : 1;
  const returnAbsent = ['ABS', 'OFF'].includes(returnState);
  async function run(action: Action, args: { lane?: Lane; visit?: Visit; [key: string]: unknown } = {}) {
    if (busy) return;
    setBusy(true);
    setError('');
    setCopy('');
    try {
      const result = await pilotCommand(action, code, args);
      if (result.ticket) {
        const origin =
          import.meta.env.PROD && import.meta.env.MODE !== 'staging'
            ? 'https://pulsepb.com'
            : window.location.origin;
        setQr({
          lane: args.lane!,
          visit: args.visit!,
          until: result.until!,
          url: origin + '/courtside-v4#' + result.ticket,
        });
      } else {
        setQr(undefined);
        setClosing('');
        setPermission(false);
        setReturnState('');
      }
      setConfirm('');
      setRetire(false);
      if (action === 'enroll' || action === 'return') window.scrollTo(0, 0);
    } catch {
      setError(
        'Action could not be confirmed. Check current sheet status, permission and connectivity, then retry.'
      );
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  const linked = qr && p ? sheet(p, qr.visit, qr.lane) : undefined;
  const showQr = qr && !linked?.sealed && !linked?.connected && Date.parse(qr.until) > Date.now();
  return (
    <div className="min-w-0 space-y-4">
      <div className="rounded-2xl bg-[var(--pulse-ink)] p-5 text-white">
        <p className="text-xs font-bold uppercase tracking-widest text-amber-300">
          Site {site(code)} · {p ? p.context : 'New packet'}
        </p>
        <h2 className="mt-1 text-3xl font-bold">{label}</h2>
        {p ? (
          <>
            <p className="mt-2 text-sm">{p.focus.map((id) => items[id].code).join('   /   ')}</p>
            <p className="mt-2 text-xs leading-5 text-white/80">
              Visit 1 opened {new Date(p.started).toLocaleDateString()} · Live access ends{' '}
              {new Date(p.expires).toLocaleString()}
            </p>
          </>
        ) : (
          <p className="mt-2 text-sm">Use this code for one focal player only. No identity list.</p>
        )}
      </div>
      {error && (
        <p className="rounded-xl border p-3 text-sm" role="alert">
          {error}
        </p>
      )}
      {!p ? (
        <section className={panel}>
          <h2 className="text-xl font-bold">Lock the plan</h2>
          <p className="text-sm leading-6 text-muted-foreground">
            Use the preassigned rotation. Only change it to match a plan frozen before enrollment. The setting
            and four situations lock when you begin.
          </p>
          <label className="block text-sm font-semibold">
            Playing context
            <select className={input} value={context} onChange={(e) => setContext(e.target.value)}>
              {['Club', 'Open', 'League'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            {focus.map((id, i) => (
              <label key={i} className="min-w-0 space-y-1 text-sm font-semibold">
                Situation {i + 1}
                <select
                  className={input}
                  value={id}
                  onChange={(e) => setFocus(focus.map((n, k) => (i === k ? Number(e.target.value) : n)))}
                >
                  {items.map((q) => (
                    <option value={q.order} key={q.code} disabled={q.order !== id && focus.includes(q.order)}>
                      {q.code} · {q.skill} · {q.anchorLevel.toFixed(1)}
                    </option>
                  ))}
                </select>
                <span className="block text-xs font-normal leading-5 text-muted-foreground">
                  {items[id].situation}
                </span>
              </label>
            ))}
          </div>
          <Consent agreed={permission} change={setPermission} />
          <Button
            disabled={!permission || busy || new Set(focus).size !== 4}
            onClick={() => run('enroll', { context, focus, consent: permission })}
          >
            Open visit 1
          </Button>
        </section>
      ) : (
        <>
          {([1, 2] as Visit[])
            .filter((v) => v === 1 || p.repeat)
            .map((v) => {
              const ready = sheet(p, v, 'P')?.sealed;
              const closed = complete(p, v);
              return (
                <section key={v} className={panel}>
                  <h2 className="text-lg font-bold">
                    Visit {v}
                    {v === 2 ? ' · ' + p.repeat : ''}
                    {closed ? ' · Closed' : ''}
                  </h2>
                  {!closed && (
                    <p className="text-sm text-muted-foreground">
                      {ready
                        ? 'Hand each coach a separate link. Match A and B to their assigned roles. Keep results private.'
                        : 'Let the player scan first. Coach links unlock after the private form closes.'}
                    </p>
                  )}
                  {(['P', 'A', 'B'] as Lane[]).map((lane) => {
                    const s = sheet(p, v, lane)!;
                    const active = s.until && Date.parse(s.until) > Date.now() && !s.sealed;
                    const missing = s.body && 'missing' in s.body ? s.body.missing : null;
                    const stopped = s.body && 'stopped' in s.body && s.body.stopped;
                    const state = s.sealed
                      ? missing || (stopped ? 'Stopped' : 'Sealed')
                      : s.connected
                      ? 'Connected'
                      : active
                      ? 'Awaiting scan'
                      : s.until
                      ? 'Expired'
                      : 'Ready';
                    return (
                      <div
                        key={lane}
                        className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"
                      >
                        <div>
                          <h3 className="font-semibold">{laneName(lane, v)}</h3>
                          <p className="text-sm text-muted-foreground">
                            {!ready && lane !== 'P' ? 'Waiting for form' : state}
                            {!s.sealed && s.saved ? ' · Draft saved' : ''}
                          </p>
                        </div>
                        {s.sealed ? (
                          <LockKeyhole className="size-5 text-muted-foreground" aria-label="Locked" />
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {active && (
                              <Button
                                disabled={busy}
                                variant="ghost"
                                onClick={() => run('revoke', { lane, visit: v })}
                              >
                                Revoke
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              disabled={busy || (!ready && lane !== 'P')}
                              onClick={() => {
                                if (
                                  active &&
                                  !window.confirm(
                                    'Disconnect the current device and replace its link? Only synced calls will carry over.'
                                  )
                                )
                                  return;
                                void run('issue', { lane, visit: v });
                              }}
                            >
                              <QrCode />
                              {active ? 'Replace link' : 'Create link'}
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {!closed && (
                    <details className="border-t pt-3 text-sm">
                      <summary className="cursor-pointer py-2 font-semibold">Close missing sheets</summary>
                      <p className="my-2">
                        Only for absent or ineligible observers. Close any saved draft on the coach’s phone
                        using Cut. This step permanently locks remaining empty sheets.
                      </p>
                      <select
                        aria-label="Missing reason"
                        className={input}
                        value={closing}
                        onChange={(e) => setClosing(e.target.value)}
                      >
                        <option value="">Select disposition</option>
                        <option value="ABS">Absent</option>
                        <option value="OFF">Ineligible block</option>
                      </select>
                      <Button
                        className="mt-2"
                        variant="outline"
                        disabled={
                          busy || !closing || p.sheets.some((s) => s.visit === v && !s.sealed && s.saved)
                        }
                        onClick={() => {
                          if (window.confirm('Lock all open, empty sheets for this visit?'))
                            void run('close', { visit: openVisit, state: closing });
                        }}
                      >
                        Close empty sheets
                      </Button>
                    </details>
                  )}
                </section>
              );
            })}
          {complete(p, 1) && !p.repeat && (
            <section className={panel}>
              <h2 className="text-xl font-bold">Prepare visit 2</h2>
              <p className="text-sm">
                Day {day} since visit one (UTC). Choose Stable only on days 7–14, with comparable conditions
                and no material changes. No personal reasons.
              </p>
              <select
                className={input}
                value={returnState}
                aria-label="Return conditions"
                onChange={(e) => {
                  setReturnState(e.target.value);
                  setPermission(false);
                }}
              >
                <option value="">Choose visit status</option>
                <option disabled={day < 7 || day > 14} value="Stable">
                  Stable · Repeat form and play
                </option>
                <option value="Changed">Changed · Different conditions or interval</option>
                <option value="Missed">Missed retake · Play only</option>
                <option value="ABS">Absent · Close visit</option>
                <option value="OFF">Ineligible · Close visit</option>
              </select>
              {returnState && !returnAbsent && <Consent agreed={permission} change={setPermission} />}
              <Button
                disabled={busy || !returnState || (!returnAbsent && !permission)}
                onClick={() => {
                  if (returnAbsent && !window.confirm('Permanently close visit 2 with no observations?'))
                    return;
                  void run('return', { state: returnState, consent: permission });
                }}
              >
                {returnAbsent ? 'Close visit 2' : 'Open visit 2'}
              </Button>
            </section>
          )}
          <button
            className="min-h-11 text-sm font-semibold text-destructive underline"
            onClick={() => setRetire(true)}
          >
            Withdraw &amp; erase packet
          </button>
          <Dialog
            open={!!showQr}
            onOpenChange={(open) => {
              if (!open) setQr(undefined);
            }}
          >
            <DialogContent className="max-w-sm">
              {qr && (
                <>
                  <DialogTitle>
                    {label} · {laneName(qr.lane, qr.visit)}
                  </DialogTitle>
                  <DialogDescription>
                    Visit {qr.visit}. One phone only. Keep this private. Expires at{' '}
                    {new Date(qr.until).toLocaleTimeString()}.
                  </DialogDescription>
                  <div className="mx-auto w-full max-w-[260px] rounded-xl bg-white p-4">
                    <QRCodeSVG className="h-auto w-full" size={260} value={qr.url} level="M" />
                  </div>
                  <Button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(qr.url);
                        setCopy('Link copied.');
                      } catch {
                        setCopy('Copy unavailable. Scan the QR code.');
                      }
                    }}
                  >
                    Copy private link
                  </Button>
                  <p role="status" className="text-sm">
                    {copy} Closing hides the code. Use Replace link for a new one.
                  </p>
                </>
              )}
            </DialogContent>
          </Dialog>
          <Dialog open={retire} onOpenChange={setRetire}>
            <DialogContent>
              <DialogTitle>Erase {label} permanently?</DialogTitle>
              <DialogDescription>
                Both visits, responses, calls and access links will be removed. Destroy paper copies too. The
                slot stays retired.
              </DialogDescription>
              <label>
                Type {label} to confirm
                <input
                  className={input}
                  value={confirm}
                  maxLength={3}
                  autoComplete="off"
                  onChange={(e) => setConfirm(e.target.value.toUpperCase())}
                />
              </label>
              <Button
                variant="destructive"
                disabled={busy || confirm !== label}
                onClick={() => run('withdraw')}
              >
                Erase this packet
              </Button>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
