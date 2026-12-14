'use client';

import { useEffect, useState } from 'react';
import { Flame, Play, Sparkles, Timer, Trophy, Users } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { STAGGER_CONTAINER, STAGGER_ITEM, TAB_TRANSITION } from '@/lib/motion';
import { getArcadeStats } from '@/lib/db';
import { ArcadeGameSession, type ArcadeMode } from '@/components/arcade/ArcadeGameSession';

export default function ArcadePage() {
  const [activeMode, setActiveMode] = useState<ArcadeMode | null>(null);
  const [stats, setStats] = useState<{ totalRuns: number; bestBand: number | null }>({
    totalRuns: 0,
    bestBand: null,
  });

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
          initial="hidden"
          animate="show"
          exit={{ opacity: 0, y: -8, transition: { duration: 0.24 } }}
          className="flex flex-col gap-4 pb-24 pt-2"
        >
          <motion.div variants={STAGGER_ITEM}>
            <h1 className="text-2xl font-extrabold text-[#0F172A]">Arcade</h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Latihan refleks ngomong cepat bertekanan waktu.
            </p>
          </motion.div>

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
          Ngoceh non-stop 60 detik! Kalau kamu diam lebih dari 3 detik, maskot panik dan langsung
          Game Over.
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
          Dapat 3 kata target, lalu selipkan semuanya ke dalam ceritamu dalam 60 detik. Kata yang
          terucap langsung tercentang otomatis!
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
          Latihan skenario nyata (pesan kopi, check-in hotel, lapor atasan) selama 60 detik dengan
          AI sebagai lawan bicara.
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
    </AnimatePresence>
  );
}
