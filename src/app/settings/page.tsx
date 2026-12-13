'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { z } from 'zod';
import {
  ArrowLeft,
  Download,
  LogOut,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
} from 'lucide-react';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';
import {
  clearLocalUserData,
  db,
  getUserPrefs,
  saveUserPrefs,
  type LocalSpeakingSession,
  type LocalVocabItem,
} from '@/lib/db';
import {
  DAILY_TARGETS,
  HELP_LANGS,
  LEARNER_LEVELS,
  SESSION_MODES,
  evaluationOutputSchema,
  normalizeLearnerLevel,
  sanitizeTopic,
  transcriptTurnSchema,
  vadMetricsSchema,
  type DailyTargetMin,
  type HelpLang,
  type LearnerLevel,
} from '@/lib/schemas';
import {
  deleteAccountData,
  isFirebaseConfigured,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  syncAllWithCloud,
} from '@/lib/firebase';

const GOALS = ['Ngobrol Santai', 'Kerja & Wawancara', 'Persiapan IELTS', 'Traveling'];
const INTEREST_OPTIONS = [
  'Film & serial',
  'Musik',
  'Traveling',
  'Bisnis & karier',
  'Teknologi',
  'Olahraga',
  'Game',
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

export default function SettingsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);

  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [goal, setGoal] = useState<string>('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);
  const [dailyTargetMin, setDailyTargetMin] = useState<DailyTargetMin>(10);
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState<string | null>(null);

  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void getUserPrefs().then((p) => {
      setLevel(p.level);
      setGoal(p.goal || 'Ngobrol Santai');
      setInterests(p.interests || []);
      setDailyTargetMin(p.dailyTargetMin || 10);
      setHelpLang(p.helpLang);
    });
    return subscribeAuthState(setUser);
  }, []);

  function toggleInterest(item: string) {
    setInterests((prev) =>
      prev.includes(item)
        ? prev.filter((x) => x !== item)
        : prev.length < 6
          ? [...prev, item]
          : prev
    );
  }

  async function handleSavePrefs() {
    setSavingPrefs(true);
    setPrefsMsg(null);
    try {
      await saveUserPrefs({ level, goal, interests, dailyTargetMin, helpLang });
      setPrefsMsg('Preferensi latihan disimpan.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleSignIn() {
    if (!isFirebaseConfigured()) {
      setAuthMsg('Login Google belum dikonfigurasi di server.');
      return;
    }
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      const signedIn = await signInWithGoogle();
      const { uploaded, downloaded } = await syncAllWithCloud(signedIn.uid);
      const p = await getUserPrefs();
      setLevel(p.level);
      setGoal(p.goal || 'Ngobrol Santai');
      setInterests(p.interests || []);
      setDailyTargetMin(p.dailyTargetMin || 10);
      setHelpLang(p.helpLang);
      setAuthMsg(`Tersinkron (${uploaded} diunggah, ${downloaded} diunduh).`);
    } catch {
      setAuthMsg('Login Google dibatalkan atau gagal.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleLogout() {
    setAuthBusy(true);
    try {
      await signOutGoogle();
      await clearLocalUserData();
      router.replace('/onboarding');
    } finally {
      setAuthBusy(false);
    }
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
      setBackupMsg(`Berhasil memulihkan ${importedSessions} sesi & ${importedVocab} kosakata baru.`);
    } catch {
      setBackupMsg('File cadangan tidak valid. Pastikan memakai file JSON dari Ngocehin.');
    } finally {
      e.target.value = '';
    }
  }

  async function handleDeleteAllData() {
    setDeleting(true);
    try {
      if (user) {
        await deleteAccountData(user.uid);
      } else {
        await clearLocalUserData();
      }
      router.replace('/onboarding');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-[#F8FAFC] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center gap-3">
        <Link
          href="/profile"
          aria-label="Kembali ke profil"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-xl font-extrabold text-[#0F172A]">Pengaturan</h1>
      </div>

      {/* Akun Google */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">Akun Google</p>
        {user ? (
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-[#0F172A]">
                {user.displayName || 'Akun Google'}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              disabled={authBusy}
              onClick={() => void handleLogout()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2 text-xs font-bold text-slate-700 active:scale-95 transition disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              Keluar
            </button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <p className="text-xs text-slate-600">Masuk agar data tersinkron ke Google.</p>
            <GoogleSignInButton loading={authBusy} onClick={() => void handleSignIn()} />
          </div>
        )}
        {authMsg && <p className="mt-2 text-xs font-semibold text-[#0369A1]">{authMsg}</p>}
      </section>

      {/* Preferensi Latihan */}
      <section className="flex flex-col gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
          Preferensi Latihan
        </p>

        <div>
          <p className="mb-2 text-xs font-bold text-slate-600">Level Bahasa Inggris</p>
          <div className="grid grid-cols-5 gap-2">
            {LEARNER_LEVELS.map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setLevel(val)}
                className={`rounded-2xl py-2 text-xs font-extrabold transition ${
                  level === val
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {val}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold text-slate-600">Tujuan Belajar</p>
          <div className="grid grid-cols-2 gap-2">
            {GOALS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGoal(g)}
                className={`rounded-2xl px-3 py-2 text-xs font-bold transition ${
                  goal === g
                    ? 'bg-[#0284C7] text-white shadow-xs'
                    : 'border border-slate-200 bg-slate-50 text-slate-700'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-2 text-xs font-bold text-slate-600">Topik Minat (maks 6)</p>
          <div className="flex flex-wrap gap-1.5">
            {INTEREST_OPTIONS.map((item) => {
              const active = interests.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => toggleInterest(item)}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    active
                      ? 'bg-[#0284C7] text-white'
                      : 'border border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  {item}
                </button>
              );
            })}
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
                className={`rounded-2xl py-2 text-xs font-extrabold transition ${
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
                className={`rounded-2xl py-2 text-xs font-extrabold transition ${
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

        {prefsMsg && <p className="text-xs font-semibold text-emerald-700">{prefsMsg}</p>}

        <button
          type="button"
          disabled={savingPrefs}
          onClick={() => void handleSavePrefs()}
          className="w-full rounded-2xl bg-[#0284C7] py-3 text-sm font-extrabold text-white shadow-xs active:scale-[0.98] transition disabled:opacity-60"
        >
          {savingPrefs ? 'Menyimpan...' : 'Simpan Preferensi'}
        </button>
      </section>

      {/* Data & Cadangan */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <p className="text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
          Data &amp; Cadangan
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
        {backupMsg && <p className="mt-2 text-xs font-semibold text-[#0369A1]">{backupMsg}</p>}

        <button
          type="button"
          onClick={() => void handleResetOnboarding()}
          className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 active:scale-[0.98] transition"
        >
          <RotateCcw className="h-3.5 w-3.5 text-[#0284C7]" />
          Ulangi Setup Awal
        </button>
      </section>

      {/* Privasi & Hapus Data */}
      <section className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
        <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
          <Shield className="h-3.5 w-3.5" /> Privasi &amp; Akun
        </p>
        <div className="mt-2.5 flex gap-4 text-xs font-semibold text-[#0284C7]">
          <Link href="/privacy" className="underline">
            Kebijakan Privasi
          </Link>
          <Link href="/terms" className="underline">
            Ketentuan Layanan
          </Link>
        </div>

        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-extrabold text-rose-700 active:scale-[0.98] transition"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Hapus Semua Data Saya
          </button>
        ) : (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs font-semibold text-rose-900">
              Semua riwayat sesi, kosakata, dan data cloud (jika login) akan dihapus permanen.
            </p>
            <div className="mt-2.5 flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleDeleteAllData()}
                className="flex-1 rounded-xl bg-rose-600 py-2 text-xs font-extrabold text-white disabled:opacity-60"
              >
                {deleting ? 'Menghapus...' : 'Ya, Hapus Permanen'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700"
              >
                Batal
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
