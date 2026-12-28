import { useEffect, useState } from 'react';
import { measurementBlocked, optedIn, setMeasurement } from '@/lib/launchHealth';

export function MeasurementChoice({ privacy = false }: { privacy?: boolean }) {
  const [enabled, setEnabled] = useState(optedIn);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sync = () => setEnabled(optedIn());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  if (measurementBlocked()) return privacy ? <p>Optional measurement is off at your browser’s request.</p> : null;
  return <div className="mx-auto max-w-xl text-left text-xs leading-relaxed">
    <label className="flex min-h-11 items-start gap-2 py-2 cursor-pointer">
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-foreground" checked={enabled}
        onChange={e => {
          setFailed(!setMeasurement(e.currentTarget.checked));
          setEnabled(optedIn());
        }} />
      <span>Optional · Let PULSE count this visit, assessment progress, sign-up and saves by campaign for 7 days.
        {!privacy && <> <a href="/privacy" target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-2"
          onClick={e => e.stopPropagation()}>Privacy settings</a></>}</span>
    </label>
    {failed && <p role="status">Your browser couldn’t save this choice. Check its site storage settings.</p>}
  </div>;
}
