'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Mic, ShieldCheck } from 'lucide-react';
import { getUserPrefs, saveUserPrefs } from '@/lib/db';
import {
  DAILY_TARGETS,
  type DailyTargetMin,
  type HelpLang,
  type LearnerLevel,
} from '@/lib/schemas';
import { LiveMascot } from '@/components/mascot/LiveMascot';

const LEVELS: Array<{ value: LearnerLevel; title: string; desc: string }> = [
  { value: 'A1', title: 'A1 Pemula', desc: 'Baru tahu beberapa kata dasar' },
  { value: 'A2', title: 'A2 Dasar', desc: 'Bisa menyusun kalimat sederhana' },
  { value: 'B1', title: 'B1 Menengah', desc: 'Bisa ngobrol topik harian' },
  { value: 'B2', title: 'B2 Lanjut', desc: 'Cukup lancar, ingin makin natural' },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [dailyTargetMin, setDailyTargetMin] = useState<DailyTargetMin>(10);
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void getUserPrefs().then((prefs) => {
      setLevel(prefs.level === 'C1' ? 'B2' : prefs.level);
      setDailyTargetMin(prefs.dailyTargetMin || 10);
      setHelpLang(prefs.helpLang || 'id');
      setPrivacyAccepted(Boolean(prefs.privacyAccepted));
    });
  }, []);

  async function handleFinish(e: React.FormEvent) {
    e.preventDefault();
    if (!privacyAccepted || saving) return;
    setSaving(true);
    try {
      await saveUserPrefs({
        level,
        dailyTargetMin,
        helpLang,
        privacyAccepted: true,
        onboarded: true,
      });
      router.replace('/');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between bg-[#F8FAFC] px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] pt-6">
      <form onSubmit={(e) => void handleFinish(e)} className="flex flex-1 flex-col gap-5">
        <header className="text-center">
          <LiveMascot state="idle" size="sm" />
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
            Selamat datang di Ngocehin
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Atur preferensi singkat biar obrolan bahasa Inggrismu pas dari menit pertama.
          </p>
        </header>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
            1. Level Saat Ini
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {LEVELS.map((item) => {
              const active = level === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setLevel(item.value)}
                  className={`rounded-2xl border p-3 text-left transition ${
                    active
                      ? 'border-[#0284C7] bg-[#E0F2FE]/70 text-[#0F172A]'
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <p className="text-sm font-extrabold">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{item.desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
            2. Target Latihan Harian
          </p>
          <div className="mt-2.5 grid grid-cols-4 gap-2">
            {DAILY_TARGETS.map((min) => {
              const active = dailyTargetMin === min;
              return (
                <button
                  key={min}
                  type="button"
                  onClick={() => setDailyTargetMin(min)}
                  className={`rounded-2xl py-2.5 text-xs font-extrabold transition ${
                    active
                      ? 'bg-[#0284C7] text-white shadow-xs'
                      : 'border border-slate-200 bg-[#F8FAFC] text-slate-700'
                  }`}
                >
                  {min} mnt
                </button>
              );
            })}
          </div>
        </section>

        <section className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
            3. Bahasa Bantuan Tutor
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {(
              [
                ['id', 'Bantuan Indonesia', 'Penjelasan singkat pakai Indonesia'],
                ['none', 'Full Inggris', 'Semua respon dalam bahasa Inggris'],
              ] as Array<[HelpLang, string, string]>
            ).map(([val, title, desc]) => {
              const active = helpLang === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setHelpLang(val)}
                  className={`rounded-2xl border p-3 text-left transition ${
                    active
                      ? 'border-[#0284C7] bg-[#E0F2FE]/70 text-[#0F172A]'
                      : 'border-slate-200 bg-[#F8FAFC] text-slate-700'
                  }`}
                >
                  <p className="text-xs font-extrabold">{title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{desc}</p>
                </button>
              );
            })}
          </div>
        </section>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-xs text-slate-600 shadow-xs">
          <input
            type="checkbox"
            checked={privacyAccepted}
            onChange={(e) => setPrivacyAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0284C7]"
          />
          <span className="leading-relaxed">
            <span className="inline-flex items-center gap-1 font-bold text-[#0F172A]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0284C7]" />
              Privasi lokal
            </span>{' '}
            — Saya paham suara diproses secara real-time untuk latihan, dan riwayat serta kosakata
            disimpan lokal di browser ini.
          </span>
        </label>

        <button
          type="submit"
          disabled={!privacyAccepted || saving}
          className="mt-auto flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0284C7] py-4 text-base font-extrabold text-white shadow-[0_8px_20px_rgba(2,132,199,0.25)] transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Mic className="h-5 w-5" />
          {saving ? 'Menyimpan...' : 'Mulai Ngoceh'}
        </button>
      </form>
    </div>
  );
}
