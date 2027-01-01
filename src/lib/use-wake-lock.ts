import { useEffect, useState } from "react";

const RETRY_MS = 15_000;

export function useWakeLock(): boolean {
  const [isHeld, setIsHeld] = useState(true);

  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    let isAsking = false;
    let disposed = false;
    const acquire = async () => {
      if (document.visibilityState !== "visible" || disposed || isAsking)
        return;
      if (lock && !lock.released) return;
      isAsking = true;
      try {
        lock = await navigator.wakeLock.request("screen");
        lock.addEventListener("release", acquire);
        if (disposed) void lock.release();
      } catch {
        lock = null;
      }
      isAsking = false;
      if (!disposed) setIsHeld(lock !== null);
    };
    void acquire();
    const timer = setInterval(acquire, RETRY_MS);
    document.addEventListener("visibilitychange", acquire);
    document.addEventListener("pointerdown", acquire);
    return () => {
      disposed = true;
      clearInterval(timer);
      void lock?.release();
      document.removeEventListener("visibilitychange", acquire);
      document.removeEventListener("pointerdown", acquire);
    };
  }, []);

  return isHeld;
}
