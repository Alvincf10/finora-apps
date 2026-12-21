/** In-flight guard so a second click/Enter cannot start the same write twice. */
export type SubmitLock = {
  tryAcquire: () => boolean;
  release: () => void;
  held: () => boolean;
};

export function createSubmitLock(): SubmitLock {
  let acquired = false;
  return {
    tryAcquire() {
      if (acquired) return false;
      acquired = true;
      return true;
    },
    release() {
      acquired = false;
    },
    held() {
      return acquired;
    },
  };
}
