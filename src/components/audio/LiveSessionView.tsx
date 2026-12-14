'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { RELAXED_SPRING, TAB_TRANSITION } from '@/lib/motion';
import {
  Mic,
  MicOff,
  PhoneOff,
  Captions,
  Hand,
  RefreshCw,
  Loader2,
  MessageSquareText,
  Check,
  Plus,
  User as UserIcon,
  X,
  Flame,
  Dices,
  ChevronRight,
  Sparkles,
  Briefcase,
  Film,
  Cpu,
  Plane,
  MessageCircle,
} from 'lucide-react';
import { type HelpLang, type LearnerLevel } from '@/lib/schemas';
import { db, evaluateAndSaveSession, getUserPrefs } from '@/lib/db';
import { computeStreak, computeTodayMinutes } from '@/lib/analytics';
import { subscribeAuthState } from '@/lib/firebase';
import { useGeminiLive } from '@/hooks/useGeminiLive';
import { useWakeLock } from '@/hooks/useWakeLock';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { PermissionGuide } from './PermissionGuide';
import { TranscriptBubble } from './TranscriptBubble';

const IN_APP_REGEX = /(FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|BytedanceWebview|wv\))/i;

const GOAL_TOPIC_MAP: Record<string, string> = {
  'Kerja & Wawancara': 'Interview & Kerja',
  'Persiapan IELTS': 'IELTS Speaking',
  Traveling: 'Traveling',
};

const FALLBACK_TOPICS = ['Daily Life', 'Hobi & Hiburan', 'Rencana Akhir Pekan'];

function buildTopicOptions(goal: string, interests: string[]) {
  const items: Array<{ value: string; label: string }> = [
    { value: 'Free Talk', label: 'Ngobrol Bebas' },
  ];
  const seen = new Set<string>(['free talk', 'ngobrol bebas']);

  const addUnique = (val: string) => {
    const clean = val.trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push({ value: clean, label: clean });
  };

  const goalTopic = GOAL_TOPIC_MAP[goal];
  if (goalTopic) addUnique(goalTopic);

  const interestList = interests.filter(Boolean).slice(0, 4);
  if (interestList.length > 0) {
    interestList.forEach(addUnique);
  } else {
    FALLBACK_TOPICS.forEach(addUnique);
  }

  return items;
}

