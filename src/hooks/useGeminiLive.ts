'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import type { HelpLang, LearnerLevel, SessionMode } from '@/lib/schemas';
import { useLocalVad, type VadMetrics } from './useLocalVad';

export type LiveStatus =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'paused'
  | 'error';

export interface TranscriptItem {
  role: 'user' | 'assistant';
  text: string;
  ts: number;
}

interface UseGeminiLiveOptions {
  mode: SessionMode;
  topic: string;
  level: LearnerLevel;
  helpLang: HelpLang;
  pushToTalk: boolean;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToInt16(base64: string): Int16Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer);
}

export function useGeminiLive(options: UseGeminiLiveOptions) {
  const [status, setStatus] = useState<LiveStatus>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isPttPressed, setIsPttPressed] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [rmsLevel, setRmsLevel] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const sessionIdRef = useRef<string | null>(null);
  const resumeHandleRef = useRef<string | null>(null);
  const liveSessionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const playbackSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef<number>(0);
  const manualCloseRef = useRef<boolean>(false);
  const reconnectAttemptsRef = useRef<number>(0);
  const transcriptRef = useRef<TranscriptItem[]>([]);
  const aiSpeakingRef = useRef<boolean>(false);
  const pushToTalkRef = useRef<boolean>(options.pushToTalk);
  const pttPressedRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(false);

  pushToTalkRef.current = options.pushToTalk;

  const stopPlayback = useCallback(() => {
    for (const src of playbackSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    playbackSourcesRef.current.clear();
    nextPlayTimeRef.current = 0;
    aiSpeakingRef.current = false;
    setIsAiSpeaking(false);
  }, []);

  const cleanupAudio = useCallback(() => {
    stopPlayback();
    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
  }, [stopPlayback]);

  const disconnectInternal = useCallback(
    (nextStatus: LiveStatus) => {
      manualCloseRef.current = true;
      try {
        liveSessionRef.current?.close();
      } catch {
        // ignore
      }
      liveSessionRef.current = null;
      cleanupAudio();
      setRmsLevel(0);
      setStatus(nextStatus);
    },
    [cleanupAudio]
  );

  const vad = useLocalVad({
    idleTimeoutSec: 45,
    onIdleTimeout: () => {
      if (status === 'connected') {
        disconnectInternal('paused');
        setErrorMsg('Sesi dijeda otomatis karena hening selama 45 detik.');
      }
    },
  });

  const appendTranscript = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const text = chunk.trim();
    if (!text) return;
    setTranscript((prev) => {
      const next = [...prev];
      const last = next[next.length - 1];
      if (last && last.role === role && Date.now() - last.ts < 4000) {
        next[next.length - 1] = { ...last, text: `${last.text} ${text}`.trim(), ts: Date.now() };
      } else {
        next.push({ role, text, ts: Date.now() });
      }
      transcriptRef.current = next;
      try {
        sessionStorage.setItem('sp_active_transcript', JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
  }, []);

  const playPcm24k = useCallback((base64: string) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    const int16 = base64ToInt16(base64);
    const float32 = new Float32Array(int16.length);
    let sumSq = 0;
    for (let i = 0; i < int16.length; i++) {
      const v = int16[i] / 32768;
      float32[i] = v;
      sumSq += v * v;
    }
    const outRms = Math.sqrt(sumSq / Math.max(1, float32.length));
    setRmsLevel(Math.min(1, outRms * 3.5));

    const audioBuffer = ctx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(float32, 0);

    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextPlayTimeRef.current);
    src.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuffer.duration;

    aiSpeakingRef.current = true;
    setIsAiSpeaking(true);
    playbackSourcesRef.current.add(src);

    src.onended = () => {
      playbackSourcesRef.current.delete(src);
      if (playbackSourcesRef.current.size === 0) {
        // Release tail 250ms agar gema ruangan tidak langsung memicu mic
        setTimeout(() => {
          if (playbackSourcesRef.current.size === 0) {
            aiSpeakingRef.current = false;
            setIsAiSpeaking(false);
            setRmsLevel(0);
          }
        }, 250);
      }
    };
  }, []);

  const openLiveConnection = useCallback(
    async (isReconnect: boolean) => {
      setErrorMsg(null);
      setMicPermissionDenied(false);
      setStatus(isReconnect ? 'reconnecting' : 'connecting');
      manualCloseRef.current = false;

      // 1. Unlock AudioContext sinkron di dalam interaksi user (wajib iOS Safari)
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }

      // 2. Minta izin mikrofon
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch (err: any) {
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setMicPermissionDenied(true);
        }
        setErrorMsg('Izin mikrofon ditolak atau tidak tersedia.');
        setStatus('error');
        return;
      }
      mediaStreamRef.current = stream;

      // 3. Minta Ephemeral Token dari server
      if (!sessionIdRef.current || !isReconnect) {
        sessionIdRef.current = crypto.randomUUID();
      }

      const tokenRes = await fetch('/api/live/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: options.mode,
          topic: options.topic,
          level: options.level,
          helpLang: options.helpLang,
          sessionId: sessionIdRef.current,
          isReconnect,
          resumeHandle: isReconnect ? resumeHandleRef.current ?? undefined : undefined,
        }),
      });

      const tokenJson = await tokenRes.json();
      if (!tokenRes.ok) {
        cleanupAudio();
        setErrorMsg(tokenJson.error || 'Gagal memulai sesi.');
        setStatus('error');
        return;
      }

      setRemainingSec(tokenJson.maxSessionSec || 720);

      // 4. Hubungkan ke Gemini Live WebSocket memakai Ephemeral Token
      const clientAi = new GoogleGenAI({
        apiKey: tokenJson.token,
        httpOptions: { apiVersion: tokenJson.apiVersion || 'v1beta' },
      });

      const session = await clientAi.live.connect({
        model: tokenJson.model,
        callbacks: {
          onopen: () => {
            reconnectAttemptsRef.current = 0;
            setStatus('connected');
          },
          onmessage: (msg: any) => {
            if (msg?.sessionResumptionUpdate?.newHandle) {
              resumeHandleRef.current = msg.sessionResumptionUpdate.newHandle;
            }

            const sc = msg?.serverContent;
            if (!sc) return;

            if (sc.interrupted) {
              stopPlayback();
            }
            if (sc.inputTranscription?.text) {
              appendTranscript('user', sc.inputTranscription.text);
            }
            if (sc.outputTranscription?.text) {
              appendTranscript('assistant', sc.outputTranscription.text);
            }
            const parts = sc.modelTurn?.parts ?? [];
            for (const p of parts) {
              if (p.inlineData?.data) {
                playPcm24k(p.inlineData.data);
              }
            }
          },
          onerror: () => {
            setErrorMsg('Koneksi audio terganggu.');
          },
          onclose: () => {
            if (manualCloseRef.current) return;
            cleanupAudio();
            if (reconnectAttemptsRef.current < 3) {
              reconnectAttemptsRef.current += 1;
              const backoffMs = 800 * reconnectAttemptsRef.current;
              setStatus('reconnecting');
              setTimeout(() => {
                void openLiveConnection(true);
              }, backoffMs);
            } else {
              setErrorMsg('Koneksi terputus. Tekan Resume untuk menyambung ulang.');
              setStatus('paused');
            }
          },
        },
      });

      liveSessionRef.current = session;

      // Jika reconnect tanpa resumption handle, suntikkan 6 giliran terakhir sebagai cadangan
      if (isReconnect && !resumeHandleRef.current && transcriptRef.current.length > 0) {
        const recent = transcriptRef.current.slice(-6);
        const summary = recent
          .map((t) => `${t.role === 'user' ? 'Learner' : 'Tutor'}: ${t.text}`)
          .join('\n');
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `[System context: connection resumed. Continue naturally from the last exchange]\n${summary}`,
                },
              ],
            },
          ],
          turnComplete: false,
        });
      }

      // 5. Pasang AudioWorklet untuk stream PCM 16kHz
      const ctx = audioCtxRef.current;
      await ctx.audioWorklet.addModule('/audio-processor.js');
      const source = ctx.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(ctx, 'pcm16k-processor');
      workletNodeRef.current = worklet;

      worklet.port.onmessage = (event) => {
        const payload = event.data;
        if (!payload) return;

        const effectivelyMuted =
          mutedRef.current || (pushToTalkRef.current && !pttPressedRef.current);

        if (!aiSpeakingRef.current) {
          setRmsLevel(effectivelyMuted ? 0 : Math.min(1, (payload.rms || 0) * 5));
        }

        vad.pushRms(effectivelyMuted ? 0 : payload.rms || 0, aiSpeakingRef.current);

        if (payload.type === 'pcm' && !effectivelyMuted && liveSessionRef.current) {
          // Smart mic-gating saat hands-free: redam kirim audio lemah ketika AI sedang bicara
          if (!pushToTalkRef.current && aiSpeakingRef.current && (payload.rms || 0) < 0.045) {
            return;
          }
          liveSessionRef.current.sendRealtimeInput({
            audio: {
              data: arrayBufferToBase64(payload.buffer),
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        }
      };

      source.connect(worklet);
    },
    [
      appendTranscript,
      cleanupAudio,
      options.helpLang,
      options.level,
      options.mode,
      options.topic,
      playPcm24k,
      stopPlayback,
      vad,
    ]
  );

  // Countdown sisa waktu sesi saat aktif
  useEffect(() => {
    if (status !== 'connected') return;
    const timer = setInterval(() => {
      setRemainingSec((s) => {
        if (s <= 1) {
          disconnectInternal('idle');
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [status, disconnectInternal]);

  const startSession = useCallback(async () => {
    vad.reset();
    resumeHandleRef.current = null;
    transcriptRef.current = [];
    setTranscript([]);
    await openLiveConnection(false);
  }, [openLiveConnection, vad]);

  const resumeSession = useCallback(async () => {
    await openLiveConnection(true);
  }, [openLiveConnection]);

  const pauseSession = useCallback(() => {
    disconnectInternal('paused');
  }, [disconnectInternal]);

  const endSession = useCallback((): {
    sessionId: string | null;
    transcript: TranscriptItem[];
    vadMetrics: VadMetrics;
  } => {
    disconnectInternal('idle');
    return {
      sessionId: sessionIdRef.current,
      transcript: transcriptRef.current,
      vadMetrics: vad.getMetrics(),
    };
  }, [disconnectInternal, vad]);

  const toggleMute = useCallback(() => {
    setIsMuted((m) => {
      mutedRef.current = !m;
      return !m;
    });
  }, []);

  const setPttActive = useCallback((active: boolean) => {
    pttPressedRef.current = active;
    setIsPttPressed(active);
    if (!active && liveSessionRef.current) {
      liveSessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
    }
  }, []);

  return {
    status,
    errorMsg,
    micPermissionDenied,
    isMuted,
    isPttPressed,
    isAiSpeaking,
    rmsLevel,
    transcript,
    remainingSec,
    startSession,
    resumeSession,
    pauseSession,
    endSession,
    toggleMute,
    setPttActive,
    getSilenceSec: vad.getSilenceSec,
  };
}
