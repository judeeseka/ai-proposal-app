import { useEffect, useState } from "react";

const SLOW_MS = 4000;

/** True once something has been pending for longer than a normal request takes. */
export function useIsSlow(pending: boolean) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setSlow(true), SLOW_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [pending]);
  return slow;
}
