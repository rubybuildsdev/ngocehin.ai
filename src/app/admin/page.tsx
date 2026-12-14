'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Infinity as InfinityIcon,
  KeyRound,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
} from 'lucide-react';
import type { AccountQuotaSnapshot } from '@/lib/rate-limit';

function formatSec(sec: number) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

export default function AdminQuotaPage() {
  const [secret, setSecret] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [accounts, setAccounts] = useState<AccountQuotaSnapshot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customMinByKey, setCustomMinByKey] = useState<Record<string, string>>({});

  const fetchAccounts = useCallback(async (adminSecret: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/quota', {
        headers: { 'x-admin-secret': adminSecret },
        cache: 'no-store',
      });
      if (res.status === 401) {
        setUnlocked(false);
        setError('ADMIN_SECRET salah atau belum disetel.');
        return;
      }
      if (!res.ok) {
        setError('Gagal memuat daftar akun.');
        return;
      }
      const data = (await res.json()) as { accounts: AccountQuotaSnapshot[] };
      setAccounts(data.accounts || []);
      setUnlocked(true);
      try {
        sessionStorage.setItem('ngocehin_admin_secret', adminSecret);
      } catch {
        // ignore
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('ngocehin_admin_secret');
      if (saved) {
        setSecret(saved);
        void fetchAccounts(saved);
      }
    } catch {
      // ignore
    }
  }, [fetchAccounts]);

  async function runAction(payload: {
    action: 'override' | 'reset';
    accountKey: string;
    dailyMinutesLimit?: number;
    unlimited?: boolean;
    blocked?: boolean;
  }) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/quota', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-secret': secret,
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

        {unlocked && (
          <button
            type="button"
            onClick={() => void fetchAccounts(secret)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:border-[#0284C7]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        )}
      </div>

      {!unlocked ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchAccounts(secret);
          }}
          className="mt-6 rounded-3xl border border-slate-200 bg-white p-5 shadow-xs"
        >
          <div className="flex items-center gap-2 text-sm font-extrabold">
            <KeyRound className="h-4 w-4 text-[#0284C7]" />
            Masukkan ADMIN_SECRET
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Di local dev tanpa <code>ADMIN_SECRET</code> di <code>.env</code>, gunakan{' '}
            <code>dev-admin</code>.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type="password"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="ADMIN_SECRET..."
              className="min-w-0 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={!secret.trim() || loading}
              className="rounded-2xl bg-[#0284C7] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50"
            >
              Masuk
            </button>
          </div>
          {error && <p className="mt-2 text-xs font-semibold text-rose-600">{error}</p>}
        </form>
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
