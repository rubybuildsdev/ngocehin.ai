'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'motion/react';
import { SNAPPY_SPRING, TAB_TRANSITION } from '@/lib/motion';
import {
  ArrowLeft,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  BookMarked,
  Volume2,
  Sparkles,
} from 'lucide-react';
import {
  db,
  evaluateAndSaveSession,
  type LocalSpeakingSession,
} from '@/lib/db';
import { ScoreCard } from '@/components/feedback/ScoreCard';
import { TranscriptBubble } from '@/components/audio/TranscriptBubble';

type ResultTab = 'analysis' | 'corrections' | 'vocab' | 'transcript';

function speakSentence(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore unsupported browsers
  }
}

export default function ResultDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const [session, setSession] = useState<LocalSpeakingSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [retrying, setRetrying] = useState(false);
  const [retryError, setRetryError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTab>('analysis');

  const loadSession = useCallback(async () => {
    const found = await db.speaking_sessions.get(id);
    setSession(found ?? null);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  async function handleRetryEvaluation() {
    if (!session) return;
    setRetrying(true);
    setRetryError(null);
    try {
      const result = await evaluateAndSaveSession({
        sessionId: session.id,
        mode: session.mode,
        topic: session.topic,
        durationSec: session.duration_sec,
        vadMetrics: session.vad_metrics_json,
        transcript: session.transcript_json,
        isRetry: true,
      });
      if (!result.ok) {
        setRetryError(result.error || 'Evaluasi gagal dijalankan. Coba lagi beberapa saat.');
      }
      await loadSession();
    } catch {
      setRetryError('Tidak dapat terhubung ke server. Cek koneksi internetmu lalu coba lagi.');
      await loadSession();
    } finally {
      setRetrying(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center text-sm text-slate-500">
        Memuat hasil sesi...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md px-4 py-12 text-center">
        <p className="text-sm font-semibold text-[#0F172A]">Sesi tidak ditemukan di perangkat ini.</p>
        <Link
          href="/progress"
          className="mt-4 inline-block rounded-2xl bg-[#0284C7] px-4 py-2 text-xs font-bold text-white"
        >
          Kembali ke Progres
        </Link>
      </div>
    );
  }

  const fb = session.feedback_json;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-[#F8FAFC] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center justify-between">
        <Link
          href="/progress"
          className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Progres
        </Link>
        <span className="text-xs font-medium text-slate-500">
          {session.topic} · {Math.max(1, Math.round(session.duration_sec / 60))} mnt
        </span>
      </div>

      {session.eval_status !== 'completed' ? (
        <div className="rounded-3xl border border-sky-200 bg-[#E0F2FE]/60 p-5">
          <p className="text-sm font-bold text-[#0F172A]">
            {session.eval_status === 'pending_eval'
              ? 'Evaluasi belum selesai'
              : 'Evaluasi gagal diproses'}
          </p>
          <p className="mt-1 text-xs text-slate-700">
            Transkrip latihanmu aman tersimpan lokal. Tekan tombol di bawah untuk menganalisis
            skor dan mengekstrak kosakata baru.
          </p>
          {retryError && <p className="mt-2 text-xs font-semibold text-red-700">{retryError}</p>}
          <button
            type="button"
            disabled={retrying}
            onClick={() => void handleRetryEvaluation()}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-3 text-xs font-bold text-white disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} />
            {retrying ? 'Menganalisis...' : 'Coba Evaluasi Ulang'}
          </button>
        </div>
      ) : (
        session.overall_band !== null &&
        session.cefr_level &&
        session.confidence &&
        session.subscores_json && (
          <ScoreCard
            overallBand={session.overall_band}
            cefrLevel={session.cefr_level}
            confidence={session.confidence}
            subscores={session.subscores_json}
          />
        )
      )}

      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-semibold">
        {(
          [
            ['analysis', 'Analisis'],
            ['corrections', 'Perbaikan'],
            ['vocab', 'Kosakata'],
            ['transcript', 'Percakapan'],
          ] as Array<[ResultTab, string]>
        ).map(([key, label]) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`relative rounded-xl py-2 transition-colors ${
                isActive ? 'text-[#0284C7]' : 'text-slate-600'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="results-tab-pill"
                  transition={SNAPPY_SPRING}
                  className="absolute inset-0 rounded-xl bg-white shadow-sm"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={TAB_TRANSITION}
        >
          {activeTab === 'analysis' && (
        <div className="flex flex-col gap-3">
          {!fb ? (
            <p className="rounded-3xl bg-white p-4 text-xs text-slate-500">
              Analisis belum tersedia. Jalankan Coba Evaluasi Ulang di atas.
            </p>
          ) : (
            <>
              <div className="rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Kelebihan
                </p>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
                  {fb.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-3xl border border-sky-100 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#0284C7]">
                  <AlertCircle className="h-4 w-4" /> Perlu Ditingkatkan
                </p>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
                  {fb.areas_for_improvement.map((a, i) => (
                    <li key={i}>• {a}</li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      )}

      {activeTab === 'corrections' && (
        <div className="flex flex-col gap-2.5">
          {!fb || fb.corrections.length === 0 ? (
            <p className="rounded-3xl bg-white p-4 text-xs text-slate-500">
              Belum ada koreksi kalimat untuk sesi ini.
            </p>
          ) : (
            fb.corrections.map((c, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-slate-200/80 bg-white p-4 text-sm shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-red-600 line-through">{c.original}</p>
                    <p className="mt-1 font-bold text-[#0284C7]">{c.improved}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakSentence(c.improved)}
                    aria-label={`Dengarkan ${c.improved}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7] hover:bg-[#BAE6FD]/70 active:scale-95 transition"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-slate-600">{c.reason}</p>
              </div>
            ))
          )}

          {fb?.natural_upgrades && fb.natural_upgrades.length > 0 && (
            <div className="mt-2 flex flex-col gap-2.5">
              <p className="inline-flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wider text-violet-700">
                <Sparkles className="h-3.5 w-3.5" />
                Versi Lebih Natural (Level-Up)
              </p>
              {fb.natural_upgrades.map((u, idx) => (
                <div
                  key={`up-${idx}`}
                  className="rounded-3xl border border-violet-200/80 bg-violet-50/40 p-4 text-sm shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-500">
                        Kalimatmu: &ldquo;{u.original}&rdquo;
                      </p>
                      <p className="mt-1 font-bold text-violet-700">{u.natural}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSentence(u.natural)}
                      aria-label={`Dengarkan ${u.natural}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-violet-700 shadow-xs hover:bg-violet-100 active:scale-95 transition"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{u.note_id}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'vocab' && (
        <div className="flex flex-col gap-2.5">
          {!fb || fb.extracted_vocab.length === 0 ? (
            <p className="rounded-3xl bg-white p-4 text-xs text-slate-500">
              Belum ada kosakata terekstrak dari sesi ini.
            </p>
          ) : (
            fb.extracted_vocab.map((v, idx) => (
              <div
                key={idx}
                className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-base font-bold text-[#0F172A]">{v.word}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-semibold text-[#0284C7]">
                    <BookMarked className="h-3 w-3" /> Masuk Kosakata
                  </span>
                </div>
                {v.phonetic && <p className="text-xs text-slate-500">{v.phonetic}</p>}
                <p className="mt-1 text-sm font-medium text-slate-800">{v.meaning_id}</p>
                <p className="mt-1 text-xs italic text-slate-600">&ldquo;{v.example_sentence}&rdquo;</p>
              </div>
            ))
          )}

          {fb?.natural_upgrades && fb.natural_upgrades.length > 0 && (
            <div className="mt-2 flex flex-col gap-2.5">
              <p className="inline-flex items-center gap-1.5 px-1 text-xs font-extrabold uppercase tracking-wider text-violet-700">
                <Sparkles className="h-3.5 w-3.5" />
                Versi Lebih Natural (Level-Up)
              </p>
              {fb.natural_upgrades.map((u, idx) => (
                <div
                  key={`up-${idx}`}
                  className="rounded-3xl border border-violet-200/80 bg-violet-50/40 p-4 text-sm shadow-sm"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-slate-500">
                        Kalimatmu: &ldquo;{u.original}&rdquo;
                      </p>
                      <p className="mt-1 font-bold text-violet-700">{u.natural}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakSentence(u.natural)}
                      aria-label={`Dengarkan ${u.natural}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-violet-700 shadow-xs hover:bg-violet-100 active:scale-95 transition"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{u.note_id}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

          {activeTab === 'transcript' && (
            <div className="flex flex-col gap-2 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm">
              {session.transcript_json.map((t, i) => (
                <TranscriptBubble key={`${t.ts}-${i}`} role={t.role} text={t.text} />
              ))}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
