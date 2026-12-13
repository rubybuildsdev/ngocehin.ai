import { getLocalDateString, type LocalSpeakingSession } from './db';

export type SkillKey = 'fluency' | 'lexical' | 'grammar' | 'coherence';

export interface DayActivity {
  date: string;
  label: string;
  active: boolean;
  isToday: boolean;
  minutes: number;
}

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  last7Days: DayActivity[];
}

export interface WeakestSkillInsight {
  key: SkillKey;
  label: string;
  avgScore: number;
  tip: string;
  ctaLabel: string;
  ctaHref: string;
  averages: Record<SkillKey, number>;
}

const DAY_LABELS_ID = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

const SKILL_META: Record<
  SkillKey,
  { label: string; tip: string; ctaLabel: string; ctaHref: string }
> = {
  fluency: {
    label: 'Fluency (Kelancaran)',
    tip: 'Coba latihan ngomong tanpa berhenti di mode Speaking Challenge 60 detik biar jeda makin berkurang.',
    ctaLabel: 'Latih di Arcade',
    ctaHref: '/arcade',
  },
  lexical: {
    label: 'Lexical (Kosakata)',
    tip: 'Ulangi kosakata baru lewat Daily Review di Vocab Bank supaya variasi katamu makin kaya.',
    ctaLabel: 'Buka Vocab Bank',
    ctaHref: '/vocab',
  },
  grammar: {
    label: 'Grammar (Tata Bahasa)',
    tip: 'Perhatikan kotak "Lebih natural" saat ngobrol di tab Talk dan ulangi kalimat yang sudah diperbaiki.',
    ctaLabel: 'Latih di Tab Talk',
    ctaHref: '/',
  },
  coherence: {
    label: 'Coherence (Alur Cerita)',
    tip: 'Biasakan pakai kata penghubung sederhana seperti "first", "because", dan "finally" saat menjelaskan ide.',
    ctaLabel: 'Latih di Tab Talk',
    ctaHref: '/',
  },
};

function offsetDate(base: Date, deltaDays: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  d.setDate(d.getDate() + deltaDays);
  return d;
}

export function computeStreak(
  sessions: LocalSpeakingSession[],
  now = new Date()
): StreakSummary {
  const minutesByDate = new Map<string, number>();
  for (const s of sessions) {
    if (!s.local_date) continue;
    const prev = minutesByDate.get(s.local_date) || 0;
    minutesByDate.set(s.local_date, prev + Math.max(1, Math.round(s.duration_sec / 60)));
  }

  const activeDates = new Set(minutesByDate.keys());
  const todayStr = getLocalDateString(now);
  const yesterdayStr = getLocalDateString(offsetDate(now, -1));

  // Current streak: start from today if active, otherwise from yesterday so streak stays alive until midnight
  let currentStreak = 0;
  let cursorOffset = activeDates.has(todayStr) ? 0 : activeDates.has(yesterdayStr) ? -1 : 1;
  if (cursorOffset <= 0) {
    while (activeDates.has(getLocalDateString(offsetDate(now, cursorOffset)))) {
      currentStreak += 1;
      cursorOffset -= 1;
    }
  }

  // Longest streak across all recorded dates
  const sortedDates = Array.from(activeDates).sort();
  let longestStreak = 0;
  let run = 0;
  let prevTime: number | null = null;

  for (const ds of sortedDates) {
    const [y, m, d] = ds.split('-').map(Number);
    if (!y || !m || !d) continue;
    const t = Date.UTC(y, m - 1, d);
    if (prevTime !== null && t - prevTime === 86400000) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevTime = t;
  }

  const last7Days: DayActivity[] = [];
  for (let i = -6; i <= 0; i++) {
    const d = offsetDate(now, i);
    const ds = getLocalDateString(d);
    last7Days.push({
      date: ds,
      label: DAY_LABELS_ID[d.getDay()],
      active: activeDates.has(ds),
      isToday: ds === todayStr,
      minutes: minutesByDate.get(ds) || 0,
    });
  }

  return { currentStreak, longestStreak, last7Days };
}

export function computeTodayMinutes(
  sessions: LocalSpeakingSession[],
  now = new Date()
): number {
  const todayStr = getLocalDateString(now);
  const totalSec = sessions
    .filter((s) => s.local_date === todayStr)
    .reduce((acc, s) => acc + Math.max(0, s.duration_sec || 0), 0);
  if (totalSec === 0) return 0;
  return Math.max(1, Math.round(totalSec / 60));
}

export function computeWeakestSkill(
  sessions: LocalSpeakingSession[]
): WeakestSkillInsight | null {
  const scored = sessions.filter(
    (s) => s.eval_status === 'completed' && s.subscores_json !== null
  );
  if (scored.length === 0) return null;

  const keys: SkillKey[] = ['fluency', 'lexical', 'grammar', 'coherence'];
  const averages = {} as Record<SkillKey, number>;

  for (const k of keys) {
    const sum = scored.reduce((acc, s) => acc + (s.subscores_json?.[k] ?? 0), 0);
    averages[k] = Number((sum / scored.length).toFixed(1));
  }

  let weakest: SkillKey = keys[0];
  for (const k of keys.slice(1)) {
    if (averages[k] < averages[weakest]) {
      weakest = k;
    }
  }

  const meta = SKILL_META[weakest];
  return {
    key: weakest,
    label: meta.label,
    avgScore: averages[weakest],
    tip: meta.tip,
    ctaLabel: meta.ctaLabel,
    ctaHref: meta.ctaHref,
    averages,
  };
}
