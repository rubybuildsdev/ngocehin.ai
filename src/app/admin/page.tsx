'use client';

import { useCallback, useEffect, useState } from 'react';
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
  ShieldAlert,
} from 'lucide-react';
import { signInWithGoogle, subscribeAuthState } from '@/lib/firebase';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';
import type { AccountQuotaSnapshot } from '@/lib/rate-limit';

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export default function AdminQuotaPage() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [accounts, setAccounts] = useState<AccountQuotaSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customMinByKey, setCustomMinByKey] = useState<Record<string, string>>({});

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
    return subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      void fetchAccounts(nextUser);
    });
  }, [fetchAccounts]);

  async function runAction(payload: {
    action: 'override' | 'reset';
    accountKey: string;
    dailyMinutesLimit?: number;
    unlimited?: boolean;
    blocked?: boolean;
  }) {
    if (!user) return;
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
        setError('Gagal memperbarui kuota akun.');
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
            <h1 className="text-lg font-extrabold">Kontrol Kuota Developer</h1>
            <p className="text-xs text-slate-500">
              Atur limit menit harian, mode unlimited, atau blokir tiap akun.
            </p>
          </div>
        </div>

        {authorized && (
          <button
            type="button"
            onClick={() => void fetchAccounts(user)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#0284C7]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        )}
      </div>

      {!authReady ? (
        <p className="mt-8 text-center text-xs text-slate-500">Memeriksa akun...</p>
      ) : !user ? (
        <div className="mt-6 flex flex-col items-center gap-4 rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
            <Lock className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-base font-extrabold">Masuk sebagai Developer</h2>
            <p className="mt-1 text-xs text-slate-500">
              Hanya akun Google yang terdaftar di <code>ADMIN_EMAILS</code> yang dapat membuka
              panel ini.
            </p>
          </div>
          <div className="w-full max-w-xs">
            <GoogleSignInButton loading={loading} onClick={() => void signInWithGoogle()} />
          </div>
        </div>
      ) : !authorized ? (
        <div className="mt-6 rounded-3xl border border-rose-200 bg-rose-50 p-5 text-center">
          <p className="text-sm font-extrabold text-rose-700">Akses Ditolak</p>
          <p className="mt-1 text-xs text-rose-600">
            {error || 'Akun ini tidak memiliki izin admin.'}
          </p>
          <Link
            href="/"
            className="mt-4 inline-block rounded-2xl bg-white px-4 py-2 text-xs font-bold text-[#0F172A] shadow-xs"
          >
            Kembali ke Beranda
          </Link>
        </div>
      ) : (
        <div className="mt-5 flex flex-col gap-3">
          {error && (
            <div className="flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {accounts.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
              Belum ada akun atau perangkat yang tercatat di sesi hari ini.
            </div>
          ) : (
            accounts.map((acc) => {
              const limitMin = Math.round(acc.limitSec / 60);
              const draftMin = customMinByKey[acc.accountKey] ?? String(limitMin);
              return (
                <div
                  key={acc.accountKey}
                  className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold text-[#0F172A]">
                        {acc.displayName || acc.email || acc.accountKey}
                      </p>
                      <p className="truncate text-[11px] text-slate-500">
                        {acc.email ? `${acc.email} · ` : ''}
                        {acc.accountKey}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {acc.blocked ? (
                        <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-700">
                          Diblokir
                        </span>
                      ) : acc.unlimited ? (
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                          Unlimited
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-bold text-[#0369A1]">
                          Sisa {formatSec(acc.remainingSec)} / {limitMin}m
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        max={1440}
                        value={draftMin}
                        onChange={(e) =>
                          setCustomMinByKey((prev) => ({
                            ...prev,
                            [acc.accountKey]: e.target.value,
                          }))
                        }
                        className="w-20 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          void runAction({
                            action: 'override',
                            accountKey: acc.accountKey,
                            dailyMinutesLimit: Math.max(0, Number(draftMin) || 0),
                          })
                        }
                        className="rounded-xl bg-[#0284C7] px-3 py-1.5 text-xs font-bold text-white"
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
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        acc.unlimited
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <InfinityIcon className="h-3.5 w-3.5" />
                      {acc.unlimited ? 'Matikan Unlimited' : 'Unlimited'}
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
                      className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-bold ${
                        acc.blocked
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {acc.blocked ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Buka Blokir
                        </>
                      ) : (
                        <>
                          <Ban className="h-3.5 w-3.5" /> Blokir
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void runAction({
                          action: 'reset',
                          accountKey: acc.accountKey,
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Hari Ini
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
