'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { FADE_UP } from '@/lib/motion';
import {
  ArrowLeft,
  Flame,
  Loader2,
  Mic,
  RefreshCw,
  Shuffle,
  Skull,
  Square,
  Timer,
  Trophy,
} from 'lucide-react';
import { evaluateAndSaveSession, getUserPrefs } from '@/lib/db';
import { countWords, type AiPersona, type HelpLang, type LearnerLevel } from '@/lib/schemas';
import { useGeminiLive } from '@/hooks/useGeminiLive';
import { useWakeLock } from '@/hooks/useWakeLock';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { PermissionGuide } from '@/components/audio/PermissionGuide';

export type ArcadeMode = 'speaking_challenge' | 'speak_or_die';

const ARCADE_TOPICS = [
  'Your favorite street food',
  'If you had 1 million dollars today',
  'A movie you could watch 10 times',
  'Your dream weekend getaway',
  'One skill you want to master this year',
  'Morning person or night owl?',
  'The best advice someone ever gave you',
  'Life without smartphones for a week',
  'Your favorite childhood memory',
  'Coffee, tea, or something else?',
  'A place in Indonesia everyone must visit',
  'What makes a great friend?',
];

const GAME_DURATION_SEC = 60;
const SILENCE_LIMIT_SEC = 3.0;
const GRACE_PERIOD_MS = 2600;

