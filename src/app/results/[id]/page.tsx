'use client';

import { use, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, RefreshCw, CheckCircle2, AlertCircle, BookMarked } from 'lucide-react';
import {
  applyEvaluationResult,
  db,
  markSessionEvalFailed,
  type LocalSpeakingSession,
} from '@/lib/db';
import { ScoreCard } from '@/components/feedback/ScoreCard';
import { parseTutorReply } from '@/lib/format-reply';

type ResultTab = 'analysis' | 'corrections' | 'vocab' | 'transcript';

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
      const res = await fetch('/api/session/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: session.mode,
          topic: session.topic,
          durationSec: session.duration_sec,
          vadMetrics: session.vad_metrics_json,
          transcript: session.transcript_json,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        await markSessionEvalFailed(session.id);
        setRetryError(json.error || 'Evaluasi gagal dijalankan.');
      } else {
        await applyEvaluationResult(session.id, json);
      }
      await loadSession();
    } catch {
      await markSessionEvalFailed(session.id);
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
          className="mt-4 inline-block rounded-xl bg-[#0284C7] px-4 py-2 text-xs font-bold text-white"
        >
          Kembali ke Progress
        </Link>
      </div>
    );
  }

  const fb = session.feedback_json;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-[#F8FAFC] px-4 pb-12 pt-4">
      <div className="flex items-center justify-between">
        <Link
          href="/progress"
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm"
        >
          <ArrowLeft className="h-4 w-4" />
          Progress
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
            {retrying ? 'Menganalisis...' : 'Retry Evaluation'}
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
            ['analysis', 'Analysis'],
            ['corrections', 'Fix'],
            ['vocab', 'Vocab'],
            ['transcript', 'Chat'],
          ] as Array<[ResultTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`rounded-xl py-2 transition ${
              activeTab === key ? 'bg-white text-[#0284C7] shadow-sm' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {activeTab === 'analysis' && (
        <div className="flex flex-col gap-3">
          {!fb ? (
            <p className="rounded-2xl bg-white p-4 text-xs text-slate-500">
              Analisis belum tersedia. Jalankan Retry Evaluation di atas.
            </p>
          ) : (
            <>
              <div className="rounded-3xl border border-emerald-100 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Strengths
                </p>
                <ul className="mt-2 flex flex-col gap-1.5 text-sm text-slate-700">
                  {fb.strengths.map((s, i) => (
                    <li key={i}>• {s}</li>
                  ))}
                </ul>
              </div>
              <div className="rounded-3xl border border-sky-100 bg-white p-4 shadow-sm">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-[#0284C7]">
                  <AlertCircle className="h-4 w-4" /> Areas for Improvement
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
            <p className="rounded-2xl bg-white p-4 text-xs text-slate-500">
              Belum ada koreksi kalimat untuk sesi ini.
            </p>
          ) : (
            fb.corrections.map((c, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm text-sm"
              >
                <p className="text-xs font-semibold text-red-600 line-through">{c.original}</p>
                <p className="mt-1 font-bold text-[#0284C7]">{c.improved}</p>
                <p className="mt-1 text-xs text-slate-600">{c.reason}</p>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'vocab' && (
        <div className="flex flex-col gap-2.5">
          {!fb || fb.extracted_vocab.length === 0 ? (
            <p className="rounded-2xl bg-white p-4 text-xs text-slate-500">
              Belum ada kosakata terekstrak dari sesi ini.
            </p>
          ) : (
            fb.extracted_vocab.map((v, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <p className="text-base font-bold text-[#0F172A]">{v.word}</p>
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-semibold text-[#0284C7]">
                    <BookMarked className="h-3 w-3" /> Masuk Vocab Bank
                  </span>
                </div>
                {v.phonetic && <p className="text-xs text-slate-400">{v.phonetic}</p>}
                <p className="mt-1 text-sm font-medium text-slate-800">{v.meaning_id}</p>
                <p className="mt-1 text-xs italic text-slate-600">"{v.example_sentence}"</p>
              </div>
            ))
          )}
        </div>
      )}

      {activeTab === 'transcript' && (
        <div className="flex flex-col gap-2 rounded-3xl border border-slate-200/80 bg-white p-4 shadow-sm">
          {session.transcript_json.map((t, i) => {
            const parsed =
              t.role === 'assistant'
                ? parseTutorReply(t.text)
                : { correction: null, rest: t.text };
            return (
              <div
                key={`${t.ts}-${i}`}
                className={`rounded-2xl px-3.5 py-2.5 text-sm ${
                  t.role === 'user'
                    ? 'ml-6 bg-[#E0F2FE]'
                    : 'mr-6 border border-slate-200/70 bg-slate-50'
                }`}
              >
                <span className="block text-[10px] font-bold uppercase text-slate-500">
                  {t.role === 'user' ? 'Kamu' : 'Ngocehin'}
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
                    {parsed.rest && <p className="leading-snug text-slate-700">{parsed.rest}</p>}
                  </div>
                ) : (
                  <p className="mt-0.5 leading-snug">{t.text}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
