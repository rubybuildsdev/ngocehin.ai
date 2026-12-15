'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { RELAXED_SPRING, TAB_TRANSITION } from '@/lib/motion';
import {
  Mic,
  MicOff,
  Captions,
  Hand,
  RefreshCw,
  Loader2,
  MessageSquareText,
  Check,
  User as UserIcon,
  Flame,
  Dices,
  Sparkles,
  MessageCircle,
  Clock,
  Infinity as InfinityIcon,
  ShoppingBag,
  Languages,
  Volume2,
  Send,
} from 'lucide-react';
import { getProfileBorderClass, getShopState, type ProfileBorderId } from '@/lib/shop';
import { playPop } from '@/lib/sfx';
import { db, getUserPrefs } from '@/lib/db';
import { computeStreak, computeTodayMinutes } from '@/lib/analytics';
import { useLiveSession } from '@/components/audio/LiveSessionProvider';
import { getRelevantRandomPool, pickRandomTopic } from '@/lib/topics';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { AudioSpectrum } from '@/components/audio/AudioSpectrum';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  PronunciationPracticeSheet,
  type PronunciationTarget,
} from '@/components/audio/PronunciationPracticeSheet';
import { PermissionGuide } from './PermissionGuide';
import { TranscriptBubble } from './TranscriptBubble';

function speakPhrase(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}

