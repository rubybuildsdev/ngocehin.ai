'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { getCurrentUser } from '@/lib/firebase';
import type { AiPersona, HelpLang, LearnerLevel, SessionMode } from '@/lib/schemas';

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

export interface VadMetrics {
  speakingTimeSec: number;
  pauseCount: number;
  longestPauseSec: number;
}

interface UseGeminiLiveOptions {
  mode: SessionMode;
  topic: string;
  level: LearnerLevel;
  helpLang: HelpLang;
  persona?: AiPersona;
  goal?: string;
  interests?: string[];
  pushToTalk: boolean;
}

const SPEECH_THRESHOLD = 0.018;
const PAUSE_MIN_MS = 1200;
const IDLE_TIMEOUT_SEC = 120;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.byteLength; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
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
  const [transcript, setTranscript] = useState<TranscriptItem[]>([]);
  const [remainingSec, setRemainingSec] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [isUnlimited, setIsUnlimited] = useState<boolean>(false);

  const rmsRef = useRef<number>(0);
  const lastActivityTsRef = useRef<number>(Date.now());
  const statusRef = useRef<LiveStatus>('idle');
  const sessionIdRef = useRef<string | null>(null);
  const sessionCapSecRef = useRef<number>(900);
  const remainingSecRef = useRef<number>(900);
  const isUnlimitedRef = useRef<boolean>(false);
  const resumeHandleRef = useRef<string | null>(null);
  const liveSessionRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const workletLoadedRef = useRef<WeakSet<AudioContext>>(new WeakSet());
  const mediaSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const playbackSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextPlayTimeRef = useRef<number>(0);
  const playbackTailTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualCloseRef = useRef<boolean>(false);
  const connectIdRef = useRef<number>(0);
  const reconnectAttemptsRef = useRef<number>(0);
  const transcriptRef = useRef<TranscriptItem[]>([]);
  const userTranscriptNotifyRef = useRef<(() => void) | null>(null);
  const aiSpeakingRef = useRef<boolean>(false);
  const pushToTalkRef = useRef<boolean>(options.pushToTalk);
  const pttPressedRef = useRef<boolean>(false);
  const mutedRef = useRef<boolean>(false);

  const vadRef = useRef({
    lastSpeechTs: Date.now(),
    lastFrameTs: Date.now(),
    inSpeech: false,
    pauseStartTs: null as number | null,
    idleTriggered: false,
    speakingTimeSec: 0,
    pauseCount: 0,
    longestPauseSec: 0,
  });

  pushToTalkRef.current = options.pushToTalk;
  statusRef.current = status;

  const updateStatus = useCallback((next: LiveStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const syncWorkletMute = useCallback(() => {
    const effectivelyMuted =
      mutedRef.current || (pushToTalkRef.current && !pttPressedRef.current);
    workletNodeRef.current?.port.postMessage({ muted: effectivelyMuted });
  }, []);

  useEffect(() => {
    syncWorkletMute();
  }, [options.pushToTalk, syncWorkletMute]);

  const stopPlayback = useCallback(() => {
    if (playbackTailTimerRef.current) {
      clearTimeout(playbackTailTimerRef.current);
      playbackTailTimerRef.current = null;
    }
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
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    stopPlayback();
    mediaSourceRef.current?.disconnect();
    mediaSourceRef.current = null;
    if (workletNodeRef.current) {
      workletNodeRef.current.port.onmessage = null;
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
  }, [stopPlayback]);

  const disconnectInternal = useCallback(
    (nextStatus: LiveStatus) => {
      manualCloseRef.current = true;
      connectIdRef.current += 1;
      try {
        liveSessionRef.current?.close();
      } catch {
        // ignore
      }
      liveSessionRef.current = null;
      cleanupAudio();
      rmsRef.current = 0;
      updateStatus(nextStatus);
    },
    [cleanupAudio, updateStatus]
  );

  // Unmount cleanup: close live session, release mic/timers, and close AudioContext
  useEffect(() => {
    return () => {
      manualCloseRef.current = true;
      connectIdRef.current += 1;
      userTranscriptNotifyRef.current = null;
      try {
        liveSessionRef.current?.close();
      } catch {
        // ignore
      }
      liveSessionRef.current = null;
      cleanupAudio();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, [cleanupAudio]);

  const resetVad = useCallback(() => {
    const now = Date.now();
    vadRef.current = {
      lastSpeechTs: now,
      lastFrameTs: now,
      inSpeech: false,
      pauseStartTs: null,
      idleTriggered: false,
      speakingTimeSec: 0,
      pauseCount: 0,
      longestPauseSec: 0,
    };
  }, []);

  const pushVadRms = useCallback(
    (rms: number, aiSpeaking: boolean) => {
      const v = vadRef.current;
      const now = Date.now();
      const dtSec = Math.min(0.25, (now - v.lastFrameTs) / 1000);
      v.lastFrameTs = now;

      if (aiSpeaking) {
        v.lastSpeechTs = now;
        return;
      }

      if (rms >= SPEECH_THRESHOLD) {
        v.speakingTimeSec += dtSec;
        v.lastSpeechTs = now;
        v.idleTriggered = false;
        if (!v.inSpeech && v.pauseStartTs !== null) {
          const pauseSec = (now - v.pauseStartTs) / 1000;
          if (pauseSec * 1000 >= PAUSE_MIN_MS) {
            v.pauseCount += 1;
            v.longestPauseSec = Math.max(v.longestPauseSec, pauseSec);
          }
          v.pauseStartTs = null;
        }
        v.inSpeech = true;
      } else {
        if (v.inSpeech) {
          v.inSpeech = false;
          v.pauseStartTs = now;
        }
        if (
          !v.idleTriggered &&
          statusRef.current === 'connected' &&
          (now - v.lastSpeechTs) / 1000 >= IDLE_TIMEOUT_SEC
        ) {
          v.idleTriggered = true;
          disconnectInternal('paused');
          setErrorMsg('Sesi dijeda otomatis karena hening selama 45 detik.');
        }
      }
    },
    [disconnectInternal]
  );

  const getSilenceSec = useCallback((): number => {
    const v = vadRef.current;
    if (v.inSpeech) return 0;
    return Math.max(0, (Date.now() - v.lastSpeechTs) / 1000);
  }, []);

  const appendTranscript = useCallback((role: 'user' | 'assistant', chunk: string) => {
    const text = chunk.trim();
    if (!text) return;
    const now = Date.now();
    const next = [...transcriptRef.current];
    const last = next[next.length - 1];
    if (last && last.role === role && now - last.ts < 4000) {
      next[next.length - 1] = { ...last, text: `${last.text} ${text}`.trim(), ts: now };
    } else {
      next.push({ role, text, ts: now });
    }
    transcriptRef.current = next;
    setTranscript(next);
    if (role === 'user') {
      userTranscriptNotifyRef.current?.();
    }
  }, []);

  const playPcm24k = useCallback((base64: string) => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    if (playbackTailTimerRef.current) {
      clearTimeout(playbackTailTimerRef.current);
      playbackTailTimerRef.current = null;
    }

    const int16 = base64ToInt16(base64);
    const audioBuffer = ctx.createBuffer(1, int16.length, 24000);
    const channelData = audioBuffer.getChannelData(0);
    let sumSq = 0;
    for (let i = 0; i < int16.length; i++) {
      const v = int16[i] / 32768;
      channelData[i] = v;
      sumSq += v * v;
    }
    const outRms = Math.sqrt(sumSq / Math.max(1, int16.length));
    rmsRef.current = Math.min(1, outRms * 3.5);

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
        playbackTailTimerRef.current = setTimeout(() => {
          playbackTailTimerRef.current = null;
          if (playbackSourcesRef.current.size === 0) {
            aiSpeakingRef.current = false;
            setIsAiSpeaking(false);
            rmsRef.current = 0;
            lastActivityTsRef.current = Date.now();
          }
        }, 250);
      }
    };
  }, []);

  const openLiveConnection = useCallback(
    async (isReconnect: boolean) => {
      const connectId = ++connectIdRef.current;
      const aborted = () => manualCloseRef.current || connectIdRef.current !== connectId;

      setErrorMsg(null);
      setMicPermissionDenied(false);
      updateStatus(isReconnect ? 'reconnecting' : 'connecting');
      manualCloseRef.current = false;

      // 1. Unlock AudioContext sinkron di dalam interaksi user (wajib iOS Safari)
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        audioCtxRef.current = new AudioCtx();
      }
      if (audioCtxRef.current.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      if (aborted()) return;

      // 2. Minta izin mikrofon
      let stream: MediaStream;
      try {
        // Matikan AEC/NS/AGC bawaan agar Android tidak memaksa mode VoIP/Call (MODE_IN_COMMUNICATION)
        // sehingga output tetap memakai audio media biasa & tombol volume HP berfungsi normal.
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
            channelCount: 1,
          },
        });
      } catch (err: any) {
        if (aborted()) return;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          setMicPermissionDenied(true);
        }
        setErrorMsg('Izin mikrofon ditolak atau tidak tersedia.');
        updateStatus('error');
        return;
      }
      if (aborted()) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      // 3. Minta Ephemeral Token & hubungkan ke Gemini Live WebSocket
      if (!sessionIdRef.current || !isReconnect) {
        sessionIdRef.current = crypto.randomUUID();
      }

      try {
        const idToken = await getCurrentUser()?.getIdToken().catch(() => null);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (idToken) headers.Authorization = `Bearer ${idToken}`;

        const tokenRes = await fetch('/api/live/token', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            mode: options.mode,
            topic: options.topic,
            level: options.level,
            helpLang: options.helpLang,
            persona: options.persona ?? 'baik',
            goal: options.goal,
            interests: options.interests,
            sessionId: sessionIdRef.current,
            isReconnect,
            resumeHandle: isReconnect ? resumeHandleRef.current ?? undefined : undefined,
          }),
        });

        const tokenJson = await tokenRes.json().catch(() => ({}));
        if (aborted()) {
          cleanupAudio();
          return;
        }
        if (!tokenRes.ok) {
          cleanupAudio();
          setErrorMsg(tokenJson.error || 'Gagal memulai sesi.');
          updateStatus('error');
          return;
        }

        const initialCap = Number(tokenJson.maxSessionSec || (options.mode === 'classic_chat' ? 900 : 180));
        const unlimited = Boolean(tokenJson.unlimited);
        isUnlimitedRef.current = unlimited;
        setIsUnlimited(unlimited);
        if (!isReconnect) {
          sessionCapSecRef.current = initialCap;
        }
        remainingSecRef.current = initialCap;
        setRemainingSec(initialCap);

        const clientAi = new GoogleGenAI({
          apiKey: tokenJson.token,
          httpOptions: { apiVersion: tokenJson.apiVersion || 'v1beta' },
        });

        const session = await clientAi.live.connect({
          model: tokenJson.model,
          callbacks: {
            onopen: () => {
              reconnectAttemptsRef.current = 0;
              lastActivityTsRef.current = Date.now();
              updateStatus('connected');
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
                updateStatus('reconnecting');
                reconnectTimerRef.current = setTimeout(() => {
                  reconnectTimerRef.current = null;
                  void openLiveConnection(true);
                }, backoffMs);
              } else {
                setErrorMsg('Koneksi terputus. Tekan Resume untuk menyambung ulang.');
                updateStatus('paused');
              }
            },
          },
        });

        if (aborted()) {
          try {
            session.close();
          } catch {
            // ignore
          }
          cleanupAudio();
          return;
        }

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

        // Jika sesi baru classic_chat atau roleplay_express, minta AI menyapa duluan sesuai persona/skenario
        if (!isReconnect && (options.mode === 'classic_chat' || options.mode === 'roleplay_express')) {
          const opener =
            options.mode === 'roleplay_express'
              ? `[SYSTEM EVENT: Roleplay call connected. Act in character for "${options.topic}" and speak the opening line immediately in 1-2 short natural sentences.]`
              : `[SYSTEM EVENT: Call connected. Stay strictly in your ${options.persona ?? 'baik'} persona. Speak first immediately: greet the learner in character and ask an engaging opening question about "${options.topic}".]`;
          try {
            session.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: opener,
                    },
                  ],
                },
              ],
              turnComplete: true,
            });
          } catch {
            // ignore if socket closed immediately
          }
        }

        // 4. Pasang AudioWorklet untuk stream PCM 16kHz (load module 1x per AudioContext)
        const ctx = audioCtxRef.current;
        if (!workletLoadedRef.current.has(ctx)) {
          await ctx.audioWorklet.addModule('/audio-processor.js');
          workletLoadedRef.current.add(ctx);
        }
        if (aborted()) {
          try {
            session.close();
          } catch {
            // ignore
          }
          liveSessionRef.current = null;
          cleanupAudio();
          return;
        }

        const source = ctx.createMediaStreamSource(stream);
        const worklet = new AudioWorkletNode(ctx, 'pcm16k-processor');
        mediaSourceRef.current = source;
        workletNodeRef.current = worklet;

        worklet.port.onmessage = (event) => {
          const payload = event.data;
          if (!payload) return;

          if (payload.type === 'rms') {
            if (!aiSpeakingRef.current) rmsRef.current = 0;
            return;
          }

          if (payload.type !== 'audio') return;

          const effectivelyMuted =
            mutedRef.current || (pushToTalkRef.current && !pttPressedRef.current);

          if (!aiSpeakingRef.current) {
            rmsRef.current = effectivelyMuted ? 0 : Math.min(1, (payload.rms || 0) * 5);
            if (!effectivelyMuted && (payload.rms || 0) > 0.025) {
              lastActivityTsRef.current = Date.now();
            }
          }

          pushVadRms(effectivelyMuted ? 0 : payload.rms || 0, aiSpeakingRef.current);

          if (!effectivelyMuted && liveSessionRef.current && payload.pcm) {
            // Half-duplex gate: tahan kiriman mic selama AI bicara (+250ms tail) karena hardware AEC dimatikan
            if (!pushToTalkRef.current && aiSpeakingRef.current) {
              return;
            }
            liveSessionRef.current.sendRealtimeInput({
              audio: {
                data: arrayBufferToBase64(payload.pcm),
                mimeType: 'audio/pcm;rate=16000',
              },
            });
          }
        };

        source.connect(worklet);
        syncWorkletMute();
      } catch {
        try {
          liveSessionRef.current?.close();
        } catch {
          // ignore
        }
        liveSessionRef.current = null;
        cleanupAudio();
        setErrorMsg('Gagal menghubungkan ke server suara. Coba lagi.');
        updateStatus('error');
      }
    },
    [
      appendTranscript,
      cleanupAudio,
      options.helpLang,
      options.persona,
      options.goal,
      options.interests,
      options.level,
      options.mode,
      options.topic,
      playPcm24k,
      pushVadRms,
      stopPlayback,
      syncWorkletMute,
      updateStatus,
    ]
  );

  const settleQuotaUsage = useCallback(async () => {
    const sid = sessionIdRef.current;
    if (!sid) return;
    const usedSec = Math.max(0, sessionCapSecRef.current - remainingSecRef.current);
    try {
      const idToken = await getCurrentUser()?.getIdToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      await fetch('/api/live/quota', {
        method: 'POST',
        headers,
        keepalive: true,
        body: JSON.stringify({ sessionId: sid, usedSec }),
      });
      window.dispatchEvent(new CustomEvent('ngocehin:quota-updated'));
    } catch {
      // ignore settle network error
    }
  }, []);

  // Countdown sisa waktu sesi (atau hitung maju jika Unlimited) + auto-settle setiap 30 detik
  useEffect(() => {
    if (status !== 'connected') return;
    let tickCount = 0;
    const timer = setInterval(() => {
      tickCount += 1;
      setElapsedSec((e) => e + 1);
      if (!isUnlimitedRef.current) {
        setRemainingSec((s) => {
          const next = s > 1 ? s - 1 : 0;
          remainingSecRef.current = next;
          return next;
        });
      }
      if (tickCount % 30 === 0) {
        void settleQuotaUsage();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [status, settleQuotaUsage]);

  // Tegur / tanya lagi jika user diam selama 60 detik di mode classic_chat
  useEffect(() => {
    if (status !== 'connected' || options.mode !== 'classic_chat') return;
    const nudgeTimer = setInterval(() => {
      if (aiSpeakingRef.current) return;
      if (Date.now() - lastActivityTsRef.current < 60_000) return;
      const session = liveSessionRef.current;
      if (!session) return;
      lastActivityTsRef.current = Date.now();
      try {
        session.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: `[SYSTEM EVENT: The learner has been silent for 60 seconds. Stay strictly in your ${options.persona ?? 'baik'} persona, react to the silence in character, and ask them again to respond.]`,
                },
              ],
            },
          ],
          turnComplete: true,
        });
      } catch {
        // ignore send errors on closing socket
      }
    }, 2000);
    return () => clearInterval(nudgeTimer);
  }, [status, options.mode, options.persona]);

  useEffect(() => {
    if (status === 'connected' && !isUnlimited && remainingSec === 0) {
      void settleQuotaUsage();
      disconnectInternal('idle');
    }
  }, [status, isUnlimited, remainingSec, disconnectInternal, settleQuotaUsage]);

  const startSession = useCallback(async () => {
    resetVad();
    resumeHandleRef.current = null;
    transcriptRef.current = [];
    setTranscript([]);
    setElapsedSec(0);
    await openLiveConnection(false);
  }, [openLiveConnection, resetVad]);

  const resumeSession = useCallback(async () => {
    await openLiveConnection(true);
  }, [openLiveConnection]);

  const pauseSession = useCallback(() => {
    void settleQuotaUsage();
    disconnectInternal('paused');
  }, [disconnectInternal, settleQuotaUsage]);

  const buildSessionSummary = useCallback((): {
    sessionId: string | null;
    transcript: TranscriptItem[];
    vadMetrics: VadMetrics;
  } => {
    const v = vadRef.current;
    return {
      sessionId: sessionIdRef.current,
      transcript: [...transcriptRef.current],
      vadMetrics: {
        speakingTimeSec: Number(v.speakingTimeSec.toFixed(1)),
        pauseCount: v.pauseCount,
        longestPauseSec: Number(v.longestPauseSec.toFixed(1)),
      },
    };
  }, []);

  const endSession = useCallback((): {
    sessionId: string | null;
    transcript: TranscriptItem[];
    vadMetrics: VadMetrics;
  } => {
    void settleQuotaUsage();
    disconnectInternal('idle');
    return buildSessionSummary();
  }, [buildSessionSummary, disconnectInternal, settleQuotaUsage]);

  const flushAndEndSession = useCallback(
    async (
      waitMs = 900
    ): Promise<{
      sessionId: string | null;
      transcript: TranscriptItem[];
      vadMetrics: VadMetrics;
    }> => {
      cleanupAudio();
      rmsRef.current = 0;

      const session = liveSessionRef.current;
      if (session) {
        manualCloseRef.current = true;
        try {
          session.sendRealtimeInput({ audioStreamEnd: true });
        } catch {
          // ignore
        }

        await new Promise<void>((resolve) => {
          let settled = false;
          let settleTimer: ReturnType<typeof setTimeout> | null = null;

          const done = () => {
            if (settled) return;
            settled = true;
            if (settleTimer) clearTimeout(settleTimer);
            clearTimeout(maxTimer);
            userTranscriptNotifyRef.current = null;
            resolve();
          };

          const maxTimer = setTimeout(done, waitMs);
          userTranscriptNotifyRef.current = () => {
            if (settleTimer) clearTimeout(settleTimer);
            settleTimer = setTimeout(done, 300);
          };
        });
      }

      disconnectInternal('idle');
      return buildSessionSummary();
    },
    [buildSessionSummary, cleanupAudio, disconnectInternal]
  );

  const toggleMute = useCallback(() => {
    setIsMuted((m) => {
      mutedRef.current = !m;
      syncWorkletMute();
      return !m;
    });
  }, [syncWorkletMute]);

  const setPttActive = useCallback(
    (active: boolean) => {
      pttPressedRef.current = active;
      setIsPttPressed(active);
      syncWorkletMute();
      if (!active && liveSessionRef.current) {
        liveSessionRef.current.sendRealtimeInput({ audioStreamEnd: true });
      }
    },
    [syncWorkletMute]
  );

  return {
    status,
    errorMsg,
    micPermissionDenied,
    isMuted,
    isPttPressed,
    isAiSpeaking,
    rmsRef,
    transcript,
    remainingSec,
    elapsedSec,
    isUnlimited,
    startSession,
    resumeSession,
    pauseSession,
    endSession,
    flushAndEndSession,
    toggleMute,
    setPttActive,
    getSilenceSec,
  };
}
