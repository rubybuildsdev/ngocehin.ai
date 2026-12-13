'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from 'firebase/auth';
import { ArrowLeft, Cloud, LogOut, RefreshCw, Settings } from 'lucide-react';
import { clearLocalUserData, db, getUserPrefs } from '@/lib/db';
import { computeStreak } from '@/lib/analytics';
import {
  isFirebaseConfigured,
  signInWithGoogle,
  signOutGoogle,
  subscribeAuthState,
  syncAllWithCloud,
} from '@/lib/firebase';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [lastSyncText, setLastSyncText] = useState<string | null>(null);
  const [stats, setStats] = useState({ streak: 0, band: '—', level: 'B1', vocabCount: 0 });

  const loadStats = useCallback(async () => {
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
  }, []);

  useEffect(() => {
    void loadStats();
    return subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
  }, [loadStats]);

  async function handleSignIn() {
    if (!isFirebaseConfigured()) {
      setMsg('Login Google belum dikonfigurasi di server.');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const signedIn = await signInWithGoogle();
      const { uploaded, downloaded } = await syncAllWithCloud(signedIn.uid);
      await loadStats();
      setMsg(`Tersinkron (${uploaded} diunggah, ${downloaded} diunduh).`);
      window.dispatchEvent(new CustomEvent('ngocehin:synced'));
    } catch {
      setMsg('Login Google dibatalkan atau gagal.');
    } finally {
      setBusy(false);
    }
  }

  async function handleSync() {
    if (!user) return;
    setBusy(true);
    setMsg(null);
    try {
      const { uploaded, downloaded } = await syncAllWithCloud(user.uid);
      await loadStats();
      setMsg(`Tersinkron (${uploaded} diunggah, ${downloaded} diunduh).`);
      window.dispatchEvent(new CustomEvent('ngocehin:synced'));
    } catch {
      setMsg('Gagal sinkronisasi. Cek koneksi internet.');
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    setBusy(true);
    try {
      await signOutGoogle();
      await clearLocalUserData();
      router.replace('/onboarding');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col gap-4 bg-[#F8FAFC] px-4 pb-[calc(3rem+env(safe-area-inset-bottom))] pt-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            aria-label="Kembali ke beranda"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-xl font-extrabold text-[#0F172A]">Profil Akun</h1>
        </div>
        <Link
          href="/settings"
          aria-label="Pengaturan"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-xs active:scale-95 transition"
        >
          <Settings className="h-4 w-4" />
        </Link>
      </div>

      {!authReady ? (
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center text-xs text-slate-500 shadow-xs">
          Memuat profil...
        </div>
      ) : user ? (
        <div className="flex flex-col gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'Profil Google'}
                referrerPolicy="no-referrer"
                className="h-14 w-14 shrink-0 rounded-full border border-slate-200 object-cover"
              />
            ) : (
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-lg font-extrabold text-[#0284C7]">
                {(user.displayName || user.email || 'G')[0].toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-extrabold text-[#0F172A]">
                {user.displayName || 'Akun Google'}
              </p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-600">
                Cloud Sync aktif{lastSyncText ? ` · ${lastSyncText}` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-[#F8FAFC] p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Streak</p>
              <p className="mt-0.5 text-sm font-extrabold text-[#0F172A]">{stats.streak} hari</p>
            </div>
            <div className="rounded-2xl bg-[#F8FAFC] p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Estimasi</p>
              <p className="mt-0.5 text-sm font-extrabold text-[#0284C7]">
                {stats.band} · {stats.level}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8FAFC] p-3">
              <p className="text-[10px] font-bold uppercase text-slate-500">Kosakata</p>
              <p className="mt-0.5 text-sm font-extrabold text-[#0F172A]">
                {stats.vocabCount} kata
              </p>
            </div>
          </div>

          {msg && <p className="text-xs font-semibold text-[#0369A1]">{msg}</p>}

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleSync()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white shadow-xs active:scale-[0.98] transition disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />
              Sinkronkan Sekarang
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleLogout()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white py-3 text-sm font-bold text-slate-700 active:scale-[0.98] transition disabled:opacity-60"
            >
              <LogOut className="h-4 w-4" />
              Keluar
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div className="flex items-start gap-3 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/50 p-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0284C7] shadow-xs">
              <Cloud className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-extrabold text-[#0F172A]">Mode Tamu</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                Login untuk menyimpan progress, streak, dan kosakata ke akun Google.
              </p>
            </div>
          </div>

          {msg && <p className="text-xs font-semibold text-[#0369A1]">{msg}</p>}

          <GoogleSignInButton loading={busy} onClick={() => void handleSignIn()} />
        </div>
      )}
    </div>
  );
}
