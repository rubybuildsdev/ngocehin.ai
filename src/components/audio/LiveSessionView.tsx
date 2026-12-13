'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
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
  X,
} from 'lucide-react';
import { ALLOWED_TOPICS, type HelpLang, type LearnerLevel } from '@/lib/schemas';
import { parseTutorReply } from '@/lib/format-reply';
import {
  applyEvaluationResult,
  getUserPrefs,
  markSessionEvalFailed,
  savePendingSession,
} from '@/lib/db';
import { useEnvSupport } from '@/hooks/useEnvSupport';
import { useGeminiLive } from '@/hooks/useGeminiLive';
import { useWakeLock } from '@/hooks/useWakeLock';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { PermissionGuide } from './PermissionGuide';

function formatTime(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function LiveSessionView() {
  const router = useRouter();
  const env = useEnvSupport();
  const [topic, setTopic] = useState<string>(ALLOWED_TOPICS[0]);
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [showCaptions, setShowCaptions] = useState(true);
  const [showHistorySheet, setShowHistorySheet] = useState(false);
  const [pushToTalk, setPushToTalk] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const sessionStartTsRef = useRef<number>(0);

  useEffect(() => {
    void getUserPrefs().then((p) => {
      setLevel(p.level);
      setHelpLang(p.helpLang);
    });
  }, []);

  useEffect(() => {
    if (env.checked && env.isIOS) {
      setPushToTalk(true);
    }
  }, [env.checked, env.isIOS]);

  const live = useGeminiLive({
    mode: 'classic_chat',
    topic,
    level,
    helpLang,
    pushToTalk,
  });

  useWakeLock(live.status === 'connected', () => {
    live.pauseSession();
  });

  async function handleStart() {
    sessionStartTsRef.current = Date.now();
    await live.startSession();
  }

  async function handleEndAndEvaluate() {
    setShowHistorySheet(false);
    const ended = live.endSession();
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - (sessionStartTsRef.current || Date.now())) / 1000)
    );

    if (!ended.sessionId || ended.transcript.length === 0) {
      return;
    }

    setEvaluating(true);
    await savePendingSession({
      id: ended.sessionId,
      mode: 'classic_chat',
      topic,
      durationSec,
      vadMetrics: ended.vadMetrics,
      transcript: ended.transcript,
    });

    try {
      const res = await fetch('/api/session/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'classic_chat',
          topic,
          durationSec,
          vadMetrics: ended.vadMetrics,
          transcript: ended.transcript,
        }),
      });
      if (res.ok) {
        const json = await res.json();
        await applyEvaluationResult(ended.sessionId, json);
      } else {
        await markSessionEvalFailed(ended.sessionId);
      }
    } catch {
      await markSessionEvalFailed(ended.sessionId);
    } finally {
      setEvaluating(false);
      router.push(`/results/${ended.sessionId}`);
    }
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
          onClick={() => navigator.clipboard?.writeText(window.location.href)}
          className="mt-4 w-full rounded-2xl bg-[#0284C7] px-4 py-3 text-sm font-semibold text-white"
        >
          Salin Link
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
          <Link
            href="/onboarding"
            className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3.5 py-1.5 text-xs font-bold text-[#0F172A] shadow-sm"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-[#0284C7]" />
            <span>{level}</span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-600">{helpLang === 'id' ? 'ID Help' : 'EN Only'}</span>
          </Link>

          {isSessionActive ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
              {formatTime(live.remainingSec)}
            </span>
          ) : (
            <span className="text-xs font-semibold text-slate-400">Ngocehin</span>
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
        <div className="relative overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white px-5 pb-6 pt-5 text-center shadow-[0_6px_24px_rgba(15,23,42,0.04)]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#0284C7]">
            {topic}
          </p>

          <LiveMascot state={mascotState} rmsLevel={live.rmsLevel} />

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
                (() => {
                  const parsed =
                    latestTurn.role === 'assistant'
                      ? parseTutorReply(latestTurn.text)
                      : { correction: null, rest: latestTurn.text };
                  return (
                    <>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          latestTurn.role === 'user'
                            ? 'bg-[#E0F2FE] text-[#0284C7]'
                            : 'bg-slate-200/80 text-slate-700'
                        }`}
                      >
                        {latestTurn.role === 'user' ? 'Kamu' : 'Ngocehin'}
                      </span>
                      {parsed.correction ? (
                        <div className="mt-2 flex flex-col gap-2 text-left">
                          <div className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/80 px-3 py-2">
                            <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[#0369A1]">
                              Lebih natural
                            </span>
                            <p className="mt-0.5 text-sm font-bold leading-snug text-[#0F172A]">
                              {parsed.correction}
                            </p>
                          </div>
                          {parsed.rest && (
                            <p className="px-1 text-sm font-medium leading-snug text-slate-700">
                              {parsed.rest}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="mt-1.5 line-clamp-3 text-sm font-medium leading-snug text-[#0F172A]">
                          {latestTurn.text}
                        </p>
                      )}
                    </>
                  );
                })()
              ) : (
                <p className="py-3 text-xs text-slate-400">
                  Subtitle real-time akan muncul di sini...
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
            Menyusun Skor & Kosakata...
          </div>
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
              Selesai & Nilai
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
                className={`flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-extrabold text-white shadow-md transition select-none ${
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
                <span className="text-[10px] font-semibold text-slate-500">
                  {live.isMuted ? 'Muted' : 'Mic'}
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
                <span className="text-[10px] font-semibold text-slate-500">
                  {pushToTalk ? 'PTT' : 'Auto'}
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
                <span className="text-[10px] font-semibold text-slate-500">Subtitle</span>
              </button>

              <button
                type="button"
                onClick={() => void handleEndAndEvaluate()}
                className="flex flex-col items-center gap-1"
                aria-label="Akhiri & evaluasi sesi"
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
      {showHistorySheet && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-t-3xl bg-white px-5 pb-8 pt-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-[#0F172A]">Riwayat Obrolan Sesi Ini</p>
              <button
                type="button"
                onClick={() => setShowHistorySheet(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex max-h-[55dvh] flex-col gap-2.5 overflow-y-auto pr-1 text-sm">
              {live.transcript.map((item, idx) => {
                const parsed =
                  item.role === 'assistant'
                    ? parseTutorReply(item.text)
                    : { correction: null, rest: item.text };
                return (
                  <div
                    key={`${item.ts}-${idx}`}
                    className={`rounded-2xl px-3.5 py-2.5 ${
                      item.role === 'user'
                        ? 'ml-8 bg-[#E0F2FE] text-[#0F172A]'
                        : 'mr-8 border border-slate-200/70 bg-slate-50 text-[#0F172A]'
                    }`}
                  >
                    <span className="block text-[10px] font-bold uppercase text-slate-500">
                      {item.role === 'user' ? 'Kamu' : 'Ngocehin'}
                    </span>
                    {parsed.correction ? (
                      <div className="mt-1.5 flex flex-col gap-2">
                        <div className="rounded-xl border border-[#BAE6FD] bg-[#E0F2FE]/80 px-3 py-2">
                          <span className="block text-[10px] font-extrabold uppercase tracking-wide text-[#0369A1]">
                            Lebih natural
                          </span>
                          <p className="mt-0.5 font-bold leading-snug text-[#0F172A]">
                            {parsed.correction}
                          </p>
                        </div>
                        {parsed.rest && (
                          <p className="leading-snug text-slate-700">{parsed.rest}</p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-0.5 leading-snug">{item.text}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
