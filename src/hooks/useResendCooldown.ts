import { useEffect, useState } from 'react';

export function useResendCooldown(active = false) {
  const [until, setUntil] = useState(() => active ? Date.now() + 60_000 : 0);
  const [remaining, setRemaining] = useState(active ? 60 : 0);
  useEffect(() => {
    if (!until) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) globalThis.clearInterval(timer);
    };
    const timer = globalThis.setInterval(tick, 1000);
    tick();
    return () => globalThis.clearInterval(timer);
  }, [until]);
  return {
    remaining,
    restart() { setUntil(Date.now() + 60_000); setRemaining(60); },
  };
}
