import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ShieldCheck, SunMoon } from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { fieldRequest, FieldError, forgetDevice, type Session, type Change } from '@/lib/pilot/fieldApi';
import { packetName, type Report, type Row } from '@/lib/pilot/model';
import { CoachSheet } from './CoachSheet';
import { PrivateForm } from './PrivateForm';

export function FieldEntry({ device, invite }: { device: string; invite: string }) {
  const [session, setSession] = useState<Session>();
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const [dark, setDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  function finish() {
    forgetDevice();
    setSession(undefined);
    setDone(true);
  }
  function fail(message: string) {
    setSession(undefined);
    setError(message);
  }
  async function open() {
    setOpening(true);
    setError('');
    try {
      const info = await fieldRequest(device, invite);
      if (info.sealed === true) finish();
      else setSession(info);
    } catch (err) {
      setError(err instanceof FieldError ? err.message : 'Connection interrupted. Retry on this phone.');
    } finally {
      setOpening(false);
    }
  }
  useEffect(() => {
    if (!session) return;
    const timeout = setTimeout(
      () => fail('This session expired. Ask the coordinator to reconnect.'),
      Math.max(0, Date.parse(session.until) - Date.now())
    );
    return () => clearTimeout(timeout);
  }, [session]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  return (
    <div className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))] font-sans text-foreground [&_button]:touch-manipulation [&_h1]:font-sans [&_h2]:font-sans">
      <header className="bg-[var(--pulse-ink)] pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2">
          <Logo compact className="w-20" />
          <span className="flex-1 border-l border-white/30 pl-3 text-xs font-bold tracking-widest">
            V4 · COURTSIDE
          </span>
          <Button size="icon" variant="ghost" aria-label="Switch color mode" onClick={() => setDark(!dark)}>
            <SunMoon />
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-xl px-4 py-4">
        {done ? (
          <section className="space-y-3 py-10">
            <CheckCircle2 className="size-10 text-emerald-600" />
            <h1 className="text-2xl font-bold">Sheet sealed</h1>
            <p>Received by the coordinator. You can close this tab. Keep your packet code for withdrawal.</p>
          </section>
        ) : session ? (
          <ActiveSheet session={session} device={device} finish={finish} fail={fail} />
        ) : (
          <section className="space-y-5 py-8">
            <ShieldCheck className="size-10 text-muted-foreground" />
            <h1 className="text-3xl font-bold">Private court session</h1>
            <p className="leading-6">
              Use your own link on one phone. Continue only after the coordinator explains the study and
              everyone on court agrees.
            </p>
            <p className="text-sm leading-6 text-muted-foreground">
              Coded results go to the private PULSE pilot database for up to 30 days. No player account or
              names. You can stop and request deletion by code. Participation never changes a rating or
              eligibility.
            </p>
            {error && <p role="alert">{error}</p>}
            {device && (!invite || /^[0-9a-f]{64}$/.test(invite)) ? (
              <Button className="w-full" disabled={opening} onClick={open}>
                {opening
                  ? 'Connecting…'
                  : error
                  ? 'Try again'
                  : invite
                  ? 'Open private sheet'
                  : 'Resume this tab'}
              </Button>
            ) : (
              <p role="alert">Scan a fresh QR code from the coordinator.</p>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function ActiveSheet({
  session,
  device,
  finish,
  fail,
}: {
  session: Session;
  device: string;
  finish: () => void;
  fail: (msg: string) => void;
}) {
  const [status, setStatus] = useState<'ready' | 'saving' | 'retry' | 'sealing'>('ready');
  const version = useRef(session.revision);
  const next = useRef<Change | null>(null);
  const running = useRef(false);
  const inFlight = useRef<Change | null>(null);
  const alive = useRef(true);
  const sealing = useRef(false);
  useEffect(() => {
    alive.current = true;
    const guard = (e: BeforeUnloadEvent) => {
      if (next.current || inFlight.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', guard);
    return () => {
      alive.current = false;
      window.removeEventListener('beforeunload', guard);
    };
  }, []);
  // Serialize saves. If a response is lost, replay that exact revision before
  // flushing the latest edits. A sealed submission is never replaced by a draft.
  async function flush() {
    if (running.current) return;
    running.current = true;
    try {
      while (alive.current && (inFlight.current || next.current)) {
        if (!inFlight.current) {
          inFlight.current = { ...next.current!, p_version: version.current };
          next.current = null;
        }
        setStatus(sealing.current ? 'sealing' : 'saving');
        const reply = await fieldRequest(device, '', inFlight.current);
        if (!alive.current) return;
        inFlight.current = null;
        if (reply.sealed === true) {
          finish();
          return;
        }
        version.current = reply.revision;
      }
      if (alive.current) setStatus('ready');
    } catch (err) {
      if (!alive.current) return;
      if (err instanceof FieldError) fail(err.message);
      else setStatus('retry');
    } finally {
      running.current = false;
    }
  }
  function save(body: Report | Row[], seal: boolean) {
    if (sealing.current) return;
    sealing.current = seal;
    next.current = { p_body: body, p_seal: seal, p_version: version.current };
    if (status !== 'retry') void flush();
  }
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-1 text-sm">
        <strong>
          {packetName(session.code)} · Visit {session.visit} ·{' '}
          {session.lane === 'P' ? 'Private form' : 'Coach ' + session.lane}
        </strong>
        <span role="status" className="text-xs font-semibold text-muted-foreground">
          {status === 'ready'
            ? session.lane === 'P'
              ? 'Private until sent'
              : 'Connected · saved'
            : status === 'retry'
            ? 'Not synced'
            : status === 'sealing'
            ? 'Sealing…'
            : 'Saving…'}
        </span>
      </div>
      {status === 'retry' && (
        <div
          role="alert"
          className="sticky top-1 z-20 mb-3 flex items-center gap-3 rounded-xl border bg-card p-3 text-sm shadow"
        >
          <span>Unsynced. Keep this tab open. Retry when connected.</span>
          <Button onClick={flush}>Retry save</Button>
        </div>
      )}
      <fieldset className="min-w-0" disabled={sealing.current}>
        {session.lane === 'P' ? (
          <PrivateForm onSend={(report) => save(report, true)} />
        ) : (
          <CoachSheet focus={session.focus!} initial={session.body} onChange={save} />
        )}
      </fieldset>
      <p className="mt-6 text-xs leading-5 text-muted-foreground">
        Link expires at{' '}
        {new Date(session.until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}. Keep this
        tab open until sealed. If someone withdraws, stop and tell the coordinator to delete the packet.
      </p>
    </>
  );
}
