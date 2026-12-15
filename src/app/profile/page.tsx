'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ChevronDown,
  Cloud,
  LogOut,
  RotateCcw,
  Shield,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { clearLocalUserData, db, getUserPrefs, saveUserPrefs } from '@/lib/db';
import { computeStreak } from '@/lib/analytics';
import { getProfileBorderClass, getShopState, type ProfileBorderId } from '@/lib/shop';
import { playPop } from '@/lib/sfx';
import {
  DAILY_TARGETS,
  type AiPersona,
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
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';

type ProfileTab = 'profile' | 'privacy';
type PrefSection = 'level' | 'goal' | 'persona' | 'interests' | 'target' | 'helpLang' | null;

const PERSONA_LABELS: Record<AiPersona, { label: string; desc: string }> = {
  baik: { label: 'Baik', desc: 'Ramah, sabar, & menyemangati' },
  netral: { label: 'Netral', desc: 'Lugas seperti penguji IELTS' },
  sarkas: { label: 'Sarkas', desc: 'Pedas & nyindir jenaka' },
  marah: { label: 'Marah', desc: 'Galak & tegas ala pelatih keras' },
};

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

export default function ProfilePage() {
  const router = useRouter();
  const [tab, setTab] = useState<ProfileTab>('profile');
  const [openPref, setOpenPref] = useState<PrefSection>(null);
  const [showManageAccount, setShowManageAccount] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [lastSyncText, setLastSyncText] = useState<string | null>(null);
  const [stats, setStats] = useState({ streak: 0, band: '—', level: 'B1', vocabCount: 0 });

  const [level, setLevel] = useState<LearnerLevel>('B1');
  const [goal, setGoal] = useState('Ngobrol Santai');
  const [interests, setInterests] = useState<string[]>([]);
  const [dailyTargetMin, setDailyTargetMin] = useState<DailyTargetMin>(10);
  const [helpLang, setHelpLang] = useState<HelpLang>('id');
  const [persona, setPersona] = useState<AiPersona>('baik');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsMsg, setPrefsMsg] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [equippedBorder, setEquippedBorder] = useState<ProfileBorderId>('border-none');

  useEffect(() => {
    const syncBorder = () => setEquippedBorder(getShopState().equippedBorder);
    syncBorder();
    window.addEventListener('ngocehin:shop-updated', syncBorder);
    return () => window.removeEventListener('ngocehin:shop-updated', syncBorder);
  }, []);

  const loadAll = useCallback(async () => {
    const [sessions, vocabCount, prefs] = await Promise.all([
      db.speaking_sessions.toArray(),
      db.vocab_items.count(),
      getUserPrefs(),
    ]);
    const streak = computeStreak(sessions).currentStreak;
    const completed = sessions.filter(
      (s) => s.eval_status === 'completed' && s.overall_band !== null
    );
    const band =
      completed.length > 0
        ? (
            completed.reduce((acc, s) => acc + (s.overall_band || 0), 0) / completed.length
          ).toFixed(1)
        : '—';
    setStats({ streak, band, level: prefs.level, vocabCount });
    setLevel(prefs.level);
    setGoal(prefs.goal || 'Ngobrol Santai');
    setInterests(prefs.interests || []);
    setDailyTargetMin(prefs.dailyTargetMin || 10);
    setHelpLang(prefs.helpLang || 'id');
    setPersona(prefs.persona || 'baik');

    if (typeof window !== 'undefined') {
      const raw = window.localStorage.getItem('sp_last_sync_at');
      if (raw) {
        const d = new Date(raw);
        if (!Number.isNaN(d.getTime())) {
          setLastSyncText(
            d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
          );
        }
      }
    }
  }, []);

  useEffect(() => {
    void loadAll();
    const unsub = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    const onSynced = () => void loadAll();
    window.addEventListener('ngocehin:synced', onSynced);
    return () => {
      unsub();
      window.removeEventListener('ngocehin:synced', onSynced);
    };
  }, [loadAll]);

  function toggleInterest(item: string) {
    setInterests((prev) => {
      if (prev.includes(item)) return prev.filter((x) => x !== item);
      if (prev.length >= 6) return prev;
      return [...prev, item];
    });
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
      await loadAll();
      setAuthMsg(`Tersinkron (${uploaded} diunggah, ${downloaded} diunduh).`);
      window.dispatchEvent(new CustomEvent('ngocehin:synced'));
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

  async function handleSavePrefs() {
    setSavingPrefs(true);
    setPrefsMsg(null);
    try {
      await saveUserPrefs({ level, goal, interests, dailyTargetMin, helpLang, persona });
      setStats((s) => ({ ...s, level }));
      setOpenPref(null);
      setPrefsMsg('Preferensi latihan disimpan.');
    } finally {
      setSavingPrefs(false);
    }
  }

  async function handleResetOnboarding() {
    await saveUserPrefs({ onboarded: false });
    router.replace('/onboarding');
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

  const togglePref = (section: Exclude<PrefSection, null>) =>
    setOpenPref((prev) => (prev === section ? null : section));

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-[#F8FAFC] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            onClick={() => playPop()}
            aria-label="Kembali ke beranda"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-xl font-extrabold text-[#0F172A]">Profil</h1>
        </div>
        <Link
          href="/shop"
          onClick={() => playPop()}
          className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200 transition active:scale-95"
        >
          <ShoppingBag className="h-3.5 w-3.5 text-amber-600" />
          Toko &amp; Kustom
        </Link>
      </div>

      {/* 2-Tab Switcher */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-bold">
        {(
          [
            ['profile', 'Profil'],
            ['privacy', 'Privasi & Akun'],
          ] as Array<[ProfileTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-xl py-2 transition ${
              tab === key ? 'bg-white text-[#0284C7] shadow-xs' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'profile' ? (
        <div className="flex flex-col gap-4">
          {/* Akun Google */}
          {!authReady ? (
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-5 text-center text-xs text-slate-500 shadow-xs">
              Memuat akun...
            </div>
          ) : user ? (
            <div className="flex flex-col gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex items-center gap-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profil Google'}
                    referrerPolicy="no-referrer"
                    className={`h-12 w-12 shrink-0 rounded-full object-cover ${getProfileBorderClass(equippedBorder)}`}
                  />
                ) : (
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-base font-extrabold text-[#0284C7] ${getProfileBorderClass(equippedBorder)}`}
                  >
                    {(user.displayName || user.email || 'G')[0].toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-extrabold text-[#0F172A]">
                    {user.displayName || 'Akun Google'}
                  </p>
                  <p className="truncate text-xs text-slate-500">{user.email}</p>
                  <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">
                    Cloud Sync aktif{lastSyncText ? ` · ${lastSyncText}` : ''}
                  </p>
                </div>
              </div>
              {authMsg && <p className="text-xs font-semibold text-[#0369A1]">{authMsg}</p>}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="flex items-start gap-3 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/50 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0284C7] shadow-xs">
                  <Cloud className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-[#0F172A]">Mode Tamu</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                    Login untuk menyimpan progress, streak, dan kosakata ke akun Google.
                  </p>
                </div>
              </div>
              {authMsg && <p className="text-xs font-semibold text-[#0369A1]">{authMsg}</p>}
              <GoogleSignInButton loading={authBusy} onClick={() => void handleSignIn()} />
            </div>
          )}

          {/* 3 Angka Kunci */}
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500">Streak</p>
              <p className="mt-1 text-base font-extrabold text-[#0F172A]">{stats.streak} hari</p>
            </div>
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500">Estimasi</p>
              <p className="mt-1 text-base font-extrabold text-[#0284C7]">
                {stats.band} · {stats.level}
              </p>
            </div>
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
              <p className="text-[10px] font-bold uppercase text-slate-500">Kosakata</p>
              <p className="mt-1 text-base font-extrabold text-[#0F172A]">
                {stats.vocabCount} kata
              </p>
            </div>
          </div>

          {/* Preferensi Latihan (ringkas, di halaman awal Profil) */}
          <div className="flex flex-col gap-3">
            <section className="divide-y divide-slate-100 rounded-3xl border border-[#E2E8F0] bg-white px-4 shadow-xs">
              {/* Level */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => togglePref('level')}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-700">Level Bahasa Inggris</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                    {level}
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        openPref === 'level' ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {openPref === 'level' && (
                  <div className="mt-2.5 flex flex-col gap-2.5 rounded-2xl bg-[#F8FAFC] p-3">
                    <p className="text-xs text-slate-600">
                      Level CEFR ditentukan secara resmi melalui Tes Level (5, 15, atau 30 menit).
                      {typeof window !== 'undefined' &&
                      window.localStorage.getItem('ngocehin_last_level_test_at')
                        ? ` Tes terakhir: ${new Date(
                            window.localStorage.getItem('ngocehin_last_level_test_at') || ''
                          ).toLocaleDateString('id-ID')}.`
                        : ''}
                    </p>
                    <Link
                      href="/level-test?from=profile"
                      onClick={() => playPop()}
                      className="inline-flex items-center justify-center rounded-2xl bg-[#0284C7] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs active:scale-[0.98] transition"
                    >
                      Ikuti Tes Level
                    </Link>
                  </div>
                )}
              </div>

              {/* Tujuan */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => togglePref('goal')}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-700">Tujuan Belajar</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                    {goal}
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        openPref === 'goal' ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {openPref === 'goal' && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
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
                )}
              </div>

              {/* Karakter Partner AI */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => togglePref('persona')}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-700">Karakter Partner AI</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                    {PERSONA_LABELS[persona].label}
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        openPref === 'persona' ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {openPref === 'persona' && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {(Object.keys(PERSONA_LABELS) as AiPersona[]).map((key) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPersona(key)}
                        className={`rounded-2xl px-3 py-2 text-left transition ${
                          persona === key
                            ? 'bg-[#0284C7] text-white shadow-xs'
                            : 'border border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <p className="text-xs font-extrabold">{PERSONA_LABELS[key].label}</p>
                        <p
                          className={`mt-0.5 text-[10px] ${
                            persona === key ? 'text-white/85' : 'text-slate-500'
                          }`}
                        >
                          {PERSONA_LABELS[key].desc}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Topik Minat */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => togglePref('interests')}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-700">Topik Minat</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                    {interests.length} dipilih
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        openPref === 'interests' ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {openPref === 'interests' && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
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
                )}
              </div>

              {/* Target Harian */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => togglePref('target')}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-700">Target Harian</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                    {dailyTargetMin} mnt
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        openPref === 'target' ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {openPref === 'target' && (
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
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
                )}
              </div>

              {/* Bahasa Bantuan */}
              <div className="py-3">
                <button
                  type="button"
                  onClick={() => togglePref('helpLang')}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-bold text-slate-700">Bahasa Bantuan</span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0284C7]">
                    {helpLang === 'id' ? 'Indonesia' : 'Full Inggris'}
                    <ChevronDown
                      className={`h-4 w-4 text-slate-400 transition-transform ${
                        openPref === 'helpLang' ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {openPref === 'helpLang' && (
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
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
                )}
              </div>
            </section>

            {prefsMsg && <p className="px-1 text-xs font-semibold text-emerald-700">{prefsMsg}</p>}

            <button
              type="button"
              disabled={savingPrefs}
              onClick={() => void handleSavePrefs()}
              className="w-full rounded-2xl bg-[#0284C7] py-3 text-sm font-extrabold text-white shadow-xs active:scale-[0.98] transition disabled:opacity-60"
            >
              {savingPrefs ? 'Menyimpan...' : 'Simpan Preferensi'}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {/* Privasi & Kelola Akun */}
          <section className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-[#0369A1]">
                <Shield className="h-3.5 w-3.5" /> Privasi &amp; Akun
              </p>
              <div className="flex gap-3 text-xs font-semibold text-[#0284C7]">
                <Link href="/privacy" className="underline">
                  Privasi
                </Link>
                <Link href="/terms" className="underline">
                  Ketentuan
                </Link>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void handleResetOnboarding()}
              className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] py-2.5 text-xs font-bold text-slate-700 active:scale-[0.98] transition"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#0284C7]" />
              Ulangi Setup Awal
            </button>

            <button
              type="button"
              onClick={() => {
                setShowManageAccount((v) => !v);
                setConfirmDelete(false);
              }}
              className="mt-2.5 flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs font-bold text-slate-700"
            >
              <span>Kelola Akun</span>
              <ChevronDown
                className={`h-4 w-4 text-slate-400 transition-transform ${
                  showManageAccount ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showManageAccount && (
              <div className="mt-2.5 flex flex-col gap-2 border-t border-slate-100 pt-2.5">
                {user && (
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700 active:scale-[0.98] transition disabled:opacity-60"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Keluar dari Akun
                  </button>
                )}

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-extrabold text-rose-700 active:scale-[0.98] transition"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Hapus Semua Data Saya
                  </button>
                ) : (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3">
                    <p className="text-xs font-semibold text-rose-900">
                      Semua riwayat sesi, kosakata, dan data cloud (jika login) akan dihapus
                      permanen.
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
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
