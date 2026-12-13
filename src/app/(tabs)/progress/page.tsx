'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Cloud,
  Download,
  Flame,
  LogOut,
  RefreshCw,
  RotateCcw,
  Target,
  Upload,
} from 'lucide-react';
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  syncAllWithCloud,
} from '@/lib/firebase';
import { z } from 'zod';
import {
  db,
  getUserPrefs,
  saveUserPrefs,
  type LocalSpeakingSession,
  type LocalVocabItem,
} from '@/lib/db';
import {
  DAILY_TARGETS,
  HELP_LANGS,
  SESSION_MODES,
  evaluationOutputSchema,
  normalizeLearnerLevel,
  sanitizeTopic,
  transcriptTurnSchema,
  vadMetricsSchema,
} from '@/lib/schemas';
import {
  computeStreak,
  computeTodayMinutes,
  computeWeakestSkill,
  type SkillKey,
} from '@/lib/analytics';

const SKILL_SHORT: Array<[SkillKey, string]> = [
  ['fluency', 'Fluency'],
  ['lexical', 'Lexical'],
  ['grammar', 'Grammar'],
  ['coherence', 'Coherence'],
];

const backupSessionSchema = z.object({
  id: z.string().min(1),
  mode: z.enum(SESSION_MODES).catch('classic_chat'),
  topic: z.string().min(1).catch('Free Talk'),
  duration_sec: z.number().finite().nonnegative().catch(60),
  local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  tz: z.string().min(1).catch('Asia/Jakarta'),
  vad_metrics_json: vadMetricsSchema.catch({
    speakingTimeSec: 0,
    pauseCount: 0,
    longestPauseSec: 0,
  }),
  transcript_json: z.array(transcriptTurnSchema).catch([]),
  eval_status: z.enum(['pending_eval', 'completed', 'failed']).catch('pending_eval'),
  overall_band: z.number().min(0).max(9).nullable().catch(null),
  cefr_level: z.string().nullable().catch(null),
  confidence: z.enum(['low', 'medium', 'high']).nullable().catch(null),
  off_topic: z.boolean().optional(),
  subscores_json: evaluationOutputSchema.shape.subscores.nullable().catch(null),
  feedback_json: evaluationOutputSchema
    .pick({
      strengths: true,
      areas_for_improvement: true,
      corrections: true,
      extracted_vocab: true,
    })
    .nullable()
    .catch(null),
  model_version: z.string().nullable().catch(null),
  prompt_version: z.string().nullable().catch(null),
  created_at: z.string().min(1).catch(() => new Date().toISOString()),
});

const backupVocabSchema = z.object({
  id: z.string().min(1),
  word: z.string().trim().min(1).transform((w) => w.toLowerCase()),
  phonetic: z.string().catch(''),
  meaning_id: z.string().min(1),
  example_sentence: z.string().catch(''),
  source_session_id: z.string().nullable().catch(null),
  interval_step: z.number().int().min(0).max(4).catch(0),
  mastery_pct: z.number().min(0).max(100).catch(10),
  next_review_at: z.string().min(1).catch(() => new Date().toISOString()),
  created_at: z.string().min(1).catch(() => new Date().toISOString()),
});

const backupPrefsSchema = z.object({
  level: z.unknown().optional(),
  dailyTargetMin: z.number().optional(),
  helpLang: z.enum(HELP_LANGS).optional(),
  goal: z.string().optional(),
  interests: z.array(z.string()).max(6).optional(),
});

