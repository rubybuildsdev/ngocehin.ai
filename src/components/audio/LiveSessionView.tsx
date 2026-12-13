'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Mic,
  MicOff,
  PhoneOff,
  Captions,
  Hand,
  Volume2,
  RefreshCw,
  SlidersHorizontal,
  Loader2,
  MessageSquareText,
  Check,
} from 'lucide-react';
import {
  ALLOWED_TOPICS,
  type DailyTargetMin,
  type HelpLang,
  type LearnerLevel,
} from '@/lib/schemas';
import { evaluateAndSaveSession, getUserPrefs } from '@/lib/db';
import { useGeminiLive } from '@/hooks/useGeminiLive';
import { useWakeLock } from '@/hooks/useWakeLock';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { PermissionGuide } from './PermissionGuide';
import { TranscriptBubble } from './TranscriptBubble';
import { QuickPrefsSheet } from './QuickPrefsSheet';

const IN_APP_REGEX = /(FBAN|FBAV|Instagram|Line\/|WhatsApp|TikTok|BytedanceWebview|wv\))/i;

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function LiveSessionView() {
  const router = useRouter();
  const [env, setEnv] = useState({ checked: false, isInAppBrowser: false, isIOS: false });
  const [copiedLink, setCopiedLink] = useState(false);

  const [topic, setTopic] = useState<string>(ALLOWED_TOPICS[0]);
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [dailyTargetMin, setDailyTargetMin] = useState<DailyTargetMin>(10);
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [goal, setGoal] = useState<string>('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);

  const [showCaptions, setShowCaptions] = useState(true);
  const [showHistorySheet, setShowHistorySheet] = useState(false);
  const [showPrefsSheet, setShowPrefsSheet] = useState(false);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [minTurnsWarning, setMinTurnsWarning] = useState(false);
  const sessionStartTsRef = useRef<number>(0);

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
      setDailyTargetMin(p.dailyTargetMin || 10);
      setHelpLang(p.helpLang);
      setGoal(p.goal || 'Ngobrol Santai');
      setInterests(p.interests || []);
    });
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
  const latestTurn = live.transcript[live.transcript.length - 1] ?? null;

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

  return (
    <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col justify-between pb-24">
      {/* Bagian Atas: Header + Hero Card Putih Bersih */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            disabled={isSessionActive || live.status === 'connecting'}
            onClick={() => setShowPrefsSheet(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] shadow-sm disabled:opacity-60"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#0284C7]" />
            <span>{level}</span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-600">
              {helpLang === 'id' ? 'Bantuan ID' : 'Full Inggris'}
            </span>
          </button>

          {isSessionActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {formatTime(live.remainingSec)}
            </span>
          ) : (
            <span className="text-xs font-semibold text-slate-500">Ngocehin</span>
          )}
        </div>

        {/* Tips silent switch khusus iOS */}
        {env.checked && env.isIOS && live.status === 'idle' && (
          <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 text-xs text-slate-600">
            <Volume2 className="h-4 w-4 shrink-0 text-[#0284C7]" />
            <span>Tips iPhone: pastikan tombol silent mati dan volume dinaikkan.</span>
          </div>
        )}

        {/* Hero Maskot Putih Bersih */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-200/80 bg-white px-5 pb-6 pt-5 text-center shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
            {topic}
          </p>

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

          {/* Floating Subtitle Strip (Single-Turn) */}
          {isSessionActive && showCaptions && (
            <div className="mt-4 min-h-[4.5rem] rounded-2xl border border-slate-200/70 bg-[#F8FAFC] px-4 py-3 text-center">
              {latestTurn ? (
                <TranscriptBubble
                  role={latestTurn.role}
                  text={latestTurn.text}
                  variant="subtitle"
                />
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

          {/* Quick Topic Chips (saat idle) */}
          {live.status === 'idle' && !evaluating && (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {ALLOWED_TOPICS.map((t) => {
                const active = t === topic;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTopic(t)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'bg-[#0284C7] text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-[#E0F2FE] hover:text-[#0284C7]'
                    }`}
                  >
                    {t}
                  </button>
                );
              })}
            </div>
          )}
        </div>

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
          <button
            type="button"
            onClick={() => void handleStart()}
            className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-[#0284C7] py-4 text-base font-extrabold text-white shadow-[0_8px_20px_rgba(2,132,199,0.25)] active:scale-[0.98] transition"
          >
            <Mic className="h-5 w-5" />
            Mulai Ngoceh
          </button>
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

      {/* Bottom Sheet Pengaturan Cepat */}
      <QuickPrefsSheet
        open={showPrefsSheet}
        onClose={() => setShowPrefsSheet(false)}
        level={level}
        dailyTargetMin={dailyTargetMin}
        helpLang={helpLang}
        onSaved={(next) => {
          setLevel(next.level);
          setDailyTargetMin(next.dailyTargetMin);
          setHelpLang(next.helpLang);
        }}
      />
    </div>
  );
}
