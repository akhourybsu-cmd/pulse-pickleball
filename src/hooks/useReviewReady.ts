import { useEffect, useState } from "react";

// Continue and Submit occupy the same spot. Keep a double tap on Continue
// from also submitting the freshly opened review, including in reduced motion.
export function useReviewReady(reviewing: boolean) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!reviewing) {
      setReady(false);
      return;
    }
    const timer = setTimeout(() => setReady(true), 400);
    return () => clearTimeout(timer);
  }, [reviewing]);
  return reviewing && ready;
}
