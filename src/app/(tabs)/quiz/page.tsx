'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Award, Clock, GraduationCap, Mic, Sparkles } from 'lucide-react';
import { getUserPrefs } from '@/lib/db';
import { LEVEL_TEST_MODES } from '@/lib/level-test';
import { normalizeLearnerLevel, type LearnerLevel } from '@/lib/schemas';
import { playPop } from '@/lib/sfx';

let cachedQuizLevel: LearnerLevel | null = null;

export default function QuizTabPage() {
  const [userLevel, setUserLevel] = useState<LearnerLevel>(() => cachedQuizLevel ?? 'A1');
  const [lastTestedAt, setLastTestedAt] = useState<string | null>(null);

  useEffect(() => {
    void getUserPrefs().then((p) => {
      const norm = normalizeLearnerLevel(p.level);
      cachedQuizLevel = norm;
      setUserLevel(norm);
    });
    if (typeof window !== 'undefined') {
      setLastTestedAt(window.localStorage.getItem('ngocehin_last_level_test_at'));
    }
  }, []);

  return (
    <div className="flex flex-col gap-4 pb-28 pt-2">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-[#0F172A]">Tes Level</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Ukur kemampuan bahasa Inggrismu dan naikkan level CEFR.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E0F2FE] px-3 py-1.5 text-xs font-extrabold text-[#0369A1]">
          <Award className="h-3.5 w-3.5" />
          Level {userLevel}
        </span>
      </div>

      {/* Ringkasan Level Saat Ini */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0284C7] to-[#0369A1] p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider">
            <GraduationCap className="h-3.5 w-3.5" />
            Status CEFR Resmi
          </span>
          {lastTestedAt && (
            <span className="text-[11px] font-semibold text-sky-100">
              Terakhir: {new Date(lastTestedAt).toLocaleDateString('id-ID')}
            </span>
          )}
        </div>
        <div className="mt-3 flex items-baseline gap-2.5">
          <span className="text-4xl font-black tracking-tight">{userLevel}</span>
          <span className="text-xs font-medium text-sky-100">
            Level aktif di Jalur Belajar &amp; Sesi Ngobrol
          </span>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-sky-100">
          Pilih salah satu durasi tes di bawah ini. Hasil tes otomatis memperbarui level CEFR
          kamu di seluruh perangkat.
        </p>
      </div>

      {/* 3 Pilihan Durasi Tes */}
      <div className="flex flex-col gap-3">
        {LEVEL_TEST_MODES.map((m) => (
          <Link
            key={m.durationMin}
            href={`/level-test?duration=${m.durationMin}&from=quiz`}
            onClick={() => playPop()}
            className="flex items-start justify-between gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-4 text-left shadow-xs transition hover:border-[#0284C7] active:scale-[0.98]"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0369A1]">
                  <Clock className="h-3 w-3" />
                  {m.badge}
                </span>
                {m.includesSpeaking && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-extrabold text-violet-700">
                    <Mic className="h-3 w-3" />
                    + Speaking
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-base font-extrabold text-[#0F172A]">{m.title}</h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{m.desc}</p>
            </div>
            <span className="mt-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F0F9FF] text-[#0284C7]">
              <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        ))}
      </div>

      <div className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs text-slate-600">
        <Sparkles className="h-4 w-4 shrink-0 text-[#0284C7]" />
        <span>
          Belum siap tes panjang? Mulai dengan <strong>Cek Cepat 5 Menit</strong> (8 soal).
        </span>
      </div>
    </div>
  );
}
