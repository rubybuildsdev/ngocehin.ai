'use client';

import { useEffect, useState } from 'react';
import { saveUserPrefs } from '@/lib/db';
import {
  DAILY_TARGETS,
  type DailyTargetMin,
  type HelpLang,
  type LearnerLevel,
} from '@/lib/schemas';
import { BottomSheet } from '@/components/ui/BottomSheet';

const LEVELS: Array<{ value: LearnerLevel; label: string }> = [
  { value: 'A1', label: 'A1' },
  { value: 'A2', label: 'A2' },
  { value: 'B1', label: 'B1' },
  { value: 'B2', label: 'B2' },
];

interface QuickPrefsSheetProps {
  open: boolean;
  onClose: () => void;
  level: LearnerLevel;
  dailyTargetMin: DailyTargetMin;
  helpLang: HelpLang;
  onSaved: (next: {
    level: LearnerLevel;
    dailyTargetMin: DailyTargetMin;
    helpLang: HelpLang;
  }) => void;
}

export function QuickPrefsSheet({
  open,
  onClose,
  level: initialLevel,
  dailyTargetMin: initialTarget,
  helpLang: initialHelpLang,
  onSaved,
}: QuickPrefsSheetProps) {
  const [level, setLevel] = useState<LearnerLevel>(initialLevel);
  const [dailyTargetMin, setDailyTargetMin] = useState<DailyTargetMin>(initialTarget);
  const [helpLang, setHelpLang] = useState<HelpLang>(initialHelpLang);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setLevel(initialLevel);
      setDailyTargetMin(initialTarget);
      setHelpLang(initialHelpLang);
    }
  }, [open, initialLevel, initialTarget, initialHelpLang]);

  async function handleSave() {
    setSaving(true);
    try {
      await saveUserPrefs({ level, dailyTargetMin, helpLang });
      onSaved({ level, dailyTargetMin, helpLang });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Pengaturan Latihan">
      <div className="flex flex-col gap-4">
        <div>
          <p className="mb-2 text-xs font-bold text-slate-600">Level Bahasa Inggris</p>
          <div className="grid grid-cols-4 gap-2">
            {LEVELS.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setLevel(item.value)}
                className={`rounded-2xl py-2.5 text-sm font-extrabold transition ${
                  level === item.value
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold text-slate-600">Target Harian</p>
          <div className="grid grid-cols-4 gap-2">
            {DAILY_TARGETS.map((min) => (
              <button
                key={min}
                type="button"
                onClick={() => setDailyTargetMin(min)}
                className={`rounded-2xl py-2.5 text-xs font-extrabold transition ${
                  dailyTargetMin === min
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {min} mnt
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold text-slate-600">Bahasa Bantuan</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['id', 'Bantuan Indonesia'],
                ['none', 'Full Inggris'],
              ] as Array<[HelpLang, string]>
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setHelpLang(val)}
                className={`rounded-2xl py-2.5 text-xs font-extrabold transition ${
                  helpLang === val
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSave()}
          className="mt-1 w-full rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white shadow-sm active:scale-[0.98] transition disabled:opacity-60"
        >
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
      </div>
    </BottomSheet>
  );
}