const IN_APP_REGEX = /(FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|BytedanceWebview|wv\))/i;

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function LiveSessionView() {
  const {
    topicItem,
    setTopicItem,
    topic,
    isFreeTalk,
    persona,
    goal,
    interests,
    pushToTalk,
    setPushToTalk,
    showCaptions,
    setShowCaptions,
    evaluating,
    minTurnsWarning,
    setMinTurnsWarning,
    user,
    authReady,
    quotaReady,
    quotaInfo,
    refreshQuota,
    refreshPrefs,
    live,
    handleStart,
    handleEndAndEvaluate,
  } = useLiveSession();

  const [env, setEnv] = useState({ checked: false, isInAppBrowser: false, isIOS: false });
  const [copiedLink, setCopiedLink] = useState(false);
  const [showHistorySheet, setShowHistorySheet] = useState(false);
  const [streakDays, setStreakDays] = useState(0);
  const [todayMinutes, setTodayMinutes] = useState(0);
  const [dailyTargetMin, setDailyTargetMin] = useState(10);
  const [diceSpin, setDiceSpin] = useState(0);
  const [equippedBorder, setEquippedBorder] = useState<ProfileBorderId>('border-none');
  const recentRandomRef = useRef<Set<string>>(new Set());

  // Bisikin Inggrisnya (Live Translate) & Decision 1 hesitation nudge
  const [showBisikinSheet, setShowBisikinSheet] = useState(false);
  const [bisikinInput, setBisikinInput] = useState('');
  const [bisikinLoading, setBisikinLoading] = useState(false);
  const [bisikinResult, setBisikinResult] = useState<{
    casual: string;
    polite: string;
    tipId: string;
  } | null>(null);
  const [hesitationNudge, setHesitationNudge] = useState<string | null>(null);
  const checkedTurnTsRef = useRef<number>(0);

  // Pemanasan 30 Detik (Warm-up)
  const [showWarmupSheet, setShowWarmupSheet] = useState(false);
  const [warmupLoading, setWarmupLoading] = useState(false);
  const [warmupPhrases, setWarmupPhrases] = useState<Array<{ en: string; id: string }>>([]);
  const [practiceTarget, setPracticeTarget] = useState<PronunciationTarget | null>(null);

  useEffect(() => {
    const syncShop = () => setEquippedBorder(getShopState().equippedBorder);
    syncShop();
    window.addEventListener('ngocehin:shop-updated', syncShop);
    return () => window.removeEventListener('ngocehin:shop-updated', syncShop);
  }, []);

  const relevantRandomPool = useMemo(
    () => getRelevantRandomPool(goal, interests),
    [goal, interests]
  );

  useEffect(() => {
    const ua = navigator.userAgent || '';
    const isIOS =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isInAppBrowser = IN_APP_REGEX.test(ua);
    setEnv({ checked: true, isInAppBrowser, isIOS });
  }, []);

  useEffect(() => {
    void refreshPrefs();
    if (authReady) {
      void refreshQuota();
    }
    void getUserPrefs().then((p) => {
      setDailyTargetMin(p.dailyTargetMin || 10);
    });
    void db.speaking_sessions.toArray().then((list) => {
      setStreakDays(computeStreak(list).currentStreak);
      setTodayMinutes(computeTodayMinutes(list));
    });
  }, [authReady, refreshPrefs, refreshQuota]);

  function handleCopyLink() {
    void navigator.clipboard?.writeText(window.location.href).then(() => {
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    });
  }

  function handleShuffleTopic() {
    setDiceSpin((s) => s + 180);
    setTopicItem(pickRandomTopic(relevantRandomPool, recentRandomRef.current, topicItem?.en));
  }

  async function handleOpenWarmup() {
    playPop();
    setShowWarmupSheet(true);
    setWarmupLoading(true);
    try {
      const res = await fetch('/api/assist/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'warmup_phrases',
          topic: isFreeTalk ? 'Everyday casual small talk' : topic,
          level: live.status === 'idle' ? 'B1' : 'B1',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { phrases?: Array<{ en: string; id: string }> };
      };
      if (json.ok && Array.isArray(json.data?.phrases)) {
        setWarmupPhrases(json.data.phrases.slice(0, 3));
      }
    } catch {
      // ignore transient error
    } finally {
      setWarmupLoading(false);
    }
  }

  async function handleBisikinSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = bisikinInput.trim();
    if (!trimmed || bisikinLoading) return;
    setBisikinLoading(true);
    setHesitationNudge(null);
    try {
      const res = await fetch('/api/assist/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'translate_hint',
          textId: trimmed,
          topic: isFreeTalk ? 'Free Talk' : topic,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { casual: string; polite: string; tipId: string };
      };
      if (json.ok && json.data) {
        setBisikinResult(json.data);
      }
    } catch {
      // ignore transient error
    } finally {
      setBisikinLoading(false);
    }
  }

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

  // Decision 1 (10K RPD): deteksi cepat jika user tampak buntu atau mencampur bahasa Indonesia
  useEffect(() => {
    if (!isSessionActive) {
      setHesitationNudge(null);
      return;
    }
    const lastUser = [...live.transcript].reverse().find((t) => t.role === 'user');
    if (!lastUser || lastUser.ts === checkedTurnTsRef.current) return;
    const wordLen = lastUser.text.trim().split(/\s+/).filter(Boolean).length;
    if (wordLen > 7) {
      setHesitationNudge(null);
      return;
    }
    checkedTurnTsRef.current = lastUser.ts;

    void fetch('/api/assist/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'hesitation_check',
        lastUserText: lastUser.text,
      }),
    })
      .then((r) => r.json())
      .then((json: { ok?: boolean; data?: { needsHint?: boolean; suggestedPromptId?: string } }) => {
        if (json.ok && json.data?.needsHint) {
          setHesitationNudge(
            json.data.suggestedPromptId || 'Bingung bilangnya? Ketuk Bisikin untuk bantuan!'
          );
        }
      })
      .catch(() => {});
  }, [isSessionActive, live.transcript]);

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

  return (
    <div className="-mx-4 -mt-3 flex min-h-[calc(100dvh-5rem)] flex-col justify-between bg-gradient-to-b from-[#E0F2FE]/65 via-[#F8FAFC] to-[#F0F9FF] px-4 pb-24 pt-3">
      {/* Bagian Atas: Header + Strip Harian + Hero Maskot + Kartu Topik */}
      <div className="flex flex-col gap-3.5">
        <div className="flex items-center justify-between pt-1">
          <span className="text-sm font-extrabold tracking-tight text-[#0F172A]">Ngocehin</span>

          {isSessionActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {live.isUnlimited || quotaInfo.unlimited ? (
                <>
                  <InfinityIcon className="h-3.5 w-3.5 text-[#0284C7]" />
                  {formatTime(live.elapsedSec)}
                </>
              ) : (
                formatTime(live.remainingSec)
              )}
            </span>
          ) : live.status === 'connecting' || live.status === 'paused' ? (
            <span className="text-xs font-semibold text-slate-500">Bersiap...</span>
          ) : (
            <div className="flex items-center gap-2">
              {!quotaReady ? (
                <span className="h-6 w-20 animate-pulse rounded-full bg-white/80" />
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#BAE6FD] bg-white/90 px-2.5 py-1 text-[11px] font-bold text-[#0369A1] shadow-xs">
                  <Clock className="h-3 w-3 text-[#0284C7]" />
                  {quotaInfo.blocked
                    ? 'Dibatasi'
                    : quotaInfo.unlimited
                      ? 'Unlimited'
                      : `Sisa ${formatTime(quotaInfo.remainingSec)}`}
                </span>
              )}
              <Link
                href="/shop"
                onClick={() => playPop()}
                aria-label="Toko XP dan Kustomisasi"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-200/90 bg-amber-50 text-amber-600 shadow-xs active:scale-95 transition"
              >
                <ShoppingBag className="h-4 w-4" />
              </Link>
              <Link
                href="/profile"
                onClick={() => playPop()}
                aria-label="Profil akun"
                className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-white text-slate-700 active:scale-95 transition ${getProfileBorderClass(equippedBorder)}`}
              >
                {!authReady ? (
                  <span className="h-full w-full animate-pulse bg-slate-200/70" />
                ) : user?.photoURL ? (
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
            </div>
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
            {isFreeTalk ? 'Ngobrol Bebas' : topic}
          </span>

          <LiveMascot
            state={mascotState}
            persona={persona}
            rmsRef={live.rmsRef}
            pttMode={isSessionActive && pushToTalk && !evaluating}
            isPttActive={live.isPttPressed}
            onPttStart={() => live.setPttActive(true)}
            onPttEnd={() => live.setPttActive(false)}
          />

          {isSessionActive && pushToTalk && !evaluating && (
            <div className="mb-2 flex justify-center">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold transition ${
                  live.isPttPressed
                    ? 'bg-[#0F172A] text-white shadow-xs'
                    : 'bg-[#E0F2FE]/80 text-[#0369A1]'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                {live.isPttPressed
                  ? 'Mendengarkan... Lepas untuk kirim'
                  : 'Tekan & tahan maskot untuk bicara'}
              </span>
            </div>
          )}

          {isSessionActive && (
            <AudioSpectrum
              rmsRef={live.rmsRef}
              active={isSessionActive}
              isAiSpeaking={live.isAiSpeaking}
              isMuted={live.isMuted}
              persona={persona}
            />
          )}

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
                        className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm border border-[#BAE6FD]/70 bg-[#E0F2FE]/65 px-3.5 py-2 text-right"
                      >
                        <span className="inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#0284C7]">
                          Kamu
                        </span>
                        <p className="mt-1 line-clamp-2 text-xs font-medium leading-snug text-[#0F172A]">
                          {turn.text}
                        </p>
                      </motion.div>
                    ) : (
                      <motion.div
                        key={`a-${idx}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={TAB_TRANSITION}
                        className="mr-auto max-w-[92%] text-left"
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

        {/* Kartu Pilihan Topik: Hanya 2 Mode (Bebas & Acak sesuai minat) */}
        {live.status === 'idle' && !evaluating && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={RELAXED_SPRING}
            className="rounded-3xl border border-[#BAE6FD]/80 bg-white/95 p-4 shadow-[0_8px_24px_rgba(2,132,199,0.06)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0284C7]">
                Topik Obrolan
              </span>
              {!isFreeTalk && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE]/80 px-2.5 py-0.5 text-[10px] font-bold text-[#0369A1]">
                  <Sparkles className="h-3 w-3" />
                  Sesuai minatmu
                </span>
              )}
            </div>

            <div className="mt-2.5 rounded-2xl bg-[#F8FAFC] px-3.5 py-3">
              <p className="text-sm font-extrabold text-[#0F172A]">
                {isFreeTalk ? 'Ngobrol Bebas' : topic}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {isFreeTalk
                  ? 'Cerita apa saja yang lagi ada di pikiranmu hari ini.'
                  : 'Topik acak sesuai minatmu. Ketuk Acak lagi kalau mau ganti.'}
              </p>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setTopicItem(null)}
                className={`relative flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-extrabold transition ${
                  isFreeTalk
                    ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-sm'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-[#BAE6FD] hover:text-[#0284C7]'
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                Bebas
              </button>

              <button
                type="button"
                onClick={handleShuffleTopic}
                className={`relative flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-extrabold transition ${
                  !isFreeTalk
                    ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-sm'
                    : 'border-[#BAE6FD] bg-[#E0F2FE]/70 text-[#0369A1] hover:bg-[#E0F2FE]'
                }`}
              >
                <motion.span
                  animate={{ rotate: diceSpin }}
                  transition={RELAXED_SPRING}
                  className="inline-flex"
                >
                  <Dices className="h-4 w-4" />
                </motion.span>
                Acak Topik
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleOpenWarmup()}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-[#BAE6FD]/80 bg-[#F0F9FF] py-2 text-xs font-bold text-[#0369A1] hover:bg-[#E0F2FE] active:scale-[0.98] transition"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Pemanasan 30 Detik (3 Frasa Kunci)
            </button>
          </motion.div>
        )}

        {/* 4 Chip Kontrol Ringkas (saat sesi aktif) */}
        {isSessionActive && !evaluating && (
          <div className="flex flex-col gap-2.5">
            {hesitationNudge && (
              <button
                type="button"
                onClick={() => {
                  setHesitationNudge(null);
                  setShowBisikinSheet(true);
                }}
                className="flex items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-left text-xs font-bold text-amber-800 shadow-xs active:scale-[0.99] transition"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="h-4 w-4 shrink-0 text-amber-600" />
                  {hesitationNudge}
                </span>
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[10px] font-extrabold text-amber-700">
                  Bisikin
                </span>
              </button>
            )}

            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={live.toggleMute}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2 text-[11px] font-bold transition ${
                  live.isMuted
                    ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]'
                    : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-xs'
                }`}
              >
                {live.isMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {live.isMuted ? 'Bisu' : 'Mikrofon'}
              </button>

              <button
                type="button"
                onClick={() => setPushToTalk((p) => !p)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2 text-[11px] font-bold transition ${
                  pushToTalk
                    ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0284C7]'
                    : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-xs'
                }`}
              >
                <Hand className="h-4 w-4" />
                {pushToTalk ? 'Tahan' : 'Otomatis'}
              </button>

              <button
                type="button"
                onClick={() => setShowCaptions((c) => !c)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl border py-2 text-[11px] font-bold transition ${
                  showCaptions
                    ? 'border-[#0284C7] bg-[#0284C7] text-white shadow-xs'
                    : 'border-slate-200/80 bg-white/95 text-slate-700 shadow-xs'
                }`}
              >
                <Captions className="h-4 w-4" />
                Teks
              </button>

              <button
                type="button"
                onClick={() => {
                  playPop();
                  setShowBisikinSheet(true);
                }}
                className="flex flex-col items-center justify-center gap-1 rounded-2xl border border-amber-200/90 bg-amber-50/90 py-2 text-[11px] font-bold text-amber-800 shadow-xs active:scale-95 transition"
              >
                <Languages className="h-4 w-4" />
                Bisikin
              </button>
            </div>
          </div>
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
        ) : live.status === 'idle' || live.status === 'error' ? null : live.status === 'paused' ? (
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
        ) : null}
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

      {/* Bottom Sheet Bisikin Inggrisnya */}
      <BottomSheet
        open={showBisikinSheet}
        onClose={() => setShowBisikinSheet(false)}
        title="Bisikin Inggrisnya (ID → EN)"
      >
        <div className="flex flex-col gap-3">
          <p className="text-xs text-slate-600">
            Ketik kalimat bahasa Indonesia yang ingin kamu ucapkan, nanti langsung dibantu versi
            Inggrisnya.
          </p>
          <form onSubmit={(e) => void handleBisikinSubmit(e)} className="flex gap-2">
            <input
              type="text"
              value={bisikinInput}
              onChange={(e) => setBisikinInput(e.target.value)}
              placeholder="Contoh: Sebenarnya aku agak capek hari ini"
              className="flex-1 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
            />
            <button
              type="submit"
              disabled={bisikinLoading || !bisikinInput.trim()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#0284C7] text-white disabled:opacity-50"
              aria-label="Terjemahkan"
            >
              {bisikinLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
            </button>
          </form>

          {bisikinResult && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase text-[#0284C7]">
                    Santai (Natural)
                  </span>
                  <p className="text-sm font-bold text-[#0F172A]">{bisikinResult.casual}</p>
                </div>
                <button
                  type="button"
                  onClick={() => speakPhrase(bisikinResult.casual)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#0284C7] shadow-xs"
                  aria-label="Putar versi santai"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-3">
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase text-slate-500">
                    Sopan / Rapi
                  </span>
                  <p className="text-sm font-bold text-[#0F172A]">{bisikinResult.polite}</p>
                </div>
                <button
                  type="button"
                  onClick={() => speakPhrase(bisikinResult.polite)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700"
                  aria-label="Putar versi sopan"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              <p className="text-[11px] text-slate-500">{bisikinResult.tipId}</p>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Bottom Sheet Pemanasan 30 Detik */}
      <BottomSheet
        open={showWarmupSheet}
        onClose={() => setShowWarmupSheet(false)}
        title="Pemanasan 30 Detik"
      >
        <div className="flex flex-col gap-3">
          <p className="text-xs text-slate-600">
            Coba dengarkan dan ucapkan 3 frasa kunci ini sebelum mulai ngobrol!
          </p>
          {warmupLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#0284C7]" />
              Menyiapkan frasa pemanasan...
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {warmupPhrases.map((p, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-slate-200/80 bg-[#F8FAFC] p-3.5"
                >
                  <p className="text-sm font-extrabold text-[#0F172A]">{p.en}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{p.id}</p>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => speakPhrase(p.en)}
                      className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-bold text-[#0284C7] shadow-xs"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Dengar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPracticeTarget({
                          text: p.en,
                          meaningId: p.id,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-full bg-[#0284C7] px-3 py-1 text-[11px] font-bold text-white"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      Coba Ucapkan
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>

      <PronunciationPracticeSheet
        open={Boolean(practiceTarget)}
        target={practiceTarget}
        onClose={() => setPracticeTarget(null)}
      />
    </div>
  );
}