export default function ProgressPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sessions, setSessions] = useState<LocalSpeakingSession[]>([]);
  const [dailyTargetMin, setDailyTargetMin] = useState<number>(10);
  const [loading, setLoading] = useState(true);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const [list, prefs] = await Promise.all([
      db.speaking_sessions.orderBy('created_at').reverse().toArray(),
      getUserPrefs(),
    ]);
    setSessions(list);
    setDailyTargetMin(prefs.dailyTargetMin || 10);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    return subscribeAuthState((nextUser) => {
      setUser(nextUser);
    });
  }, []);

  async function handleGoogleSignIn() {
    if (!isFirebaseConfigured()) {
      setSyncMsg('Login Google belum dikonfigurasi di environment server.');
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    try {
      const signedInUser = await signInWithGoogle();
      const { uploaded, downloaded } = await syncAllWithCloud(signedInUser.uid);
      await loadData();
      setSyncMsg(`Tersinkron (${uploaded} diunggah, ${downloaded} diunduh).`);
    } catch {
      setSyncMsg('Login Google dibatalkan atau gagal. Coba lagi.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleManualSync() {
    if (!user) return;
    setSyncing(true);
    setSyncMsg(null);
    try {
      const { uploaded, downloaded } = await syncAllWithCloud(user.uid);
      await loadData();
      setSyncMsg(`Tersinkron (${uploaded} diunggah, ${downloaded} diunduh).`);
    } catch {
      setSyncMsg('Gagal sinkronisasi ke cloud. Cek koneksi internetmu.');
    } finally {
      setSyncing(false);
    }
  }

  async function handleGoogleSignOut() {
    await signOutGoogle();
    setSyncMsg(null);
  }

  async function handleResetOnboarding() {
    await saveUserPrefs({ onboarded: false });
    router.replace('/onboarding');
  }

  async function handleExportBackup() {
    const [allSessions, allVocab, prefs] = await Promise.all([
      db.speaking_sessions.toArray(),
      db.vocab_items.toArray(),
      getUserPrefs(),
    ]);
    const payload = {
      app: 'Ngocehin',
      exportedAt: new Date().toISOString(),
      user_prefs: prefs,
      speaking_sessions: allSessions,
      vocab_items: allVocab,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ngocehin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMsg('Cadangan JSON berhasil diunduh.');
  }

  async function handleImportBackup(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text) as {
        speaking_sessions?: unknown[];
        vocab_items?: unknown[];
        user_prefs?: unknown;
      };

      let importedSessions = 0;
      let importedVocab = 0;

      await db.transaction('rw', db.speaking_sessions, db.vocab_items, async () => {
        if (Array.isArray(data.speaking_sessions)) {
          const validSessions: LocalSpeakingSession[] = [];
          for (const raw of data.speaking_sessions) {
            const parsed = backupSessionSchema.safeParse(raw);
            if (parsed.success) validSessions.push(parsed.data);
          }
          if (validSessions.length > 0) {
            const existingIds = new Set(await db.speaking_sessions.toCollection().primaryKeys());
            const toInsert = validSessions.filter((s) => !existingIds.has(s.id));
            if (toInsert.length > 0) {
              await db.speaking_sessions.bulkPut(toInsert);
              importedSessions = toInsert.length;
            }
          }
        }

        if (Array.isArray(data.vocab_items)) {
          const existingWords = new Set(
            (await db.vocab_items.toArray()).map((v) => v.word.toLowerCase())
          );
          const toInsert: LocalVocabItem[] = [];
          for (const raw of data.vocab_items) {
            const parsed = backupVocabSchema.safeParse(raw);
            if (!parsed.success) continue;
            if (!existingWords.has(parsed.data.word)) {
              existingWords.add(parsed.data.word);
              toInsert.push(parsed.data);
            }
          }
          if (toInsert.length > 0) {
            await db.vocab_items.bulkPut(toInsert);
            importedVocab = toInsert.length;
          }
        }
      });

      const prefsParsed = backupPrefsSchema.safeParse(data.user_prefs);
      if (prefsParsed.success) {
        const p = prefsParsed.data;
        const target = DAILY_TARGETS.find((m) => m === p.dailyTargetMin);
        const cleanGoal = p.goal ? sanitizeTopic(p.goal).slice(0, 50) : undefined;
        const cleanInterests = p.interests
          ?.map((item) => sanitizeTopic(item).slice(0, 40))
          .filter(Boolean);
        await saveUserPrefs({
          ...(p.level !== undefined ? { level: normalizeLearnerLevel(p.level) } : {}),
          ...(target !== undefined ? { dailyTargetMin: target } : {}),
          ...(p.helpLang !== undefined ? { helpLang: p.helpLang } : {}),
          ...(cleanGoal ? { goal: cleanGoal } : {}),
          ...(cleanInterests ? { interests: cleanInterests } : {}),
        });
      }
      await loadData();
      setBackupMsg(`Berhasil memulihkan ${importedSessions} sesi & ${importedVocab} kosakata baru.`);
    } catch {
      setBackupMsg('File cadangan tidak valid. Pastikan memakai file JSON dari Ngocehin.');
    } finally {
      e.target.value = '';
    }
  }

  const completed = useMemo(
    () => sessions.filter((s) => s.eval_status === 'completed' && s.overall_band !== null),
    [sessions]
  );
  const avgBand =
    completed.length > 0
      ? (
          completed.reduce((acc, s) => acc + (s.overall_band || 0), 0) / completed.length
        ).toFixed(1)
      : '—';

  const streak = useMemo(() => computeStreak(sessions), [sessions]);
  const todayMinutes = useMemo(() => computeTodayMinutes(sessions), [sessions]);
  const weakest = useMemo(() => computeWeakestSkill(sessions), [sessions]);
  const dailyPct = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyTargetMin)) * 100));

  return (
    <div className="flex flex-col gap-4 pb-24 pt-2">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-extrabold text-[#0F172A]">Progres</h1>
        <button
          type="button"
          onClick={() => void handleResetOnboarding()}
          className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 active:scale-95 transition"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#0284C7]" />
          Ulangi Setup
        </button>
      </div>

      {/* Akun Google & Sinkronisasi Cloud */}
      <div className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        {user ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profil Google'}
                    referrerPolicy="no-referrer"
                    className="h-10 w-10 shrink-0 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-sm font-extrabold text-[#0284C7]">
                    {(user.displayName || user.email || 'G')[0].toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#0F172A]">
                    {user.displayName || 'Akun Google'}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleGoogleSignOut()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-[11px] font-bold text-slate-600 active:scale-95 transition"
              >
                <LogOut className="h-3 w-3" />
                Keluar
              </button>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleManualSync()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#E0F2FE] py-2.5 text-xs font-extrabold text-[#0369A1] active:scale-[0.98] transition disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Menyinkronkan...' : 'Sinkronkan dengan Cloud'}
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
                <Cloud className="h-5 w-5" />
              </span>
              <div>
                <p className="text-xs font-extrabold text-[#0F172A]">Simpan ke Akun Google</p>
                <p className="text-[11px] text-slate-500">
                  Sinkronkan riwayat &amp; kosakata antar perangkat.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleGoogleSignIn()}
              className="shrink-0 rounded-2xl bg-[#0284C7] px-3.5 py-2 text-xs font-extrabold text-white shadow-xs active:scale-95 transition disabled:opacity-60"
            >
              {syncing ? 'Masuk...' : 'Masuk'}
            </button>
          </div>
        )}
        {syncMsg && <p className="mt-2 text-[11px] font-semibold text-[#0369A1]">{syncMsg}</p>}
      </div>

      {/* Kartu Streak Harian & 7 Hari Terakhir */}
      <div className="rounded-3xl border border-[#BAE6FD] bg-white p-4 shadow-xs">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
              <Flame className="h-6 w-6" />
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#0369A1]">
                Streak Harian
              </p>
              <p className="text-xl font-extrabold text-[#0F172A]">
                {streak.currentStreak} hari berturut-turut
              </p>
            </div>
          </div>
          <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1 text-[11px] font-bold text-slate-600">
            Rekor: {streak.longestStreak} hari
          </span>
        </div>

        {/* 7-day strip */}
        <div className="mt-4 grid grid-cols-7 gap-1.5 text-center">
          {streak.last7Days.map((d) => (
            <div key={d.date} className="flex flex-col items-center gap-1">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold transition ${
                  d.active
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : d.isToday
                      ? 'border-2 border-dashed border-[#38BDF8] bg-[#E0F2FE]/50 text-[#0369A1]'
                      : 'bg-slate-100 text-slate-400'
                }`}
              >
                {d.active ? <Check className="h-4 w-4" /> : d.label[0]}
              </span>
              <span
                className={`text-[10px] font-semibold ${
                  d.isToday ? 'text-[#0284C7]' : 'text-slate-500'
                }`}
              >
                {d.label}
              </span>
            </div>
          ))}
        </div>

        {/* Target Menit Hari Ini */}
        <div className="mt-4 rounded-2xl bg-[#F8FAFC] p-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="inline-flex items-center gap-1.5 text-[#0F172A]">
              <Target className="h-3.5 w-3.5 text-[#0284C7]" />
              Target hari ini
            </span>
            <span className="text-[#0369A1]">
              {todayMinutes} / {dailyTargetMin} menit
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                dailyPct >= 100 ? 'bg-emerald-500' : 'bg-[#0284C7]'
              }`}
              style={{ width: `${dailyPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Ringkasan KPI Sky & White */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl border border-sky-200 bg-[#E0F2FE] p-4 text-[#0F172A]">
          <p className="text-[11px] font-bold uppercase text-[#0369A1]">Total Sesi</p>
          <p className="mt-1 text-3xl font-extrabold">{sessions.length}</p>
          <p className="mt-0.5 text-[11px] text-slate-600">Tersimpan lokal</p>
        </div>
        <div className="rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="text-[11px] font-bold uppercase text-slate-500">Estimasi Band</p>
          <p className="mt-1 text-3xl font-extrabold text-[#0F172A]">{avgBand}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">Rata-rata sesi selesai</p>
        </div>
      </div>

      {/* Weakest Skill Insight */}
      {weakest && (
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#0369A1]">
              Fokus Peningkatan
            </span>
            <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-xs font-extrabold text-[#0369A1]">
              {weakest.label} · {weakest.avgScore.toFixed(1)}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-4 gap-2">
            {SKILL_SHORT.map(([key, label]) => {
              const val = weakest.averages[key];
              const isWeakest = key === weakest.key;
              return (
                <div
                  key={key}
                  className={`rounded-2xl p-2 text-center ${
                    isWeakest
                      ? 'border border-[#BAE6FD] bg-[#E0F2FE]/70'
                      : 'bg-[#F8FAFC]'
                  }`}
                >
                  <p className="text-[10px] font-semibold text-slate-500">{label}</p>
                  <p
                    className={`mt-0.5 text-sm font-extrabold ${
                      isWeakest ? 'text-[#0284C7]' : 'text-[#0F172A]'
                    }`}
                  >
                    {val.toFixed(1)}
                  </p>
                </div>
              );
            })}
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-600">
            {weakest.tip.replace(/\btab Talk\b/g, 'tab Ngobrol')}
          </p>
          <Link
            href={weakest.ctaHref}
            className="mt-3 inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]"
          >
            {weakest.ctaLabel.replace(/Latih di Tab Talk/g, 'Latih di Tab Ngobrol')}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Backup & Restore Data Lokal */}
      <div className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <p className="text-xs font-extrabold text-[#0F172A]">Cadangkan Data Lokal</p>
        <p className="mt-0.5 text-[11px] text-slate-500">
          Simpan atau pulihkan riwayat latihan dan Kosakata ke file JSON agar tidak hilang saat
          ganti browser.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 text-xs font-bold text-[#0F172A] active:scale-95 transition"
          >
            <Download className="h-3.5 w-3.5 text-[#0284C7]" />
            Ekspor JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] py-2.5 text-xs font-bold text-[#0F172A] active:scale-95 transition"
          >
            <Upload className="h-3.5 w-3.5 text-[#0284C7]" />
            Impor JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportBackup(e)}
            className="hidden"
          />
        </div>
        {backupMsg && (
          <p className="mt-2 text-[11px] font-semibold text-[#0369A1]">{backupMsg}</p>
        )}
      </div>

      {/* Riwayat Sesi */}
      <div className="flex flex-col gap-2.5">
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Riwayat Latihan</p>

        {loading ? (
          <p className="text-xs text-slate-500">Memuat riwayat...</p>
        ) : sessions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200/80 bg-white p-5 text-center text-sm text-slate-600">
            Belum ada sesi latihan. Mulai ngoceh di tab <strong>Ngobrol</strong>!
          </div>
        ) : (
          sessions.map((s) => (
            <Link
              key={s.id}
              href={`/results/${s.id}`}
              className="flex items-center justify-between rounded-3xl border border-slate-200/80 bg-white p-4 shadow-xs active:scale-[0.99]"
            >
              <div className="min-w-0 pr-2">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-[#0F172A]">{s.topic}</p>
                  {s.mode !== 'classic_chat' && (
                    <span className="shrink-0 rounded-full bg-[#0F172A] px-2 py-0.5 text-[9px] font-bold uppercase text-[#38BDF8]">
                      Arcade
                    </span>
                  )}
                </div>
                <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {Math.max(1, Math.round(s.duration_sec / 60))} mnt
                  </span>
                  <span>·</span>
                  <span>{s.local_date}</span>
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {s.eval_status === 'completed' && s.overall_band !== null ? (
                  <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-extrabold text-[#0369A1]">
                    {s.overall_band.toFixed(1)} · {s.cefr_level}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
                    <AlertTriangle className="h-3 w-3 text-[#0284C7]" /> Menunggu
                  </span>
                )}
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </div>
            </Link>
          ))
        )}
      </div>
    </div>
  );
}
