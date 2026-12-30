import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Ticket } from 'lucide-react';
import { parsePlayerInvite, type CodeType } from '@/lib/playerInvite';
import { resolveInviteCode } from '@/lib/roundRobin/resolveInviteCode';

const options = [
  ['round-robin', 'Round robin'],
  ['league', 'League'],
  ['community', 'Community'],
] as const;

export function PlayerInvite() {
  const { hash, key } = useLocation();
  const navigate = useNavigate();
  const panel = useRef<HTMLFormElement>(null);
  const request = useRef(0);
  const [value, setValue] = useState('');
  const [type, setType] = useState<CodeType>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const invite = parsePlayerInvite(value);
  const needsType = invite && 'needsType' in invite;

  useEffect(() => {
    if (hash === '#invite') panel.current?.scrollIntoView({ block: 'center' });
  }, [hash, key]);

  useEffect(
    () => () => {
      request.current++;
    },
    []
  );

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const target = needsType && type ? parsePlayerInvite(value, type) : invite;
    if (!target) {
      setError(
        needsType
          ? 'Check the code or choose a different type of game or group.'
          : 'Paste one pulsepb.com invitation link or enter the code from your host.'
      );
      return;
    }
    if ('needsType' in target) {
      setError('Choose what this code is for.');
      panel.current?.querySelector<HTMLInputElement>('input[type="radio"]')?.focus();
      return;
    }
    if ('path' in target) {
      navigate(target.path);
      return;
    }
    const id = ++request.current;
    setBusy(true);
    setError('');
    try {
      const path = await resolveInviteCode(target.code);
      if (id !== request.current) return;
      if (path) navigate(path);
      else setError('We couldn’t find that round robin. Check the code with your host.');
    } catch {
      if (id === request.current)
        setError('We couldn’t reach the event. Check your connection and try again.');
    } finally {
      if (id === request.current) setBusy(false);
    }
  }

  return (
    <form
      ref={panel}
      id="invite"
      className="player-invite"
      aria-labelledby="invite-heading"
      onSubmit={submit}
    >
      <div>
        <h2 id="invite-heading">
          <Ticket aria-hidden="true" /> Have an invite?
        </h2>
        <p id="invite-help">
          Paste a PULSE link or use a code for a round robin, league or community. Circles use links.
        </p>
      </div>
      <div>
        <label htmlFor="player-invite" className="sr-only">
          Invitation link or code
        </label>
        <input
          id="player-invite"
          placeholder="Paste a link or enter a code"
          maxLength={2048}
          required
          value={value}
          autoComplete="off"
          spellCheck={false}
          autoCorrect="off"
          autoCapitalize="off"
          aria-invalid={!!error}
          aria-describedby={error ? 'invite-help invite-error' : 'invite-help'}
          onChange={(event) => {
            request.current++;
            setBusy(false);
            setError('');
            setValue(event.target.value);
            if (!event.target.value.trim()) setType(undefined);
          }}
        />
        {needsType && (
          <fieldset>
            <legend>What’s the code for?</legend>
            <div>
              {options.map(([id, name]) => (
                <label key={id}>
                  <input
                    className="sr-only"
                    type="radio"
                    name="invite-type"
                    value={id}
                    checked={type === id}
                    onChange={() => {
                      request.current++;
                      setBusy(false);
                      setType(id);
                      setError('');
                    }}
                  />
                  <span>{name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {error && (
          <p id="invite-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <button className="mkt-button" type="submit" disabled={busy}>
        {busy ? 'Finding event…' : 'Open invite'} <ArrowRight aria-hidden="true" />
      </button>
    </form>
  );
}
