'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  Headphones,
  Loader2,
  Mic,
  Sparkles,
  Square,
  Volume2,
} from 'lucide-react';
import { saveUserPrefs } from '@/lib/db';
import { getCurrentUser } from '@/lib/firebase';
import {
  LEVEL_TEST_MODES,
  scoreLevelTest,
  type LevelTestDuration,
  type LevelTestQuestion,
  type LevelTestScoreResult,
  type SpeakingSubscores,
} from '@/lib/level-test';
import { CefrCertificateCard } from '@/components/level-test/CefrCertificateCard';
import { playDing, playFanfare, playPop } from '@/lib/sfx';

const LAST_LEVEL_TEST_STORAGE_KEY = 'ngocehin_last_level_test_at';

function formatTimer(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function speakTestAudio(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.96;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore unsupported browsers
  }
}

function LevelTestContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromParam = searchParams.get('from') || 'quiz';
  const rawDur = Number(searchParams.get('duration'));
  const initialDur: LevelTestDuration | null =
    rawDur === 5 || rawDur === 15 || rawDur === 30 ? rawDur : null;

  const [duration, setDuration] = useState<LevelTestDuration | null>(initialDur);
  const [loadingTest, setLoadingTest] = useState(false);
  const [questions, setQuestions] = useState<LevelTestQuestion[]>([]);
  const [speakingPrompt, setSpeakingPrompt] = useState<{ prompt: string; promptId: string } | null>(
    null
  );
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [playCounts, setPlayCounts] = useState<Record<string, number>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Speaking stage for all durations (5, 15, 30 min)
  const [inSpeakingStage, setInSpeakingStage] = useState(false);
  const [recording, setRecording] = useState(false);
  const [speakingTranscript, setSpeakingTranscript] = useState('');
  const [speakingFeedback, setSpeakingFeedback] = useState<string | null>(null);
  const [grading, setGrading] = useState(false);
  const [result, setResult] = useState<LevelTestScoreResult | null>(null);

  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const startedRef = useRef(false);

  const certId = useMemo(
    () => `NG-${Date.now().toString(36).toUpperCase().slice(-6)}`,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [result?.level]
  );

  const finishTest = useCallback(
    async (subscores?: SpeakingSubscores | null) => {
      if (result) return;
      const computed = scoreLevelTest({
        questions,
        answers,
        subscores,
        duration: duration ?? 15,
      });
      setResult(computed);
      playFanfare();
      await saveUserPrefs({
        level: computed.level,
        helpLang: computed.level === 'C1' ? 'none' : 'id',
      });
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LAST_LEVEL_TEST_STORAGE_KEY, new Date().toISOString());
      }
    },
    [answers, duration, questions, result]
  );

  const startTestWithDuration = useCallback(async (dur: LevelTestDuration) => {
    setDuration(dur);
    setLoadingTest(true);
    setResult(null);
    setAnswers({});
    setPlayCounts({});
    setCurrentIdx(0);
    setInSpeakingStage(false);
    setSpeakingTranscript('');
    setSpeakingFeedback(null);
    setSecondsLeft(dur * 60);

    try {
      const res = await fetch('/api/level-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'generate', duration: dur }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        questions?: LevelTestQuestion[];
        speakingPrompt?: { prompt: string; promptId: string };
      };
      if (json.ok && Array.isArray(json.questions)) {
        setQuestions(json.questions);
        setSpeakingPrompt(json.speakingPrompt ?? null);
      }
    } catch {
      // ignore
    } finally {
      setLoadingTest(false);
    }
  }, []);

  useEffect(() => {
    if (initialDur && !startedRef.current) {
      startedRef.current = true;
      void startTestWithDuration(initialDur);
    }
  }, [initialDur, startTestWithDuration]);

  // Countdown timer (strictly remaining time limit)
  useEffect(() => {
    if (loadingTest || result || questions.length === 0 || secondsLeft <= 0) return;
    const id = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          void finishTest();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [loadingTest, result, questions.length, secondsLeft, finishTest]);

  function handleBack() {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    if (fromParam === 'onboarding') {
      router.push('/onboarding?step=2');
    } else if (fromParam === 'learn') {
      router.push('/learn');
    } else if (fromParam === 'quiz') {
      router.push('/quiz');
    } else {
      router.push('/profile');
    }
  }

  function handleContinueAfterResult() {
    if (!result) return;
    if (fromParam === 'onboarding') {
      router.push(`/onboarding?step=3&testedLevel=${result.level}`);
    } else if (fromParam === 'learn') {
      router.push('/learn');
    } else if (fromParam === 'quiz') {
      router.push('/quiz');
    } else {
      router.push('/profile');
    }
  }

  function toggleSpeakingMic() {
    if (recording) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      setRecording(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (event) => {
      const parts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        const t = event.results[i]?.[0]?.transcript;
        if (t) parts.push(t);
      }
      setSpeakingTranscript(parts.join(' ').trim());
    };
    rec.onerror = () => setRecording(false);
    rec.start();
    recognitionRef.current = rec;
    setRecording(true);
    playPop();
  }

  async function handleSubmitSpeaking() {
    if (grading) return;
    if (recording) toggleSpeakingMic();
    setGrading(true);
    try {
      const res = await fetch('/api/level-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'grade_speaking',
          prompt: speakingPrompt?.prompt || 'Describe a skill you want to improve.',
          transcript: speakingTranscript.trim() || 'I want to improve my English speaking.',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        subscores?: SpeakingSubscores;
        feedbackId?: string;
      };
      setSpeakingFeedback(json.feedbackId ?? null);
      await finishTest(json.subscores ?? null);
    } catch {
      await finishTest(null);
    } finally {
      setGrading(false);
    }
  }

  // 1. Layar Pilih Durasi
  if (!duration) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-5 pb-8 pt-5">
        <div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleBack}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A] active:scale-95 transition"
              aria-label="Kembali"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
            <h1 className="text-xl font-extrabold text-[#0F172A]">Tes Level CEFR</h1>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-600">
            Pilih durasi tes. Semua paket menguji Listening &amp; Speaking serta menilai Fluency,
            Lexical, Grammar, dan Coherence.
          </p>

          <div className="mt-5 flex flex-col gap-3">
            {LEVEL_TEST_MODES.map((m) => (
              <button
                key={m.durationMin}
                type="button"
                onClick={() => {
                  playPop();
                  void startTestWithDuration(m.durationMin);
                }}
                className="flex items-start justify-between gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xs hover:border-[#0284C7] active:scale-[0.98] transition"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-block rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
                      {m.badge}
                    </span>
                    {m.hasCertificate && (
                      <span className="inline-block rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-extrabold text-indigo-700">
                        + Sertifikat
                      </span>
                    )}
                  </div>
                  <h2 className="mt-2 text-base font-extrabold text-[#0F172A]">{m.title}</h2>
                  <p className="mt-1 text-xs text-slate-500">{m.desc}</p>
                </div>
                <ArrowRight className="mt-2 h-5 w-5 shrink-0 text-[#0284C7]" />
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // 2. Loading soal
  if (loadingTest) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 bg-[#F8FAFC] px-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#0284C7]" />
        <p className="text-sm font-bold text-[#0F172A]">Menyiapkan soal Tes Level {duration} Menit...</p>
      </div>
    );
  }

  // 3. Layar Hasil
  if (result) {
    const recipientName = getCurrentUser()?.displayName || 'Ngocehin Learner';
    const awardedDate = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between gap-5 bg-[#F8FAFC] px-5 pb-8 pt-6">
        {duration === 30 ? (
          <div className="flex flex-col gap-3">
            <CefrCertificateCard
              recipientName={recipientName}
              level={result.level}
              scorePct={result.scorePct}
              subscores={result.subscores}
              awardedDate={awardedDate}
              certId={certId}
            />
            {speakingFeedback && (
              <div className="rounded-2xl border border-[#BAE6FD] bg-white p-3.5 text-center text-xs text-slate-700 shadow-xs">
                <p className="font-bold text-[#0369A1]">Catatan Speaking:</p>
                <p className="mt-1">{speakingFeedback}</p>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-3xl bg-[#E0F2FE] text-[#0284C7] shadow-xs">
              <Award className="h-8 w-8" />
            </span>
            <p className="mt-4 text-xs font-extrabold uppercase tracking-wider text-[#0369A1]">
              Hasil Tes Level CEFR
            </p>
            <h1 className="mt-2 text-5xl font-black tracking-tight text-[#0F172A]">
              {result.level}
            </h1>

            {result.cappedByDuration && (
              <div className="mt-3 rounded-2xl border border-indigo-200 bg-indigo-50/80 p-3 text-xs text-indigo-900">
                <p className="inline-flex items-center gap-1 font-extrabold text-indigo-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  Potensi C1 (Estimasi Awal)
                </p>
                <p className="mt-1 leading-relaxed text-indigo-800">
                  Skormu menembus ambang C1! Karena ini Cek Cepat 5 Menit, level aktifmu sementara
                  disimpan sebagai <strong>B2</strong>. Ikuti tes <strong>15 atau 30 Menit</strong>{' '}
                  untuk mengonfirmasi status C1.
                </p>
              </div>
            )}

            <p className="mt-2.5 text-sm font-semibold text-slate-600">
              Skor Gabungan {result.scorePct}/100 · {result.correctCount}/{result.totalCount} soal
              benar ({result.objectivePct}%)
            </p>

            {/* 4 Subskor Speaking */}
            <div className="mt-4 grid w-full grid-cols-4 gap-2">
              {(
                [
                  ['Fluency', result.subscores.fluency],
                  ['Lexical', result.subscores.lexical],
                  ['Grammar', result.subscores.grammar],
                  ['Coherence', result.subscores.coherence],
                ] as const
              ).map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-[#E2E8F0] bg-white p-2.5 shadow-xs"
                >
                  <p className="text-[10px] font-bold text-slate-500">{label}</p>
                  <p className="mt-0.5 text-sm font-black text-[#0284C7]">{val.toFixed(1)}</p>
                </div>
              ))}
            </div>

            {speakingFeedback && (
              <div className="mt-3 w-full rounded-2xl border border-[#BAE6FD] bg-white p-3.5 text-xs text-slate-700 shadow-xs">
                <p className="font-bold text-[#0369A1]">Catatan Speaking:</p>
                <p className="mt-1">{speakingFeedback}</p>
              </div>
            )}

            <div className="mt-4 flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
              Level {result.level} sudah tersimpan ke Profilmu
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleContinueAfterResult}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-sm font-extrabold text-white shadow-md active:scale-[0.98] transition"
        >
          {fromParam === 'onboarding' ? 'Lanjutkan Onboarding' : 'Kembali'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    );
  }

  // 4. Tugas Speaking (untuk semua durasi: 5, 15, 30 menit)
  if (inSpeakingStage && speakingPrompt) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-5 pb-8 pt-5">
        <div>
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-[11px] font-extrabold text-[#0369A1]">
              Tugas Speaking (Terakhir)
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-bold text-[#0F172A] shadow-xs">
              <Clock className="h-3.5 w-3.5 text-[#0284C7]" />
              {formatTimer(secondsLeft)}
            </span>
          </div>

          <div className="mt-5 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
            <p className="text-base font-extrabold leading-snug text-[#0F172A]">
              {speakingPrompt.prompt}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">{speakingPrompt.promptId}</p>

            <button
              type="button"
              onClick={toggleSpeakingMic}
              className={`mt-5 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-xs font-extrabold text-white transition ${
                recording ? 'bg-rose-600 animate-pulse' : 'bg-[#0284C7]'
              }`}
            >
              {recording ? (
                <>
                  <Square className="h-4 w-4 fill-current" />
                  Berhenti Merekam
                </>
              ) : (
                <>
                  <Mic className="h-4 w-4" />
                  Rekam Jawaban Suara
                </>
              )}
            </button>

            <textarea
              rows={4}
              value={speakingTranscript}
              onChange={(e) => setSpeakingTranscript(e.target.value)}
              placeholder="Hasil rekaman suara muncul di sini (atau ketik jawaban Inggrismu jika mic tidak tersedia)..."
              className="mt-3 w-full rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#0F172A] focus:border-[#0284C7] focus:outline-none"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={grading || !speakingTranscript.trim()}
          onClick={() => void handleSubmitSpeaking()}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0F172A] py-4 text-sm font-extrabold text-white shadow-md disabled:opacity-50"
        >
          {grading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {grading ? 'Menilai Fluency, Lexical, Grammar & Coherence...' : 'Selesai & Lihat Level CEFR'}
        </button>
      </div>
    );
  }

  // 5. Soal Pilihan Ganda (Grammar/Vocab, Reading, Listening)
  const currentQ = questions[currentIdx];
  if (!currentQ) return null;

  const selectedOpt = answers[currentQ.id];
  const progressPct = Math.round(((currentIdx + 1) / questions.length) * 100);
  const playsUsed = playCounts[currentQ.id] || 0;

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-5 pb-8 pt-5">
      <div>
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleBack}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A]"
            aria-label="Keluar tes"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <span className="text-xs font-extrabold text-slate-600">
            Soal {currentIdx + 1} / {questions.length}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold tabular-nums ${
              secondsLeft <= 60 ? 'bg-rose-100 text-rose-700' : 'bg-white text-[#0F172A] shadow-xs'
            }`}
          >
            <Clock className="h-3.5 w-3.5 text-[#0284C7]" />
            {formatTimer(secondsLeft)}
          </span>
        </div>

        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
          <div
            className="h-full rounded-full bg-[#0284C7] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="mt-5 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
              {currentQ.kind === 'reading'
                ? 'Reading'
                : currentQ.kind === 'listening'
                  ? 'Listening'
                  : 'Grammar & Vocab'}
            </span>
            <span className="text-[11px] font-bold text-slate-400">Tier {currentQ.difficulty}</span>
          </div>

          {currentQ.passage && (
            <p className="mt-3 rounded-2xl bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-slate-700">
              {currentQ.passage}
            </p>
          )}

          {currentQ.kind === 'listening' && currentQ.audioText && (
            <div className="mt-3 flex items-center justify-between rounded-2xl border border-[#BAE6FD] bg-[#F0F9FF] p-3">
              <div className="flex items-center gap-2 text-xs font-bold text-[#0369A1]">
                <Headphones className="h-4 w-4" />
                <span>Sisa putar: {Math.max(0, 3 - playsUsed)}x</span>
              </div>
              <button
                type="button"
                disabled={playsUsed >= 3}
                onClick={() => {
                  setPlayCounts((prev) => ({ ...prev, [currentQ.id]: (prev[currentQ.id] || 0) + 1 }));
                  speakTestAudio(currentQ.audioText || '');
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0284C7] px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-40"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Putar Audio
              </button>
            </div>
          )}

          <p className="mt-4 text-base font-extrabold leading-snug text-[#0F172A]">
            {currentQ.prompt}
          </p>

          <div className="mt-4 flex flex-col gap-2">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedOpt === idx;
              return (
                <button
                  key={`${currentQ.id}-${idx}`}
                  type="button"
                  onClick={() => {
                    playDing();
                    setAnswers((prev) => ({ ...prev, [currentQ.id]: idx }));
                  }}
                  className={`rounded-2xl border px-4 py-3 text-left text-sm font-bold transition active:scale-[0.99] ${
                    isSelected
                      ? 'border-[#0284C7] bg-[#E0F2FE] text-[#0369A1]'
                      : 'border-slate-200 bg-[#F8FAFC] text-[#0F172A] hover:border-[#BAE6FD]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-5 flex gap-2.5">
        {currentIdx > 0 && (
          <button
            type="button"
            onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
            className="rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-xs font-extrabold text-slate-700"
          >
            Sebelumnya
          </button>
        )}
        <button
          type="button"
          disabled={selectedOpt === undefined}
          onClick={() => {
            if (currentIdx + 1 < questions.length) {
              setCurrentIdx((i) => i + 1);
            } else if (speakingPrompt) {
              setInSpeakingStage(true);
            } else {
              void finishTest();
            }
          }}
          className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white shadow-md disabled:opacity-45"
        >
          {currentIdx + 1 < questions.length
            ? 'Soal Berikutnya'
            : speakingPrompt
              ? 'Lanjut ke Tugas Speaking'
              : 'Selesai & Lihat Level'}
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function LevelTestPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-dvh max-w-md items-center justify-center bg-[#F8FAFC]">
          <Loader2 className="h-6 w-6 animate-spin text-[#0284C7]" />
        </div>
      }
    >
      <LevelTestContent />
    </Suspense>
  );
}
