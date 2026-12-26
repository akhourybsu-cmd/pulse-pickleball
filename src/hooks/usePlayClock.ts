import { useEffect, useState } from "react";

// Refresh time-based labels on a courtside screen left open or resumed after sleep.
export function usePlayClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (typeof document === "undefined") return;
    const update = () => { if (!document.hidden) setNow(new Date()); };
    const timer = setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);
  return now;
}
