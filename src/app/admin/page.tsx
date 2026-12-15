'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Infinity as InfinityIcon,
  Lock,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  Zap,
} from 'lucide-react';
import { getUserPrefs, saveUserPrefs } from '@/lib/db';
import { LEARNER_LEVELS, type LearnerLevel } from '@/lib/schemas';
import { getShopState, saveShopState, SHOP_COSMETICS } from '@/lib/shop';
import { signInWithGoogle, subscribeAuthState } from '@/lib/firebase';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';
import type { AccountQuotaSnapshot } from '@/lib/rate-limit';
import { playCoin, playPop } from '@/lib/sfx';

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

function formatVisitTime(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getReadableAccountName(acc: AccountQuotaSnapshot): {
  title: string;
  subtitle: string;
  isGuest: boolean;
} {
  const isGuest = acc.accountKey.startsWith('dev:');
  if (!isGuest) {
    return {
      title: acc.displayName || acc.email || acc.accountKey,
      subtitle: acc.email && acc.displayName ? acc.email : acc.accountKey,
      isGuest: false,
    };
  }
  const shortId = acc.accountKey.slice(4, 10).toUpperCase();
  return {
    title: `Tamu #${shortId}`,
    subtitle: `ID Perangkat: ${acc.accountKey.slice(4, 16)}…`,
    isGuest: true,
  };
}

export default function AdminQuotaPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [accounts, setAccounts] = useState<AccountQuotaSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [customMinByKey, setCustomMinByKey] = useState<Record<string, string>>({});
  const [customXpByKey, setCustomXpByKey] = useState<Record<string, string>>({});
  const [devLevel, setDevLevel] = useState<LearnerLevel>('B1');
  const [devMsg, setDevMsg] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AccountQuotaSnapshot | null>(null);

  const fetchAccounts = useCallback(async (currentUser: User | null) => {
    if (!currentUser) {
      setAuthorized(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/admin/quota', {
        headers: { Authorization: `Bearer ${idToken}` },
        cache: 'no-store',
      });
      if (res.status === 401 || res.status === 403) {
        setAuthorized(false);
        setError('Akun Google ini tidak terdaftar di ADMIN_EMAILS.');
        return;
      }
      if (!res.ok) {
        setError('Gagal memuat daftar akun.');
        return;
      }
      const data = (await res.json()) as { accounts: AccountQuotaSnapshot[] };
      setAccounts(data.accounts || []);
      setAuthorized(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void getUserPrefs().then((p) => setDevLevel(p.level));
    return subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void fetchAccounts(nextUser);
    });
  }, [fetchAccounts]);

  async function runAction(payload: {
    action: 'override' | 'reset' | 'delete';
    accountKey: string;
    dailyMinutesLimit?: number;
    unlimited?: boolean;
    blocked?: boolean;
    xpBonus?: number;
  }) {
    if (!user) return;
    playPop();
    setLoading(true);
    setError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/admin/quota', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        setError('Gagal memperbarui data akun.');
        return;
      }
      if (payload.action === 'delete') {
        setAccounts((prev) => prev.filter((a) => a.accountKey !== payload.accountKey));
        setDeleteTarget(null);
        return;
      }
      const data = (await res.json()) as { account: AccountQuotaSnapshot };
      setAccounts((prev) =>
        prev.map((a) => (a.accountKey === data.account.accountKey ? data.account : a))
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleSetLocalLevel(lvl: LearnerLevel) {
    playPop();
    setDevLevel(lvl);
    await saveUserPrefs({ level: lvl });
    setDevMsg(`Level perangkat ini diubah ke ${lvl}.`);
  }

  function handleUnlockAllShop() {
    playCoin();
    const current = getShopState();
    saveShopState({
      ...current,
      unlockedIds: SHOP_COSMETICS.map((i) => i.id),
    });
    setDevMsg('Semua item Toko (skin, aksesori, border) terbuka di perangkat ini!');
  }

  function handleResetLocalShopAndLessons() {
    playPop();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('ngocehin_shop_state');
      window.localStorage.removeItem('ngocehin_lesson_progress_v2');
      window.localStorage.removeItem('ngocehin_completed_lessons');
      window.dispatchEvent(new CustomEvent('ngocehin:shop-updated'));
    }
    setDevMsg('Progress pelajaran & Toko di perangkat ini direset.');
  }

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        (a.email || '').toLowerCase().includes(q) ||
        (a.displayName || '').toLowerCase().includes(q) ||
        a.accountKey.toLowerCase().includes(q)
    );
  }, [accounts, searchQuery]);

  const unlimitedCount = accounts.filter((a) => a.unlimited).length;
  const blockedCount = accounts.filter((a) => a.blocked).length;

  return (
    <div className="mx-auto min-h-dvh max-w-2xl bg-[#F8FAFC] px-4 py-6 text-[#0F172A]">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="text-lg font-extrabold">Kontrol Developer</h1>
            <p className="text-xs text-slate-500">
              Atur kuota, XP, level, &amp; semua akun pengguna.
            </p>
          </div>
        </div>
        {authorized && (
          <button
            type="button"
            onClick={() => void fetchAccounts(user)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )}
      </div>

      {!authReady ? (
        <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
          Memeriksa autentikasi...
        </div>
      ) : !user ? (
        <div className="mt-8 flex flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <Lock className="h-8 w-8 text-[#0284C7]" />
          <div>
            <h2 className="text-base font-bold">Login Developer Diperlukan</h2>
            <p className="mt-1 text-xs text-slate-500">
              Masuk dengan akun Google yang terdaftar di `ADMIN_EMAILS`.
            </p>
          </div>
          <GoogleSignInButton onClick={() => void signInWithGoogle()} />
        </div>
      ) : !authorized ? (
        <div className="mt-8 flex flex-col items-center gap-3 rounded-3xl border border-rose-200 bg-rose-50 p-6 text-center">
          <ShieldAlert className="h-8 w-8 text-rose-600" />
          <p className="text-sm font-bold text-rose-800">{error || 'Akses ditolak'}</p>
          <p className="text-xs text-rose-600">Login sebagai: {user.email || user.uid}</p>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-5">
          {error && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {/* Developer Sandbox Lokal */}
          <div className="rounded-3xl border border-sky-200 bg-gradient-to-br from-sky-50/80 to-white p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#0284C7]" />
                <h2 className="text-sm font-extrabold text-[#0F172A]">
                  Sandbox Uji Perangkat Ini
                </h2>
              </div>
              <Link
                href="/shop"
                className="text-xs font-bold text-[#0284C7] hover:underline"
              >
                Buka Toko &rarr;
              </Link>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-bold text-slate-600">Level:</span>
              {LEARNER_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => void handleSetLocalLevel(lvl)}
                  className={`rounded-xl px-2.5 py-1 text-xs font-extrabold transition ${
                    devLevel === lvl
                      ? 'bg-[#0284C7] text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleUnlockAllShop}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
              >
                <Unlock className="h-3.5 w-3.5" />
                Unlock Semua Item Shop
              </button>
              <button
                type="button"
                onClick={handleResetLocalShopAndLessons}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Shop &amp; Pelajaran Lokal
              </button>
            </div>

            {devMsg && (
              <p className="mt-2 text-xs font-semibold text-emerald-700">{devMsg}</p>
            )}
          </div>

          {/* Ringkasan & Pencarian Akun */}
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-2xl border border-slate-200 bg-white p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Total Akun</p>
                <p className="text-lg font-black text-slate-800">{accounts.length}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Unlimited</p>
                <p className="text-lg font-black text-emerald-600">{unlimitedCount}</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-2.5">
                <p className="text-[10px] font-bold uppercase text-slate-400">Diblokir</p>
                <p className="text-lg font-black text-rose-600">{blockedCount}</p>
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari email, nama, atau accountKey..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-xs font-semibold text-slate-700 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Daftar Akun */}
          {filteredAccounts.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Tidak ada akun yang cocok.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredAccounts.map((acc) => {
                const limitMin = Math.round(acc.limitSec / 60);
                const customVal = customMinByKey[acc.accountKey] ?? String(limitMin);
                const customXpVal = customXpByKey[acc.accountKey] ?? String(acc.xpBonus ?? 0);
                const info = getReadableAccountName(acc);
                return (
                  <div
                    key={acc.accountKey}
                    className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-sm font-extrabold text-[#0F172A]">
                            {info.title}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              info.isGuest
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-sky-50 text-sky-700'
                            }`}
                          >
                            {info.isGuest ? 'Anonim' : 'Google'}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-slate-400">{info.subtitle}</p>
                        <p className="mt-0.5 text-[11px] font-semibold text-slate-500">
                          Berkunjung: {formatVisitTime(acc.lastSeenAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {acc.blocked ? (
                          <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                            Diblokir
                          </span>
                        ) : acc.unlimited ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                            <InfinityIcon className="h-3 w-3" /> Unlimited
                          </span>
                        ) : (
                          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-700">
                            {limitMin} mnt/hari
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 px-3 py-2 text-xs">
                      <div>
                        <span className="text-slate-400">Terpakai</span>
                        <p className="font-bold text-slate-700">{formatSec(acc.usedSec)}</p>
                      </div>
                      <div>
                        <span className="text-slate-400">Sisa</span>
                        <p className="font-bold text-[#0284C7]">
                          {acc.unlimited ? 'Unlimited' : formatSec(acc.remainingSec)}
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-400">Bonus XP</span>
                        <p className="font-bold text-amber-600">{acc.xpBonus ?? 0} XP</p>
                      </div>
                    </div>

                    {/* Baris Aksi Kuota */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={1440}
                          value={customVal}
                          onChange={(e) =>
                            setCustomMinByKey((prev) => ({
                              ...prev,
                              [acc.accountKey]: e.target.value,
                            }))
                          }
                          className="w-16 rounded-xl border border-slate-200 px-2 py-1.5 text-xs font-bold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            void runAction({
                              action: 'override',
                              accountKey: acc.accountKey,
                              dailyMinutesLimit: Math.max(0, Number(customVal) || 0),
                              unlimited: false,
                            })
                          }
                          className="rounded-xl bg-[#0284C7] px-2.5 py-1.5 text-xs font-bold text-white"
                        >
                          Set Menit
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'override',
                            accountKey: acc.accountKey,
                            unlimited: !acc.unlimited,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
                          acc.unlimited
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {acc.unlimited ? 'Matikan Unlimited' : 'Unlimited'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'reset',
                            accountKey: acc.accountKey,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'override',
                            accountKey: acc.accountKey,
                            blocked: !acc.blocked,
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-bold ${
                          acc.blocked
                            ? 'bg-rose-600 text-white'
                            : 'border border-rose-200 bg-rose-50 text-rose-700'
                        }`}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        {acc.blocked ? 'Buka Blokir' : 'Blokir'}
                      </button>

                      <button
                        type="button"
                        onClick={() => setDeleteTarget(acc)}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    </div>

                    {/* Baris Aksi Bonus XP */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5">
                      <Zap className="h-3.5 w-3.5 text-amber-500" />
                      <input
                        type="number"
                        value={customXpVal}
                        onChange={(e) =>
                          setCustomXpByKey((prev) => ({
                            ...prev,
                            [acc.accountKey]: e.target.value,
                          }))
                        }
                        className="w-20 rounded-xl border border-slate-200 px-2 py-1 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'override',
                            accountKey: acc.accountKey,
                            xpBonus: Number(customXpVal) || 0,
                          })
                        }
                        className="rounded-xl bg-amber-500 px-2.5 py-1 text-xs font-bold text-white"
                      >
                        Set XP
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'override',
                            accountKey: acc.accountKey,
                            xpBonus: (acc.xpBonus ?? 0) + 100,
                          })
                        }
                        className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700"
                      >
                        +100 XP
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'override',
                            accountKey: acc.accountKey,
                            xpBonus: (acc.xpBonus ?? 0) + 500,
                          })
                        }
                        className="rounded-xl border border-amber-200 bg-amber-50 px-2 py-1 text-xs font-bold text-amber-700"
                      >
                        +500 XP
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Warning Konfirmasi Hapus Akun */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 px-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-rose-200 bg-white p-5 shadow-xl">
            <div className="flex items-center gap-2.5 text-rose-600">
              <ShieldAlert className="h-6 w-6 shrink-0" />
              <h2 className="text-base font-extrabold">Hapus Akun dari Panel?</h2>
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-slate-600">
              Kamu akan menghapus{' '}
              <strong className="text-[#0F172A]">
                {getReadableAccountName(deleteTarget).title}
              </strong>{' '}
              ({deleteTarget.accountKey}). Data kuota, override, dan bonus XP akun ini di server
              akan dihapus permanen.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="flex-1 rounded-2xl border border-slate-200 bg-white py-2.5 text-xs font-bold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() =>
                  void runAction({
                    action: 'delete',
                    accountKey: deleteTarget.accountKey,
                  })
                }
                className="flex-1 rounded-2xl bg-rose-600 py-2.5 text-xs font-extrabold text-white shadow-sm disabled:opacity-50"
              >
                Ya, Hapus Permanen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