function getTopicMeta(value: string) {
  const lower = value.toLowerCase();
  if (lower === 'free talk' || lower === 'ngobrol bebas') {
    return {
      label: 'Ngobrol Bebas',
      vibe: 'Cerita apa aja yang lagi ada di pikiranmu hari ini',
      Icon: MessageCircle,
    };
  }
  if (lower.includes('interview') || lower.includes('kerja')) {
    return {
      label: value,
      vibe: 'Latihan jawab pertanyaan kerja dengan percaya diri',
      Icon: Briefcase,
    };
  }
  if (lower.includes('film') || lower.includes('serial') || lower.includes('hiburan')) {
    return {
      label: value,
      vibe: 'Bahas film, serial, atau tontonan favoritmu',
      Icon: Film,
    };
  }
  if (lower.includes('tekno') || lower.includes('tech') || lower.includes('ai')) {
    return {
      label: value,
      vibe: 'Ngobrol soal gadget, tren digital, dan teknologi',
      Icon: Cpu,
    };
  }
  if (lower.includes('travel') || lower.includes('jalan')) {
    return {
      label: value,
      vibe: 'Simulasi ngobrol saat liburan atau di bandara',
      Icon: Plane,
    };
  }
  return {
    label: value,
    vibe: 'Obrolan santai sesuai topik pilihanmu',
    Icon: Sparkles,
  };
}

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function LiveSessionView() {
  const router = useRouter();
  const [env, setEnv] = useState({ checked: false, isInAppBrowser: false, isIOS: false });
  const [copiedLink, setCopiedLink] = useState(false);

  const [topic, setTopic] = useState<string>('Free Talk');
  const [showCustomTopic, setShowCustomTopic] = useState(false);
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [goal, setGoal] = useState<string>('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);

  const [showCaptions, setShowCaptions] = useState(true);
  const [showHistorySheet, setShowHistorySheet] = useState(false);
  const [showTopicSheet, setShowTopicSheet] = useState(false);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [minTurnsWarning, setMinTurnsWarning] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [streakDays, setStreakDays] = useState(0);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [dailyTargetMin, setDailyTargetMin] = useState(10);
  const [diceSpin, setDiceSpin] = useState(0);
  const sessionStartTsRef = useRef<number>(0);

  const topicOptions = useMemo(() => buildTopicOptions(goal, interests), [goal, interests]);
  const isCustomTopicActive = !topicOptions.some((opt) => opt.value === topic);
  const currentTopicMeta = useMemo(() => getTopicMeta(topic), [topic]);

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInAppBrowser = IN_APP_REGEX.test(ua);
    setEnv({ checked: true, isInAppBrowser, isIOS });
    if (isIOS) setPushToTalk(true);
  }, []);

  useEffect(() => {
    void getUserPrefs().then((p) => {
      setLevel(p.level);
      setHelpLang(p.helpLang);
      setGoal(p.goal || 'Ngobrol Santai');
      setInterests(p.interests || []);
      setDailyTargetMin(p.dailyTargetMin || 10);
    });
    void db.speaking_sessions.toArray().then((list) => {
      setStreakDays(computeStreak(list).currentStreak);
      setTodayMinutes(computeTodayMinutes(list));
    });
    return subscribeAuthState(setUser);
  }, []);

  const live = useGeminiLive({
    mode: 'classic_chat',
    topic,
    level,
    helpLang,
    goal,
    interests,
    pushToTalk,
  });

  useWakeLock(live.status === 'connected', () => {
    live.pauseSession();
  });

  const userTurnCount = live.transcript.filter((t) => t.role === 'user').length;

  useEffect(() => {
    if (userTurnCount >= 2 && minTurnsWarning) {
      setMinTurnsWarning(false);
    }
  }, [userTurnCount, minTurnsWarning]);

  async function handleStart() {
    setMinTurnsWarning(false);
    sessionStartTsRef.current = Date.now();
    await live.startSession();
  }

  async function handleEndAndEvaluate() {
    if (userTurnCount < 2) {
      setMinTurnsWarning(true);
      return;
    }

    setMinTurnsWarning(false);
    setShowHistorySheet(false);
    const ended = live.endSession();
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - (sessionStartTsRef.current || Date.now())) / 1000)
    );

    setEvaluating(true);
    try {
      const result = await evaluateAndSaveSession({
        sessionId: ended.sessionId ?? undefined,
        mode: 'classic_chat',
        topic,
        durationSec,
        vadMetrics: ended.vadMetrics,
        transcript: ended.transcript,
      });
      router.push(`/results/${result.sessionId}`);
    } finally {
      setEvaluating(false);
    }
  }

  function handleCopyLink() {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  function handleApplyCustomTopic(e: React.FormEvent) {
    e.preventDefault();
    const clean = customTopicInput.trim().slice(0, 60);
    if (!clean) return;
    setTopic(clean);
    setCustomTopicInput('');
    setShowCustomTopic(false);
    setShowTopicSheet(false);
  }

  function handleShuffleTopic() {
    setDiceSpin((s) => s + 180);
    const pool = topicOptions.filter((opt) => opt.value !== topic);
    if (pool.length === 0) return;
    const next = pool[Math.floor(Math.random() * pool.length)];
    setTopic(next.value);
  }

  // Sinkronkan status sesi ke tombol Mic tengah di bottom nav
  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('ngocehin:session-state', {
        detail: { status: live.status, evaluating },
      })
    );
  }, [live.status, evaluating]);

  // Dengarkan aksi dari tombol Mic tengah di bottom nav
  useEffect(() => {
    const onMicAction = () => {
      if (evaluating || live.status === 'connecting') return;
      if (live.status === 'idle' || live.status === 'error') {
        void handleStart();
      } else if (live.status === 'paused') {
        void live.resumeSession();
      } else if (live.status === 'connected' || live.status === 'reconnecting') {
        void handleEndAndEvaluate();
      }
    };
    window.addEventListener('ngocehin:mic-action', onMicAction);
    return () => window.removeEventListener('ngocehin:mic-action', onMicAction);
  });

  // Auto-start jika user menekan tombol Mic tengah dari tab lain
  useEffect(() => {
    try {
      if (sessionStorage.getItem('ngocehin_autostart') === '1') {
        sessionStorage.removeItem('ngocehin_autostart');
        if (live.status === 'idle' && !evaluating) {
          void handleStart();
        }
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (env.checked && env.isInAppBrowser) {
    return (
      <div className="mx-auto mt-10 max-w-sm rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-sm">
        <h2 className="text-lg font-bold text-[#0F172A]">Buka di Chrome atau Safari</h2>
        <p className="mt-2 text-sm text-slate-600">
          Browser bawaan aplikasi (WhatsApp/Instagram/TikTok) sering memblokir mikrofon. Salin
          tautan ini lalu buka langsung di Chrome atau Safari.
        </p>
        <button
          type="button"
          onClick={handleCopyLink}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] px-4 py-3 text-sm font-semibold text-white active:scale-[0.98] transition"
        >
          {copiedLink && <Check className="h-4 w-4" />}
          {copiedLink ? 'Tersalin!' : 'Salin Link'}
        </button>
      </div>
    );
  }

  const isSessionActive = live.status === 'connected' || live.status === 'reconnecting';

  let lastUserIdx = -1;
  let lastAssistantIdx = -1;
  for (let i = live.transcript.length - 1; i >= 0; i--) {
    if (lastUserIdx === -1 && live.transcript[i].role === 'user') lastUserIdx = i;
    if (lastAssistantIdx === -1 && live.transcript[i].role === 'assistant') lastAssistantIdx = i;
    if (lastUserIdx !== -1 && lastAssistantIdx !== -1) break;
  }
  const captionTurns = [lastUserIdx, lastAssistantIdx]
    .filter((idx) => idx !== -1)
    .sort((a, b) => a - b)
    .map((idx) => ({ idx, turn: live.transcript[idx] }));

  const mascotState =
    live.status === 'connecting' || live.status === 'reconnecting'
      ? 'connecting'
      : live.status === 'paused'
        ? 'paused'
        : live.status === 'connected'
          ? live.isAiSpeaking
            ? 'speaking'
            : 'listening'
          : 'idle';

  const dailyPct = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyTargetMin)) * 100));
  const TopicIcon = currentTopicMeta.Icon;

  return (
    <div className="-mx-4 -mt-3 flex min-h-[calc(100dvh-5rem)] flex-col justify-between bg-gradient-to-b from-[#E0F2FE]/65 via-[#F8FAFC] to-[#F0F9FF] px-4 pb-24 pt-3">
      {/* Bagian Atas: Header + Strip Harian + Hero Maskot + Kartu Topik */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between pt-1">
          <span className="text-sm font-extrabold tracking-tight text-[#0F172A]">Ngocehin</span>

          {isSessionActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {formatTime(live.remainingSec)}
            </span>
          ) : live.status === 'connecting' || live.status === 'paused' ? (
            <span className="text-xs font-semibold text-slate-500">Bersiap...</span>
          ) : (
            <Link
              href="/profile"
              aria-label="Profil akun"
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-slate-200/90 bg-white text-slate-700 shadow-sm active:scale-95 transition"
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Profil'}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserIcon className="h-4 w-4" />
              )}
            </Link>
          )}
        </div>

        {/* Strip Ringkasan Harian (saat idle) */}
        {live.status === 'idle' && !evaluating && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BAE6FD]/80 bg-white/90 px-4 py-2.5 shadow-[0_4px_16px_rgba(2,132,199,0.06)] backdrop-blur-sm">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                <Flame className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                  Streak
                </p>
                <p className="text-xs font-extrabold text-[#0F172A]">{streakDays} hari</p>
              </div>
            </div>

            <div className="flex flex-1 flex-col items-end gap-1 pl-2">
              <div className="flex w-full max-w-[160px] items-center justify-between text-[11px] font-bold">
                <span className="text-slate-500">Target hari ini</span>
                <span className="text-[#0284C7]">
                  {todayMinutes}/{dailyTargetMin} mnt
                </span>
              </div>
              <div className="h-2 w-full max-w-[160px] overflow-hidden rounded-full bg-slate-100">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${dailyPct}%` }}
                  transition={TAB_TRANSITION}
                  className="h-full rounded-full bg-gradient-to-r from-[#38BDF8] to-[#0284C7]"
                />
              </div>
            </div>
          </div>
        )}

        {/* Hero Maskot Putih Bersih */}
        <div className="relative overflow-hidden rounded-3xl border border-white/90 bg-white/95 px-5 pb-6 pt-5 text-center shadow-[0_10px_30px_rgba(2,132,199,0.08)]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0369A1]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#0284C7]" />
            {currentTopicMeta.label}
          </span>

          <LiveMascot state={mascotState} rmsRef={live.rmsRef} />

          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            {evaluating && 'Menganalisis sesi...'}
            {!evaluating && live.status === 'idle' && 'Siap ngoceh kapan aja'}
            {!evaluating && live.status === 'connecting' && 'Menghubungkan...'}
            {!evaluating && live.status === 'reconnecting' && 'Menyambung ulang...'}
            {!evaluating && live.status === 'paused' && 'Sesi dijeda'}
            {!evaluating && live.status === 'error' && 'Koneksi terhenti'}
            {!evaluating &&
              live.status === 'connected' &&
              (live.isAiSpeaking ? 'Ngocehin sedang bicara' : 'Silakan bicara')}
          </h1>

          {/* Floating Subtitle Strip (Latest User + Assistant Turns) */}
          {isSessionActive && showCaptions && (
            <div className="mt-4 min-h-[4.5rem] rounded-2xl border border-slate-200/70 bg-[#F8FAFC] px-4 py-3 text-center">
              {captionTurns.length > 0 ? (
                <div className="flex flex-col gap-2.5">
                  {captionTurns.map(({ idx, turn }) =>
                    turn.role === 'user' ? (
                      <motion.div
                        key={`u-${idx}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={TAB_TRANSITION}
                        className="rounded-xl border border-[#BAE6FD]/60 bg-[#E0F2FE]/50 px-3 py-2 text-left"
                      >
                        <span className="inline-block rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0284C7]">
                          Kamu
                        </span>
                        <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-slate-700">
                          {turn.text}
                        </p>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`a-${idx}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={TAB_TRANSITION}
                        className="text-center"
                      >
                        <TranscriptBubble
                          role="assistant"
                          text={turn.text}
                          variant="subtitle"
                        />
                      </motion.div>
                    )
                  )}
                </div>
              ) : (
                <p className="py-3 text-xs text-slate-500">
                  Teks percakapan langsung akan muncul di sini...
                </p>
              )}
            </div>
          )}

          {isSessionActive && live.transcript.length > 1 && (
            <button
              type="button"
              onClick={() => setShowHistorySheet(true)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200/80"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Lihat riwayat ({live.transcript.length})
            </button>
          )}

        </div>

        {/* Kartu Topik Hari Ini (saat idle) */}
        {live.status === 'idle' && !evaluating && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={RELAXED_SPRING}
            className="rounded-3xl border border-[#BAE6FD]/80 bg-white/95 p-4 shadow-[0_8px_24px_rgba(2,132,199,0.06)]"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7]">
                Topik Hari Ini
              </span>
              <button
                type="button"
                onClick={handleShuffleTopic}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE]/80 px-3 py-1 text-[11px] font-bold text-[#0369A1] hover:bg-[#E0F2FE] active:scale-95 transition"
              >
                <motion.span
                  animate={{ rotate: diceSpin }}
                  transition={RELAXED_SPRING}
                  className="inline-flex"
                >
                  <Dices className="h-3.5 w-3.5" />
                </motion.span>
                Acak
              </button>
            </div>

            <div className="mt-3 flex items-center gap-3.5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E0F2FE] to-[#BAE6FD]/70 text-[#0284C7]">
                <TopicIcon className="h-6 w-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-extrabold text-[#0F172A]">
                  {currentTopicMeta.label}
                </p>
                <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">
                  {currentTopicMeta.vibe}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTopicSheet(true)}
                className="inline-flex shrink-0 items-center gap-1 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs font-bold text-[#0F172A] hover:border-[#0284C7] hover:text-[#0284C7] active:scale-95 transition"
              >
                Ganti
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </motion.div>
        )}

        {/* Peringatan minimal 2 giliran */}
        {minTurnsWarning && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
            <span>Ngobrol minimal 2 giliran agar bisa dievaluasi.</span>
            <button
              type="button"
              onClick={() => {
                setMinTurnsWarning(false);
                live.endSession();
              }}
              className="shrink-0 font-bold text-amber-800 underline"
            >
              Batalkan
            </button>
          </div>
        )}

        {/* Error / Panduan Izin Mikrofon */}
        {live.micPermissionDenied && <PermissionGuide onRetry={() => void handleStart()} />}
        {live.errorMsg && !live.micPermissionDenied && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
            {live.errorMsg}
          </div>
        )}
      </div>

      {/* Bagian Bawah: Voice Call Dock */}
      <div className="mt-4 flex flex-col gap-3">
        {evaluating ? (
          <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] py-4 text-sm font-bold text-white shadow-md">
            <Loader2 className="h-4 w-4 animate-spin" />
            Menyusun Skor &amp; Kosakata...
          </div>
        ) : live.status === 'connecting' ? (
          <button
            type="button"
            disabled
            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7]/70 py-4 text-sm font-bold text-white"
          >
            <Loader2 className="h-4 w-4 animate-spin" />
            Menghubungkan...
          </button>
        ) : live.status === 'idle' || live.status === 'error' ? (
          <p className="pb-2 text-center text-xs font-semibold text-slate-400">
            Ketuk tombol <span className="font-extrabold text-[#0284C7]">Ngoceh</span> di bawah
            untuk mulai bicara
          </p>
        ) : live.status === 'paused' ? (
          <div className="flex w-full gap-2.5">
            <button
              type="button"
              onClick={() => void live.resumeSession()}
              className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-sm font-bold text-white shadow-md"
            >
              <RefreshCw className="h-4 w-4" />
              Lanjutkan
            </button>
            <button
              type="button"
              onClick={() => void handleEndAndEvaluate()}
              className="rounded-2xl bg-[#0F172A] px-5 py-4 text-sm font-bold text-white"
            >
              Selesai &amp; Nilai
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {pushToTalk && (
              <button
                type="button"
                data-no-press
                onPointerDown={() => live.setPttActive(true)}
                onPointerUp={() => live.setPttActive(false)}
                onPointerLeave={() => live.setPttActive(false)}
                onPointerCancel={() => live.setPttActive(false)}
                className={`flex w-full touch-none items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold text-white shadow-md transition select-none ${
                  live.isPttPressed ? 'bg-[#0F172A] scale-[0.98]' : 'bg-[#0284C7]'
                }`}
              >
                <Hand className="h-5 w-5" />
                {live.isPttPressed ? 'Mendengarkan... (Lepas untuk kirim)' : 'Tahan untuk Bicara'}
              </button>
            )}

            <div className="flex items-center justify-around rounded-3xl border border-slate-200/80 bg-white px-4 py-3 shadow-sm">
              <button
                type="button"
                onClick={live.toggleMute}
                className="flex flex-col items-center gap-1"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                    live.isMuted ? 'bg-[#E0F2FE] text-[#0284C7]' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {live.isMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </span>
                <span className="text-[10px] font-semibold text-slate-600">
                  {live.isMuted ? 'Bisu' : 'Mikrofon'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPushToTalk((p) => !p)}
                className="flex flex-col items-center gap-1"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                    pushToTalk ? 'bg-[#E0F2FE] text-[#0284C7]' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Hand className="h-5 w-5" />
                </span>
                <span className="text-[10px] font-semibold text-slate-600">
                  {pushToTalk ? 'Tahan' : 'Otomatis'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowCaptions((c) => !c)}
                className="flex flex-col items-center gap-1"
              >
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
                    showCaptions ? 'bg-[#0284C7] text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Captions className="h-5 w-5" />
                </span>
                <span className="text-[10px] font-semibold text-slate-600">Teks</span>
              </button>

              <button
                type="button"
                onClick={() => void handleEndAndEvaluate()}
                className="flex flex-col items-center gap-1"
                aria-label="Akhiri dan evaluasi sesi"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-600 text-white shadow-sm active:scale-95 transition">
                  <PhoneOff className="h-5 w-5" />
                </span>
                <span className="text-[10px] font-semibold text-red-600">Selesai</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Sheet Riwayat Transkrip */}
      <BottomSheet
        open={showHistorySheet}
        onClose={() => setShowHistorySheet(false)}
        title="Riwayat Obrolan Sesi Ini"
      >
        <div className="flex max-h-[55dvh] flex-col gap-2.5 overflow-y-auto pr-1">
          {live.transcript.map((item, idx) => (
            <TranscriptBubble key={`${item.ts}-${idx}`} role={item.role} text={item.text} />
          ))}
        </div>
      </BottomSheet>

      {/* Bottom Sheet Pilih Topik */}
      <BottomSheet
        open={showTopicSheet}
        onClose={() => {
          setShowTopicSheet(false);
          setShowCustomTopic(false);
        }}
        title="Pilih Topik Obrolan"
      >
        <div className="flex max-h-[60dvh] flex-col gap-2.5 overflow-y-auto pr-1">
          {topicOptions.map((opt) => {
            const meta = getTopicMeta(opt.value);
            const OptIcon = meta.Icon;
            const active = opt.value === topic;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setTopic(opt.value);
                  setShowCustomTopic(false);
                  setShowTopicSheet(false);
                }}
                className={`relative flex items-center gap-3.5 rounded-2xl border p-3.5 text-left transition ${
                  active
                    ? 'border-[#0284C7] bg-[#E0F2FE]/70'
                    : 'border-slate-200/80 bg-white hover:border-[#BAE6FD]'
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                    active ? 'bg-[#0284C7] text-white' : 'bg-[#F8FAFC] text-[#0284C7]'
                  }`}
                >
                  <OptIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-extrabold text-[#0F172A]">{meta.label}</p>
                  <p className="truncate text-xs text-slate-500">{meta.vibe}</p>
                </div>
                {active && <Check className="h-5 w-5 shrink-0 text-[#0284C7]" />}
              </button>
            );
          })}

          {isCustomTopicActive && (
            <div className="flex items-center gap-3.5 rounded-2xl border border-[#0284C7] bg-[#E0F2FE]/70 p-3.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0284C7] text-white">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-extrabold text-[#0F172A]">{topic}</p>
                <p className="text-xs text-slate-500">Topik kustom aktif</p>
              </div>
              <Check className="h-5 w-5 shrink-0 text-[#0284C7]" />
            </div>
          )}

          {/* Topik Sendiri */}
          <div className="mt-1 border-t border-slate-100 pt-3">
            {!showCustomTopic ? (
              <button
                type="button"
                onClick={() => setShowCustomTopic(true)}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 py-3 text-xs font-bold text-slate-600 hover:border-[#0284C7] hover:text-[#0284C7]"
              >
                <Plus className="h-4 w-4" />
                Tulis Topik Sendiri
              </button>
            ) : (
              <form onSubmit={handleApplyCustomTopic} className="flex items-center gap-2">
                <input
                  type="text"
                  value={customTopicInput}
                  onChange={(e) => setCustomTopicInput(e.target.value)}
                  maxLength={60}
                  placeholder="Contoh: Review film favorit..."
                  className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:bg-white focus:outline-none"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={!customTopicInput.trim()}
                  className="rounded-2xl bg-[#0284C7] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  Pakai
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomTopic(false)}
                  aria-label="Batal"
                  className="rounded-2xl p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            )}
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
