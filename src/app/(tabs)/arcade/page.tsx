'use client';

import { useEffect, useState } from 'react';
import { Flame, Play, Timer, Trophy } from 'lucide-react';
import { db } from '@/lib/db';
import { ArcadeGameSession, type ArcadeMode } from '@/components/arcade/ArcadeGameSession';

export default function ArcadePage() {
  const [activeMode, setActiveMode] = useState<ArcadeMode | null>(null);
  const [stats, setStats] = useState<{ totalRuns: number; bestBand: number | null }>({
    totalRuns: 0,
    bestBand: null,
  });

  useEffect(() => {
    if (activeMode) return;
    void db.speaking_sessions.toArray().then((all) => {
      const arcadeRuns = all.filter((s) => s.mode !== 'classic_chat');
      const bands = arcadeRuns
        .map((s) => s.overall_band)
        .filter((b): b is number => typeof b === 'number');
      setStats({
        totalRuns: arcadeRuns.length,
        bestBand: bands.length > 0 ? Math.max(...bands) : null,
      });
    });
  }, [activeMode]);

  if (activeMode) {
    return <ArcadeGameSession mode={activeMode} onExit={() => setActiveMode(null)} />;
  }

  return (
    <div className="flex flex-col gap-4 pb-24 pt-2">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0F172A]">Arcade</h1>
        <p className="mt-0.5 text-sm text-slate-500">
          Latihan refleks ngomong cepat bertekanan waktu.
        </p>
      </div>

      {/* Speaking Challenge 60s (Dark Navy Card) */}
      <div className="rounded-3xl bg-[#0F172A] p-5 text-white shadow-md">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#38BDF8]">
            <Timer className="h-3.5 w-3.5" />
            60 Detik
          </span>
          <span className="text-[11px] font-semibold text-slate-400">Fluency Drill</span>
        </div>
        <h2 className="mt-3 text-xl font-extrabold">Speaking Challenge</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          Putar topik acak lalu ngoceh selama 60 detik penuh tanpa dipotong. Cocok untuk melatih
          kelancaran spontan.
        </p>
        <button
          type="button"
          onClick={() => setActiveMode('speaking_challenge')}
          className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-[#0284C7] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm active:scale-95 transition"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Main Sekarang
        </button>
      </div>

      {/* Speak or Die (Dark Navy Card) */}
      <div className="rounded-3xl bg-[#0F172A] p-5 text-white shadow-md">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-red-400">
            <Flame className="h-3.5 w-3.5" />
            Survival · 3s Limit
          </span>
          <span className="text-[11px] font-semibold text-slate-400">Anti-Freeze</span>
        </div>
        <h2 className="mt-3 text-xl font-extrabold">Speak or Die</h2>
        <p className="mt-1 text-xs leading-relaxed text-slate-300">
          Ngoceh non-stop 60 detik! Kalau kamu diam lebih dari 3 detik, maskot panik dan langsung
          Game Over.
        </p>
        <button
          type="button"
          onClick={() => setActiveMode('speak_or_die')}
          className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm active:scale-95 transition"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          Mulai Survival
        </button>
      </div>

      {/* Rekor Arcade Lokal */}
      <div className="flex items-center justify-between rounded-3xl border border-[#E2E8F0] bg-white px-5 py-4 shadow-xs">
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
          <p className="text-[11px] font-semibold text-slate-400">Skor Terbaik</p>
          <p className="text-base font-extrabold text-[#0284C7]">
            {stats.bestBand !== null ? `Band ${stats.bestBand.toFixed(1)}` : '-'}
          </p>
        </div>
      </div>
    </div>
  );
}
