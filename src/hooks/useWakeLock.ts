'use client';

import { useEffect, useRef } from 'react';

/**
 * Mengelola Screen Wake Lock API & Graceful Pause saat tab masuk ke background.
 */
export function useWakeLock(isActive: boolean, onBackgroundPause: () => void): void {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const onBackgroundPauseRef = useRef(onBackgroundPause);
  onBackgroundPauseRef.current = onBackgroundPause;

  useEffect(() => {
    const releaseLock = async () => {
      try {
        await sentinelRef.current?.release();
      } catch {
        // ignore
      } finally {
        sentinelRef.current = null;
      }
    };

    const requestLock = async () => {
      if (!('wakeLock' in navigator)) return;
      try {
        sentinelRef.current = await navigator.wakeLock.request('screen');
      } catch {
        // Best-effort: beberapa browser menolak jika baterai sangat rendah
      }
    };

    if (isActive) {
      void requestLock();
    } else {
      void releaseLock();
    }

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && isActive) {
        void releaseLock();
        onBackgroundPauseRef.current();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void releaseLock();
    };
  }, [isActive]);
}
