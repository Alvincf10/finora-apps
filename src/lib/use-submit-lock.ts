"use client";

import { useCallback, useRef, useState } from "react";
import { createSubmitLock, type SubmitLock } from "@/lib/submit-lock";

/**
 * Disable create/save while a write is in flight.
 * The ref lock is sync, so a second click before re-render is ignored.
 */
export function useSubmitLock() {
  const lockRef = useRef<SubmitLock>(createSubmitLock());
  const [pending, setPending] = useState(false);

  const begin = useCallback(() => {
    if (!lockRef.current.tryAcquire()) return false;
    setPending(true);
    return true;
  }, []);

  const end = useCallback(() => {
    lockRef.current.release();
    setPending(false);
  }, []);

  return { pending, begin, end };
}
