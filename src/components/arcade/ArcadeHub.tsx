'use client';

import { useEffect, useState } from 'react';
import {
  Check,
  Flame,
  Headphones,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  Timer,
  Trophy,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { STAGGER_CONTAINER, STAGGER_ITEM, TAB_TRANSITION } from '@/lib/motion';
import { getArcadeStats, getUserPrefs } from '@/lib/db';
import { ArcadeGameSession, type ArcadeMode } from '@/components/arcade/ArcadeGameSession';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { playDing, playError, playPop } from '@/lib/sfx';

interface ListeningQuizItem {
  sentence: string;
  meaningId: string;
  questionId: string;
  options: string[];
  correctOption: string;
}

function speakNatural(text: string, rate = 1.05) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = rate;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore
  }
}

export function ArcadeHub({ embedded = false }: { embedded?: boolean }) {
  const [activeMode, setActiveMode] = useState<ArcadeMode | null>(null);
  const [stats, setStats] = useState<{ totalRuns: number; bestBand: number | null }>({
    totalRuns: 0,
    bestBand: null,
  });
  const [showListeningSheet, setShowListeningSheet] = useState(false);
  const [listeningLoading, setListeningLoading] = useState(false);
  const [listeningQuiz, setListeningQuiz] = useState<ListeningQuizItem | null>(null);
  const [listeningChoice, setListeningChoice] = useState<string | null>(null);

  async function loadListeningQuiz() {
    setListeningLoading(true);
    setListeningChoice(null);
    try {
      const prefs = await getUserPrefs();
      const res = await fetch('/api/assist/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'listening_quiz',
          level: prefs.level || 'B1',
          interests: prefs.interests || [],
        }),
      });
      const json = (await res.json()) as { ok?: boolean; data?: ListeningQuizItem };
      if (json.ok && json.data?.sentence) {
        setListeningQuiz(json.data);
        speakNatural(json.data.sentence, 1.05);
      }
    } catch {
      // ignore
    } finally {
      setListeningLoading(false);
    }
  }

  useEffect(() => {
    if (activeMode) return;
    void getArcadeStats().then(setStats);
  }, [activeMode]);

  return (
    <AnimatePresence mode="wait">
      {activeMode ? (
        <motion.div
          key={`arcade-session-${activeMode}`}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={TAB_TRANSITION}
        >
          <ArcadeGameSession mode={activeMode} onExit={() => setActiveMode(null)} />
        </motion.div>
      ) : (
        <motion.div
          key="arcade-menu"
          variants={STAGGER_CONTAINER}
          initial={false}
          animate="show"
          exit={{ opacity: 0, y: -8, transition: { duration: 0.24 } }}
          className={`flex flex-col gap-4 ${embedded ? 'pt-4 pb-8' : 'pb-24 pt-2'}`}
        >
          {!embedded && (
            <motion.div variants={STAGGER_ITEM}>
              <h1 className="text-2xl font-extrabold text-[#0F172A]">Arcade</h1>
              <p className="mt-0.5 text-sm text-slate-500">
                Latihan refleks ngomong cepat bertekanan waktu.
              </p>
            </motion.div>
          )}

          {/* Speaking Challenge 60s */}
          <motion.div
            variants={STAGGER_ITEM}
            className="rounded-3xl border border-[#E2E8F0] bg-white p-5 text-[#0F172A] shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
                <Timer className="h-3.5 w-3.5" />
                60 Detik
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Latihan Kelancaran</span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">Speaking Challenge</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Putar topik acak lalu ngoceh selama 60 detik penuh tanpa dipotong. Cocok untuk melatih
              kelancaran spontan.
            </p>
            <button
              type="button"
              onClick={() => setActiveMode('speaking_challenge')}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#0284C7] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#0369A1] active:scale-95 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Main Sekarang
            </button>
          </motion.div>

          {/* Speak or Die */}
          <motion.div
            variants={STAGGER_ITEM}
            className="rounded-3xl border border-[#E2E8F0] bg-white p-5 text-[#0F172A] shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-rose-700">
                <Flame className="h-3.5 w-3.5" />
                Survival · Batas 3 Detik
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Anti-Blank</span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">Speak or Die</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Ngoceh non-stop 60 detik! Kalau kamu diam lebih dari 3 detik, maskot panik dan
              langsung Game Over.
            </p>
            <button
              type="button"
              onClick={() => setActiveMode('speak_or_die')}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-rose-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-rose-700 active:scale-95 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Mulai Survival
            </button>
          </motion.div>

          {/* Word Sprint */}
          <motion.div
            variants={STAGGER_ITEM}
            className="rounded-3xl border border-[#E2E8F0] bg-white p-5 text-[#0F172A] shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">
                <Sparkles className="h-3.5 w-3.5" />
                Word Sprint · 3 Kata
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Kosakata Aktif</span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">Word Sprint</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Dapat 3 kata target, lalu selipkan semuanya ke dalam ceritamu dalam 60 detik. Kata
              yang terucap langsung tercentang otomatis!
            </p>
            <button
              type="button"
              onClick={() => setActiveMode('word_sprint')}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-emerald-700 active:scale-95 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Mulai Sprint
            </button>
          </motion.div>

          {/* Roleplay Express */}
          <motion.div
            variants={STAGGER_ITEM}
            className="rounded-3xl border border-[#E2E8F0] bg-white p-5 text-[#0F172A] shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                <Users className="h-3.5 w-3.5" />
                Roleplay · 60 Detik
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Situasi Nyata</span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">Roleplay Express</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Latihan skenario nyata (pesan kopi, check-in hotel, lapor atasan) selama 60 detik
              dengan AI sebagai lawan bicara.
            </p>
            <button
              type="button"
              onClick={() => setActiveMode('roleplay_express')}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700 active:scale-95 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Main Roleplay
            </button>
          </motion.div>

          {/* Listening Cepat (Tebak Maksudnya) */}
          <motion.div
            variants={STAGGER_ITEM}
            className="rounded-3xl border border-[#E2E8F0] bg-white p-5 text-[#0F172A] shadow-sm"
          >
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wide text-teal-700">
                <Headphones className="h-3.5 w-3.5" />
                Listening Cepat
              </span>
              <span className="text-[11px] font-semibold text-slate-500">Kecepatan Natural</span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">Tebak Maksudnya</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Dengarkan kalimat bahasa Inggris dengan kecepatan natural lalu tebak maksudnya agar
              telinga terbiasa.
            </p>
            <button
              type="button"
              onClick={() => {
                playPop();
                setShowListeningSheet(true);
                void loadListeningQuiz();
              }}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-teal-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-teal-700 active:scale-95 transition"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Mulai Listening
            </button>
          </motion.div>

          {/* Rekor Arcade Lokal */}
          <motion.div
            variants={STAGGER_ITEM}
            className="flex items-center justify-between rounded-3xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
                <Trophy className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-bold text-slate-500">Rekor Arcade</p>
                <p className="text-sm font-extrabold text-[#0F172A]">
                  {stats.totalRuns} sesi selesai
                </p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-semibold text-slate-500">Skor Terbaik</p>
              <p className="text-base font-extrabold text-[#0284C7]">
                {stats.bestBand !== null ? `Band ${stats.bestBand.toFixed(1)}` : '-'}
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}

      <BottomSheet
        open={showListeningSheet}
        onClose={() => setShowListeningSheet(false)}
        title="Listening Cepat"
      >
        {listeningLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-xs font-semibold text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
            Menyiapkan audio...
          </div>
        ) : listeningQuiz ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between rounded-2xl border border-teal-100 bg-teal-50/60 p-3.5">
              <div>
                <p className="text-xs font-extrabold text-teal-800">{listeningQuiz.questionId}</p>
                <p className="mt-0.5 text-[11px] text-slate-600">
                  Dengarkan baik-baik lalu pilih arti yang paling tepat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakNatural(listeningQuiz.sentence, 1.05)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-teal-600 text-white shadow-xs active:scale-95 transition"
                aria-label="Putar ulang audio"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {listeningQuiz.options.map((opt) => {
                const isCorrect =
                  opt.trim().toLowerCase() === listeningQuiz.correctOption.trim().toLowerCase();
                const isPicked = listeningChoice === opt;
                let cls = 'border-slate-200 bg-white text-[#0F172A]';
                if (listeningChoice !== null) {
                  if (isCorrect) cls = 'border-emerald-500 bg-emerald-50 text-emerald-800';
                  else if (isPicked) cls = 'border-rose-400 bg-rose-50 text-rose-700';
                  else cls = 'border-slate-200 bg-white text-slate-400';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    disabled={listeningChoice !== null}
                    onClick={() => {
                      setListeningChoice(opt);
                      if (isCorrect) playDing();
                      else playError();
                    }}
                    className={`flex items-center justify-between rounded-2xl border px-3.5 py-3 text-left text-xs font-bold transition ${cls}`}
                  >
                    <span>{opt}</span>
                    {listeningChoice !== null && isCorrect && (
                      <Check className="h-4 w-4 text-emerald-600" />
                    )}
                    {listeningChoice !== null && isPicked && !isCorrect && (
                      <X className="h-4 w-4 text-rose-500" />
                    )}
                  </button>
                );
              })}
            </div>

            {listeningChoice !== null && (
              <div className="rounded-2xl bg-[#F8FAFC] p-3 text-xs">
                <p className="font-bold text-[#0F172A]">&ldquo;{listeningQuiz.sentence}&rdquo;</p>
                <p className="mt-0.5 text-slate-600">{listeningQuiz.meaningId}</p>
              </div>
            )}

            <button
              type="button"
              onClick={() => void loadListeningQuiz()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0284C7] py-3 text-xs font-extrabold text-white active:scale-[0.98] transition"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Soal Berikutnya
            </button>
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-slate-500">
            Gagal memuat soal listening. Coba tutup dan buka lagi.
          </p>
        )}
      </BottomSheet>
    </AnimatePresence>
  );
}
