'use client';

import { useEffect, useState } from 'react';

export interface EnvSupport {
  checked: boolean;
  isInAppBrowser: boolean;
  isIOS: boolean;
  hasMicApi: boolean;
  hasAudioWorklet: boolean;
  hasWakeLock: boolean;
}

const IN_APP_REGEX = /(FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|BytedanceWebview|wv\))/i;

export function useEnvSupport(): EnvSupport {
  const [env, setEnv] = useState<EnvSupport>({
    checked: false,
    isInAppBrowser: false,
    isIOS: false,
    hasMicApi: true,
    hasAudioWorklet: true,
    hasWakeLock: false,
  });

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInAppBrowser = IN_APP_REGEX.test(ua);
    const hasMicApi = Boolean(navigator.mediaDevices?.getUserMedia);
    const hasAudioWorklet = typeof AudioWorkletNode !== 'undefined';
    const hasWakeLock = 'wakeLock' in navigator;

    setEnv({
      checked: true,
      isInAppBrowser,
      isIOS,
      hasMicApi,
      hasAudioWorklet,
      hasWakeLock,
    });
  }, []);

  return env;
}
