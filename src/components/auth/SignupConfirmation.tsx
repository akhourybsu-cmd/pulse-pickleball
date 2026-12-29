import { reportFailure } from "@/lib/launchHealth";
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { MailCheck } from 'lucide-react';
import { withAuthDeadline } from '@/lib/authDeadline';
import { supabase } from '@/integrations/supabase/client';

const cooldown = 60_000;

interface Props {
  address: string;
  signInEmail: string;
  callbackUrl?: string;
  onCorrect: () => void;
  disabled: boolean;
}

export function SignupConfirmation({ address, signInEmail, callbackUrl, onCorrect, disabled }: Props) {
  const [availableAt, setAvailableAt] = useState(() => Date.now() + cooldown);
  const [remaining, setRemaining] = useState(60);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState('');
  // After a reload the user can re-enter their address in the sign-in field.
  // Never persist a confirmation address in the URL or browser storage.
  const recipient = address || signInEmail.trim();
  const ready = z.string().email().safeParse(recipient).success;
  const sending = useRef(false);
  const status = useRef<HTMLDivElement>(null);
  useEffect(() => { status.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((availableAt - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) window.clearInterval(timer);
    };
    const timer = window.setInterval(tick, 1000);
    tick();
    return () => window.clearInterval(timer);
  }, [availableAt]);

  async function resend() {
    if (!ready || sending.current || disabled || availableAt > Date.now()) return;
    sending.current = true;
    setPending(true);
    setNotice('');
    try {
      const { error } = await withAuthDeadline(() => supabase.auth.resend({
        type: 'signup', email: recipient,
        options: callbackUrl ? { emailRedirectTo: callbackUrl } : undefined,
      }), 25_000);
      if (error) throw error;
      setNotice('If confirmation is still needed, check your inbox again.');
    } catch {
      void reportFailure('resend');
      setNotice('Couldn’t resend right now. Check your email address and try again in a minute.');
    } finally {
      sending.current = false;
      setPending(false);
      setAvailableAt(Date.now() + cooldown);
    }
  }

  return <div tabIndex={-1} ref={status} aria-label="Email confirmation"
    className="mb-4 rounded-2xl border border-primary/30 bg-primary/5 px-4 pt-4 pb-1 text-sm leading-relaxed">
    <div className="flex gap-3">
      <MailCheck className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
      <p>Open the link {address ? <>sent to <strong className="[overflow-wrap:anywhere]">{address}</strong></> : 'in your email'} to confirm your account. Check spam if it hasn’t arrived.
          {!address && ' To resend, enter the same address in the email field below.'}
        </p>
    </div>
    <div className="flex flex-wrap justify-between gap-x-3">
      <button type="button" className="min-h-11 font-semibold underline underline-offset-4 disabled:no-underline" disabled={!ready || disabled || pending || remaining > 0} onClick={resend}>
        {pending ? 'Sending…' : remaining ? `Resend in ${remaining}s` : 'Resend email'}
      </button>
      <button type="button" className="min-h-11 font-semibold underline underline-offset-4" disabled={disabled || pending} onClick={onCorrect}>Change email</button>
    </div>
    {notice && <p role="status" className="pb-2">{notice}</p>}
  </div>;
}