export function ArcadeGameSession({
  mode,
  onExit,
}: {
  mode: ArcadeMode;
  onExit: () => void;
}) {
  const router = useRouter();
  const [topic, setTopic] = useState<string>(ARCADE_TOPICS[0]);
  const [spinning, setSpinning] = useState(false);
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [persona, setPersona] = useState<AiPersona>('baik');
  const [goal, setGoal] = useState<string>('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);

  const [countdown, setCountdown] = useState<number>(GAME_DURATION_SEC);
  const [silenceSec, setSilenceSec] = useState<number>(0);
  const [gameResult, setGameResult] = useState<'none' | 'survived' | 'died'>('none');
  const [flushing, setFlushing] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [tooShortMsg, setTooShortMsg] = useState<string | null>(null);

  const startedAtRef = useRef<number>(0);
  const finishedRef = useRef<boolean>(false);
  const spinIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcriptBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    void getUserPrefs().then((p) => {
      setLevel(p.level);
      setHelpLang(p.helpLang);
      setPersona(p.persona || 'baik');
      setGoal(p.goal || 'Ngobrol Santai');
      setInterests(p.interests || []);
    });
  }, []);

  const live = useGeminiLive({
    mode,
    topic,
    level,
    helpLang,
    persona,
    goal,
    interests,
    pushToTalk: false,
  });

  useWakeLock(live.status === 'connected', () => {
    live.pauseSession();
  });

  const endSessionRef = useRef(live.endSession);
  endSessionRef.current = live.endSession;

  const flushAndEndSessionRef = useRef(live.flushAndEndSession);
  flushAndEndSessionRef.current = live.flushAndEndSession;

  const getSilenceSecRef = useRef(live.getSilenceSec);
  getSilenceSecRef.current = live.getSilenceSec;

  // Cleanup mic, websocket & topic spin timer on unmount
  useEffect(() => {
    return () => {
      if (spinIntervalRef.current) {
        clearInterval(spinIntervalRef.current);
        spinIntervalRef.current = null;
      }
      if (!finishedRef.current) {
        endSessionRef.current();
      }
    };
  }, []);

  function spinTopic() {
    if (spinning || live.status === 'connected' || live.status === 'connecting') return;
    setSpinning(true);
    let ticks = 0;
    spinIntervalRef.current = setInterval(() => {
      const next = ARCADE_TOPICS[Math.floor(Math.random() * ARCADE_TOPICS.length)];
      setTopic(next);
      ticks += 1;
      if (ticks >= 8 && spinIntervalRef.current) {
        clearInterval(spinIntervalRef.current);
        spinIntervalRef.current = null;
        setSpinning(false);
      }
    }, 60);
  }

  const finishGame = useCallback(
    async (outcome: 'survived' | 'died') => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setGameResult(outcome);
      setFlushing(true);

      let ended;
      try {
        ended = await flushAndEndSessionRef.current();
      } finally {
        setFlushing(false);
      }

      const durationSec = Math.max(
        1,
        Math.round((Date.now() - (startedAtRef.current || Date.now())) / 1000)
      );

      const userWords = countWords(ended.transcript.filter((t) => t.role === 'user'));

      if (!ended.sessionId || userWords < 15) {
        setTooShortMsg(
          `Kamu mengucapkan ${userWords} kata. Minimal 15 kata diperlukan untuk skor evaluasi.`
        );
        return;
      }

      setEvaluating(true);
      try {
        const result = await evaluateAndSaveSession({
          sessionId: ended.sessionId ?? undefined,
          mode,
          topic,
          durationSec,
          vadMetrics: ended.vadMetrics,
          transcript: ended.transcript,
        });
        router.push(`/results/${result.sessionId}`);
      } finally {
        setEvaluating(false);
      }
    },
    [mode, router, topic]
  );

  const finishGameRef = useRef(finishGame);
  finishGameRef.current = finishGame;

  // 60-second countdown timer (depends ONLY on live.status so it never resets mid-game)
  useEffect(() => {
    if (live.status !== 'connected') return;
    startedAtRef.current = Date.now();
    finishedRef.current = false;
    setCountdown(GAME_DURATION_SEC);
    setSilenceSec(0);
    setGameResult('none');
    setTooShortMsg(null);

    const timer = setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => clearInterval(timer);
  }, [live.status]);

  // Trigger clean completion outside state updater when countdown hits 0
  useEffect(() => {
    if (live.status === 'connected' && countdown === 0 && !finishedRef.current) {
      void finishGameRef.current('survived');
    }
  }, [countdown, live.status]);

  // Real-time 3s silence detector for Speak or Die (stable interval)
  useEffect(() => {
    if (mode !== 'speak_or_die' || live.status !== 'connected') return;

    const poll = setInterval(() => {
      if (finishedRef.current) return;
      if (Date.now() - startedAtRef.current < GRACE_PERIOD_MS) {
        setSilenceSec(0);
        return;
      }
      const s = getSilenceSecRef.current();
      setSilenceSec(s);
      if (s >= SILENCE_LIMIT_SEC) {
        clearInterval(poll);
        void finishGameRef.current('died');
      }
    }, 100);

    return () => clearInterval(poll);
  }, [mode, live.status]);

  async function handleStart() {
    setGameResult('none');
    setTooShortMsg(null);
    finishedRef.current = false;
    await live.startSession();
  }

  const isSpeakOrDie = mode === 'speak_or_die';
  const isPanic = isSpeakOrDie && live.status === 'connected' && silenceSec >= 1.3;
  const mascotState =
    isPanic
      ? 'panic'
      : live.status === 'connecting' || live.status === 'reconnecting'
        ? 'connecting'
        : live.status === 'paused'
          ? 'paused'
          : live.status === 'connected'
            ? live.isAiSpeaking
              ? 'speaking'
              : 'listening'
            : 'idle';

  const userTurns = live.transcript.filter((t) => t.role === 'user');
  const userWordCount = countWords(userTurns);
  const fullUserTranscript = userTurns.map((t) => t.text).join(' ');

  // Auto-scroll live transcript preview to bottom as words arrive
  useEffect(() => {
    const el = transcriptBoxRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [fullUserTranscript]);

  return (
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col justify-between pb-24 pt-2">
      <div className="flex flex-col gap-3">
        {/* Header Arcade */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              if (live.status === 'connected' || live.status === 'paused') live.endSession();
              onExit();
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-bold text-[#0F172A] shadow-xs"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Arcade
          </button>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide ${
              isSpeakOrDie
                ? 'border border-rose-200 bg-rose-50 text-rose-700'
                : 'bg-[#E0F2FE] text-[#0369A1]'
            }`}
          >
            {isSpeakOrDie ? <Flame className="h-3.5 w-3.5" /> : <Timer className="h-3.5 w-3.5" />}
            {isSpeakOrDie ? 'Speak or Die' : 'Tantangan 60 Detik'}
          </span>
        </div>

        {/* Kartu Arena Light */}
        <div
          className={`rounded-3xl border p-5 text-center text-[#0F172A] shadow-sm transition-colors duration-200 ${
            isPanic ? 'border-rose-300 bg-rose-50/70' : 'border-[#E2E8F0] bg-white'
          }`}
        >
          {/* Timer & Word Counter */}
          <div className="flex items-center justify-between text-xs font-bold">
            <span
              className={`rounded-full px-3 py-1 ${
                isSpeakOrDie
                  ? 'border border-rose-200 bg-rose-50 text-rose-700'
                  : 'bg-[#E0F2FE] text-[#0369A1]'
              }`}
            >
              {userWordCount} kata
            </span>
            <span
              className={`tabular-nums text-lg font-extrabold ${
                countdown <= 10 ? 'text-rose-600' : 'text-[#0F172A]'
              }`}
            >
              0:{countdown.toString().padStart(2, '0')}
            </span>
          </div>

          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                countdown <= 10
                  ? 'bg-amber-500'
                  : isSpeakOrDie
                    ? 'bg-rose-500'
                    : 'bg-[#0284C7]'
              }`}
              style={{ width: `${(countdown / GAME_DURATION_SEC) * 100}%` }}
            />
          </div>

          {/* Kartu Topik + Tombol Acak */}
          <div className="mt-4 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#0284C7]">
              Topik 60 Detik
            </p>
            <p className="mt-1 text-base font-extrabold leading-snug text-[#0F172A]">{topic}</p>
            {live.status === 'idle' && (
              <button
                type="button"
                onClick={spinTopic}
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-bold text-[#0369A1] shadow-xs hover:bg-[#F0F9FF] active:scale-95 transition"
              >
                <Shuffle className={`h-3.5 w-3.5 ${spinning ? 'animate-spin' : ''}`} />
                Acak Topik
              </button>
            )}
          </div>

          {/* Maskot Arena */}
          <LiveMascot state={mascotState} rmsRef={live.rmsRef} />

          {/* Status & Silence Meter (Speak or Die) */}
          {isSpeakOrDie && live.status === 'connected' && (
            <div
              className={`mb-3 rounded-2xl border px-3.5 py-2.5 ${
                isPanic ? 'border-rose-200 bg-white' : 'border-[#E2E8F0] bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between text-xs font-bold">
                <span className={isPanic ? 'text-rose-600 animate-pulse' : 'text-slate-600'}>
                  {silenceSec >= 2.2
                    ? 'HAMPIR MATI! NGOMONG!'
                    : silenceSec >= 1.3
                      ? 'Ayo terus bicara!'
                      : 'Batas jeda diam'}
                </span>
                <span className="tabular-nums text-[#0F172A]">
                  {silenceSec.toFixed(1)}s / {SILENCE_LIMIT_SEC.toFixed(1)}s
                </span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-100 ${
                    silenceSec >= 2.2
                      ? 'bg-rose-500'
                      : silenceSec >= 1.3
                        ? 'bg-amber-500'
                        : 'bg-emerald-500'
                  }`}
                  style={{ width: `${Math.min(100, (silenceSec / SILENCE_LIMIT_SEC) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Live Transcript Preview saat bermain */}
          <AnimatePresence>
            {(live.status === 'connected' || flushing) && (
              <motion.div
                key="arcade-live-transcript"
                {...FADE_UP}
                className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5 text-left"
              >
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Transkrip Langsung
                  </span>
                  {flushing && <span className="text-[#0284C7]">Menyimpan...</span>}
                </div>
                <div
                  ref={transcriptBoxRef}
                  className="max-h-24 min-h-[2.75rem] overflow-y-auto text-xs leading-relaxed text-slate-700"
                >
                  {fullUserTranscript || (
                    <span className="text-slate-400">
                      Mulai bicara dalam bahasa Inggris sekarang...
                    </span>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Hasil jika Game Over / Terlalu Singkat */}
          <AnimatePresence>
            {gameResult !== 'none' && !flushing && !evaluating && tooShortMsg && (
              <motion.div
                key="arcade-game-result"
                {...FADE_UP}
                className="mt-2 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center"
              >
                <span className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white shadow-xs">
                  {gameResult === 'died' ? (
                    <Skull className="h-5 w-5 text-rose-500" />
                  ) : (
                    <Trophy className="h-5 w-5 text-amber-500" />
                  )}
                </span>
                <p className="mt-2 text-base font-extrabold text-[#0F172A]">
                  {gameResult === 'died' ? 'Game Over! Diam > 3 detik' : 'Waktu Habis!'}
                </p>
                <p className="mt-1 text-xs text-slate-600">{tooShortMsg}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {live.micPermissionDenied && <PermissionGuide onRetry={() => void handleStart()} />}
        <AnimatePresence>
          {live.errorMsg && !live.micPermissionDenied && (
            <motion.div
              key="arcade-error-banner"
              {...FADE_UP}
              className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              {live.errorMsg}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Action */}
      <div className="mt-4">
        {flushing || evaluating ? (
          <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-sm font-bold text-white shadow-sm">
            <Loader2 className="h-4 w-4 animate-spin" />
            {flushing ? 'Menyimpan transkrip...' : 'Menilai Sesi Arcade...'}
          </div>
        ) : live.status === 'connected' ? (
          <button
            type="button"
            onClick={() => void finishGame('survived')}
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-rose-600 py-4 text-sm font-extrabold text-white shadow-md hover:bg-rose-700 active:scale-[0.98] transition"
          >
            <Square className="h-4 w-4 fill-current" />
            Akhiri &amp; Nilai Sekarang
          </button>
        ) : live.status === 'paused' ? (
          <div className="flex w-full gap-2.5">
            <button
              type="button"
              onClick={() => void live.resumeSession()}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-sm font-bold text-white shadow-md hover:bg-[#0369A1]"
            >
              <RefreshCw className="h-4 w-4" />
              Lanjutkan
            </button>
            <button
              type="button"
              onClick={() => void finishGame('survived')}
              className="rounded-2xl border border-[#E2E8F0] bg-white px-5 py-4 text-sm font-bold text-[#0F172A] shadow-xs"
            >
              Selesai &amp; Nilai
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={live.status === 'connecting'}
            onClick={() => void handleStart()}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-base font-extrabold text-white shadow-md active:scale-[0.98] transition disabled:opacity-60 ${
              isSpeakOrDie ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#0284C7] hover:bg-[#0369A1]'
            }`}
          >
            {live.status === 'connecting' ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Menghubungkan...
              </>
            ) : (
              <>
                {gameResult !== 'none' ? (
                  <RefreshCw className="h-5 w-5" />
                ) : (
                  <Mic className="h-5 w-5" />
                )}
                {gameResult !== 'none'
                  ? 'Coba Lagi'
                  : isSpeakOrDie
                    ? 'Mulai Speak or Die'
                    : 'Mulai Tantangan 60 Detik'}
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
