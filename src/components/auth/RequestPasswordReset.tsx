import { useRef, useState } from 'react';
import { MailCheck } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useResendCooldown } from '@/hooks/useResendCooldown';
import { withAuthDeadline } from '@/lib/authDeadline';
import { requestPasswordReset, resetRequestError } from '@/lib/authEmail';
import { reportFailure } from '@/lib/launchHealth';

interface Props {
  initialEmail?: string;
  onBack: (email: string) => void;
}

export function RequestPasswordReset({ initialEmail = '', onBack }: Props) {
  const [email, setEmail] = useState(initialEmail);
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const { remaining, restart } = useResendCooldown();
  const waiting = sentTo && sentTo.toLowerCase() === email.trim().toLowerCase() && remaining > 0;
  const [editing, setEditing] = useState(true);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || waiting) return;
    const address = email.trim();
    if (!z.string().email().max(255).safeParse(address).success) {
      setError('Enter a valid email address.');
      return;
    }
    lock.current = true;
    setPending(true);
    setError('');
    try {
      await withAuthDeadline(() => requestPasswordReset(address), 25_000);
      setSentTo(address);
      setEditing(false);
      restart();
    } catch (err) {
      void reportFailure('reset');
      setError(resetRequestError(err));
    } finally {
      setPending(false);
      lock.current = false;
    }
  }

  return <form onSubmit={send} className="space-y-4">
    {editing ? <div className="space-y-2">
      <Label htmlFor="email">Account email</Label>
      <Input id="email" autoComplete="email" type="email" autoCapitalize="none" required maxLength={255}
        disabled={pending} value={email} onChange={e => { setEmail(e.target.value); setError(''); }}
        placeholder="your@email.com" />
    </div> : <div role="status" className="space-y-2 text-sm leading-relaxed">
      <h2 className="flex items-center gap-2 text-base font-semibold"><MailCheck className="size-5" aria-hidden />Check your inbox</h2>
      <p>If <strong className="[overflow-wrap:anywhere]">{sentTo}</strong> belongs to a PULSE account, look for “Reset your PULSE password”.</p>
      <p className="text-muted-foreground">Use the newest email. If it hasn’t arrived after a minute, check spam or try another address.</p>
    </div>}
    {error && <p role="alert" className="text-sm font-medium text-red-800 dark:text-red-300">{error}</p>}
    <Button type="submit" className="min-h-12 w-full rounded-full" disabled={pending || !!waiting}>
      {pending ? 'Sending…' : waiting ? `Resend in ${remaining}s` : editing ? 'Send Reset Link' : 'Resend reset link'}
    </Button>
    <div className="flex flex-wrap items-center justify-center gap-x-5 text-sm">
      {!editing && <button type="button" disabled={pending} className="min-h-11 font-semibold underline underline-offset-4"
        onClick={() => { setEditing(true); setError(''); }}>Change email</button>}
      <button type="button" disabled={pending} className="min-h-11 font-semibold underline underline-offset-4"
        onClick={() => onBack(email.trim())}>Back to sign in</button>
    </div>
  </form>;
}
