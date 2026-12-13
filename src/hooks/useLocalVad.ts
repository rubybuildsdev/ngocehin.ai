'use client';

import { useCallback, useRef } from 'react';

export interface VadMetrics {
  speakingTimeSec: number;
  pauseCount: number;
  longestPauseSec: number;
}

const SPEECH_THRESHOLD = 0.018;
const PAUSE_MIN_MS = 1200;

export function useLocalVad(options: {
  idleTimeoutSec?: number;
  onIdleTimeout?: () => void;
}) {
  const idleTimeoutSec = options.idleTimeoutSec ?? 45;
  const lastSpeechTsRef = useRef<number>(Date.now());
  const inSpeechRef = useRef<boolean>(false);
  const pauseStartTsRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(Date.now());
  const idleTriggeredRef = useRef<boolean>(false);

  const metricsRef = useRef<VadMetrics>({
    speakingTimeSec: 0,
    pauseCount: 0,
    longestPauseSec: 0,
  });

  const reset = useCallback(() => {
    const now = Date.now();
    lastSpeechTsRef.current = now;
    lastFrameTsRef.current = now;
    inSpeechRef.current = false;
    pauseStartTsRef.current = null;
    idleTriggeredRef.current = false;
    metricsRef.current = { speakingTimeSec: 0, pauseCount: 0, longestPauseSec: 0 };
  }, []);

  const pushRms = useCallback(
    (rms: number, isAiSpeaking: boolean) => {
      const now = Date.now();
      const dtSec = Math.min(0.25, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;

      // Jangan hitung idle saat AI yang sedang berbicara
      if (isAiSpeaking) {
        lastSpeechTsRef.current = now;
        return;
      }

      if (rms >= SPEECH_THRESHOLD) {
        metricsRef.current.speakingTimeSec += dtSec;
        lastSpeechTsRef.current = now;
        idleTriggeredRef.current = false;

        if (!inSpeechRef.current && pauseStartTsRef.current !== null) {
          const pauseSec = (now - pauseStartTsRef.current) / 1000;
          if (pauseSec * 1000 >= PAUSE_MIN_MS) {
            metricsRef.current.pauseCount += 1;
            metricsRef.current.longestPauseSec = Math.max(
              metricsRef.current.longestPauseSec,
              pauseSec
            );
          }
          pauseStartTsRef.current = null;
        }
        inSpeechRef.current = true;
      } else {
        if (inSpeechRef.current) {
          inSpeechRef.current = false;
          pauseStartTsRef.current = now;
        }

        const idleSec = (now - lastSpeechTsRef.current) / 1000;
        if (idleSec >= idleTimeoutSec && !idleTriggeredRef.current) {
          idleTriggeredRef.current = true;
          options.onIdleTimeout?.();
        }
      }
    },
    [idleTimeoutSec, options]
  );

  const getSilenceSec = useCallback((): number => {
    if (inSpeechRef.current) return 0;
    return Math.max(0, (Date.now() - lastSpeechTsRef.current) / 1000);
  }, []);

  const getMetrics = useCallback((): VadMetrics => {
    return {
      speakingTimeSec: Number(metricsRef.current.speakingTimeSec.toFixed(1)),
      pauseCount: metricsRef.current.pauseCount,
      longestPauseSec: Number(metricsRef.current.longestPauseSec.toFixed(1)),
    };
  }, []);

  return { reset, pushRms, getMetrics, getSilenceSec };
}
