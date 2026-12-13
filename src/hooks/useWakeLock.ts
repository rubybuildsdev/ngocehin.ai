'use client';

import { useCallback, useEffect, useRef } from 'react';

/**
 * Mengelola Screen Wake Lock API & Graceful Pause saat tab masuk ke background.
 */
export function useWakeLock(isActive: boolean, onBackgroundPause: () => void) {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);

  const requestLock = useCallback(async () => {
    if (!('wakeLock' in navigator)) return;
    try {
      sentinelRef.current = await navigator.wakeLock.request('screen');
    } catch {
      // Best-effort: beberapa browser menolak jika baterai sangat rendah
    }
  }, []);

  const releaseLock = useCallback(async () => {
    try {
      await sentinelRef.current?.release();
    } catch {
      // ignore
    } finally {
      sentinelRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isActive) {
      void requestLock();
    } else {
      void releaseLock();
    }
    return () => {
      void releaseLock();
    };
  }, [isActive, requestLock, releaseLock]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && isActive) {
        void releaseLock();
        onBackgroundPause();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isActive, onBackgroundPause, releaseLock]);

  return { requestLock, releaseLock };
}
