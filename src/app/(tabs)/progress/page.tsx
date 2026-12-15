'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { User } from 'firebase/auth';
import { AnimatePresence, motion } from 'motion/react';
import { RELAXED_SPRING, STAGGER_CONTAINER, STAGGER_ITEM, TAB_TRANSITION } from '@/lib/motion';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Gift,
  Lock,
  Shield,
  ShoppingBag,
  Sparkles,
  Target,
  Trophy,
} from 'lucide-react';
import { db, getUserPrefs, type LocalSpeakingSession, type LocalVocabItem } from '@/lib/db';
import { computeGamification } from '@/lib/gamification';
import { getLessonXpTotal, getShopState } from '@/lib/shop';
import { playFanfare, playPop } from '@/lib/sfx';
import {
  computeStreak,
  computeTodayMinutes,
  computeWeakestSkill,
  type SkillKey,
} from '@/lib/analytics';
import {
  getCurrentUser,
  isFirebaseConfigured,
  signInWithGoogle,
  subscribeAuthState,
  syncAllWithCloud,
} from '@/lib/firebase';
import { GoogleSignInButton } from '@/components/ui/GoogleSignInButton';

interface WeeklyInsight {
  dateKey: string;
  summaryId: string;
  focusTipId: string;
  dailyQuestTitle: string;
  dailyQuestHint: string;
}

interface ProgressCache {
  user: User | null;
  sessions: LocalSpeakingSession[];
  vocabItems: LocalVocabItem[];
  dailyTargetMin: number;
  lessonXp: number;
  spentXp: number;
}

let cachedProgress: ProgressCache | null = null;
const WEEKLY_INSIGHT_STORAGE_KEY = 'ngocehin_weekly_insight_v1';

type ProgressTab = 'summary' | 'quests' | 'history';

const SKILL_SHORT: Array<[SkillKey, string]> = [
  ['fluency', 'Fluency'],
  ['lexical', 'Lexical'],
  ['grammar', 'Grammar'],
  ['coherence', 'Coherence'],
];

export default function ProgressPage() {
  const [user, setUser] = useState<User | null>(() => cachedProgress?.user ?? getCurrentUser());
  const [authReady, setAuthReady] = useState(() => Boolean(cachedProgress || getCurrentUser()));
  const [authBusy, setAuthBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<string | null>(null);
  const [sessions, setSessions] = useState<LocalSpeakingSession[]>(() => cachedProgress?.sessions ?? []);
  const [vocabItems, setVocabItems] = useState<LocalVocabItem[]>(() => cachedProgress?.vocabItems ?? []);
  const [dailyTargetMin, setDailyTargetMin] = useState<number>(() => cachedProgress?.dailyTargetMin ?? 10);
  const [activeTab, setActiveTab] = useState<ProgressTab>('summary');
  const [loading, setLoading] = useState(() => cachedProgress === null);
  const [bonusClaiming, setBonusClaiming] = useState(false);
  const [bonusMsg, setBonusMsg] = useState<string | null>(null);
  const [lessonXp, setLessonXp] = useState(() => cachedProgress?.lessonXp ?? 0);
  const [spentXp, setSpentXp] = useState(() => cachedProgress?.spentXp ?? 0);
  const [weeklyInsight, setWeeklyInsight] = useState<WeeklyInsight | null>(null);
  const [insightLoading, setInsightLoading] = useState(false);

  const loadData = useCallback(async (resolvedUser?: User | null) => {
    const [list, vocabs, prefs] = await Promise.all([
      db.speaking_sessions.orderBy('created_at').reverse().toArray(),
      db.vocab_items.toArray(),
      getUserPrefs(),
    ]);
    const nextDailyTargetMin = prefs.dailyTargetMin || 10;
    const nextLessonXp = getLessonXpTotal();
    const nextSpentXp = getShopState().spentXp;
    cachedProgress = {
      user: resolvedUser !== undefined ? resolvedUser : getCurrentUser(),
      sessions: list,
      vocabItems: vocabs,
      dailyTargetMin: nextDailyTargetMin,
      lessonXp: nextLessonXp,
      spentXp: nextSpentXp,
    };
    setSessions(list);
    setVocabItems(vocabs);
    setDailyTargetMin(nextDailyTargetMin);
    setLessonXp(nextLessonXp);
    setSpentXp(nextSpentXp);
    setLoading(false);
  }, []);

  useEffect(() => {
    const unsub = subscribeAuthState((nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void loadData(nextUser);
      } else {
        cachedProgress = null;
      }
    });
    const onSynced = () => void loadData();
    window.addEventListener('ngocehin:synced', onSynced);
    window.addEventListener('ngocehin:shop-updated', onSynced);
    return () => {
      unsub();
      window.removeEventListener('ngocehin:synced', onSynced);
      window.removeEventListener('ngocehin:shop-updated', onSynced);
    };
  }, [loadData]);

  async function handleGateSignIn() {
    if (!isFirebaseConfigured()) {
      setAuthMsg('Login Google belum dikonfigurasi di server.');
      return;
    }
    setAuthBusy(true);
    setAuthMsg(null);
    try {
      const signedIn = await signInWithGoogle();
      await syncAllWithCloud(signedIn.uid);
      await loadData();
    } catch {
      setAuthMsg('Login Google dibatalkan atau gagal.');
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleClaimBonus() {
    if (bonusClaiming) return;
    setBonusClaiming(true);
    setBonusMsg(null);
    try {
      const idToken = await user?.getIdToken().catch(() => null);
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (idToken) headers.Authorization = `Bearer ${idToken}`;
      const res = await fetch('/api/live/quota', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'claim_quest_bonus' }),
      });
      const data = (await res.json()) as { claimedNow?: boolean; error?: string };
      if (!res.ok) {
        setBonusMsg(data.error || 'Gagal klaim bonus.');
        return;
      }
      if (data.claimedNow) {
        playFanfare();
        window.dispatchEvent(new CustomEvent('ngocehin:quota-updated'));
        setBonusMsg('Bonus +3 menit hari ini berhasil ditambahkan!');
      } else {
        setBonusMsg('Bonus +3 menit hari ini sudah kamu klaim.');
      }
    } finally {
      setBonusClaiming(false);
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

  useEffect(() => {
    if (!user || loading) return;
    const todayKey = new Date().toISOString().slice(0, 10);
    try {
      const raw = localStorage.getItem(WEEKLY_INSIGHT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as WeeklyInsight;
        if (parsed.dateKey === todayKey && parsed.summaryId) {
          setWeeklyInsight(parsed);
          return;
        }
      }
    } catch {
      // ignore storage errors
    }

    let cancelled = false;
    setInsightLoading(true);
    void (async () => {
      try {
        const prefs = await getUserPrefs();
        const sessionsSummary = sessions.slice(0, 6).map((s) => ({
          topic: s.topic,
          band: s.overall_band || 4.0,
          grammar: s.subscores_json?.grammar ?? 4.0,
          fluency: s.subscores_json?.fluency ?? 4.0,
          lexical: s.subscores_json?.lexical ?? 4.0,
        }));
        const res = await fetch('/api/assist/coach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'weekly_insight',
            level: prefs.level || 'B1',
            weakestSkill: weakest?.key || 'grammar',
            sessionsSummary,
          }),
        });
        const json = (await res.json()) as {
          ok?: boolean;
          data?: Omit<WeeklyInsight, 'dateKey'>;
        };
        if (!cancelled && json.ok && json.data?.summaryId) {
          const next: WeeklyInsight = { ...json.data, dateKey: todayKey };
          setWeeklyInsight(next);
          try {
            localStorage.setItem(WEEKLY_INSIGHT_STORAGE_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
        }
      } catch {
        // ignore transient error
      } finally {
        if (!cancelled) setInsightLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user, loading, sessions, weakest?.key]);
  const gamification = useMemo(
    () => computeGamification(sessions, vocabItems, lessonXp),
    [sessions, vocabItems, lessonXp]
  );
  const availableXp = Math.max(0, gamification.totalXp - spentXp);
  const dailyPct = Math.min(100, Math.round((todayMinutes / Math.max(1, dailyTargetMin)) * 100));

  if (!authReady) {
    return (
      <div className="flex flex-col gap-4 pb-24 pt-1">
        <h1 className="text-2xl font-extrabold text-[#0F172A]">Progres</h1>
        <p className="text-xs text-slate-500">Memeriksa akun...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col gap-4 pb-24 pt-1">
        <h1 className="text-2xl font-extrabold text-[#0F172A]">Progres</h1>
        <div className="flex flex-col items-center gap-4 rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center shadow-xs">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#0284C7]">
            <Lock className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Masuk untuk melihat Progres
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600">
              Login dengan akun Google untuk membuka statistik streak, estimasi band, dan riwayat
              latihanmu yang tersimpan aman di cloud.
            </p>
          </div>
          {authMsg && <p className="text-xs font-semibold text-rose-600">{authMsg}</p>}
          <GoogleSignInButton loading={authBusy} onClick={() => void handleGateSignIn()} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 pb-24 pt-1">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-extrabold text-[#0F172A]">Progres</h1>
        <div className="flex items-center gap-1.5">
          <Link
            href="/shop"
            onClick={() => playPop()}
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200 transition active:scale-95"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-amber-600" />
            Toko ({availableXp} XP)
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-extrabold text-amber-700">
            <Trophy className="h-3.5 w-3.5" />
            Lv.{gamification.level}
          </span>
        </div>
      </div>

      {/* Segmented Sub-tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-bold">
        {(
          [
            ['summary', 'Ringkasan'],
            ['quests', 'Misi & XP'],
            ['history', `Riwayat (${sessions.length})`],
          ] as Array<[ProgressTab, string]>
        ).map(([key, label]) => {
          const isActive = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`relative rounded-xl py-2 transition-colors ${
                isActive ? 'text-[#0284C7]' : 'text-slate-600'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="progress-tab-pill"
                  transition={RELAXED_SPRING}
                  className="absolute inset-0 rounded-xl bg-white shadow-xs"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {activeTab === 'summary' && (
          <motion.div
            key="progress-summary"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TAB_TRANSITION}
            className="flex flex-col gap-3.5"
          >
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

            {/* Misi Harian Dinamis & Catatan Mingguan */}
            {(weeklyInsight || insightLoading) && (
              <div className="rounded-3xl border border-violet-200/80 bg-gradient-to-br from-violet-50/80 to-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-violet-700">
                    <Sparkles className="h-3.5 w-3.5" />
                    Misi Hari Ini &amp; Catatan Mingguan
                  </span>
                </div>
                {insightLoading && !weeklyInsight ? (
                  <p className="mt-2 text-xs text-slate-500">Menyusun catatan kemajuanmu...</p>
                ) : weeklyInsight ? (
                  <div className="mt-2.5 flex flex-col gap-2">
                    <div className="rounded-2xl border border-violet-200/70 bg-white px-3.5 py-2.5">
                      <p className="text-xs font-extrabold text-violet-800">
                        {weeklyInsight.dailyQuestTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {weeklyInsight.dailyQuestHint}
                      </p>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-700">
                      {weeklyInsight.summaryId}
                    </p>
                    <p className="text-[11px] font-semibold text-violet-700">
                      Saran minggu ini: {weeklyInsight.focusTipId}
                    </p>
                  </div>
                ) : null}
              </div>
            )}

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
                          isWeakest ? 'border border-[#BAE6FD] bg-[#E0F2FE]/70' : 'bg-[#F8FAFC]'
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
          </motion.div>
        )}

        {activeTab === 'quests' && (
          <motion.div
            key="progress-quests"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TAB_TRANSITION}
            className="flex flex-col gap-3.5"
          >
            <div className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-amber-100 text-amber-600">
                    <Trophy className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      Level {gamification.level} · {gamification.rankTitle}
                    </p>
                    <p className="text-base font-extrabold text-[#0F172A]">
                      {gamification.totalXp} XP
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-[#E0F2FE] px-2.5 py-1 text-[11px] font-extrabold text-[#0369A1]">
                  {gamification.xpInLevel}/{gamification.xpPerLevel} XP
                </span>
              </div>

              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-amber-400 transition-all duration-500"
                  style={{ width: `${(gamification.xpInLevel / gamification.xpPerLevel) * 100}%` }}
                />
              </div>

              <div className="mt-3 flex items-center justify-between rounded-2xl bg-[#F8FAFC] px-3 py-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-[#0F172A]">
                  <Shield className="h-4 w-4 text-[#0284C7]" />
                  Pelindung Streak: {gamification.streakFreezes}
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {gamification.nextRewardText}
                </span>
              </div>

              <div className="mt-4 flex flex-col gap-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-slate-400">
                  Misi Harian
                </p>
                {gamification.quests.map((q) => (
                  <div
                    key={q.id}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 text-xs ${
                      q.done
                        ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
                        : 'border-slate-100 bg-[#F8FAFC] text-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                          q.done ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {q.done ? <Check className="h-3 w-3" /> : `${q.progress}/${q.target}`}
                      </span>
                      <span className="font-bold">{q.title}</span>
                    </div>
                    <span className="font-extrabold text-amber-600">+{q.xpReward} XP</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hadiah Nyata: Klaim Bonus +3 Menit Kuota Hari Ini */}
            <div className="rounded-3xl border border-[#BAE6FD] bg-gradient-to-br from-[#E0F2FE]/80 to-white p-4 shadow-xs">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0284C7] text-white">
                  <Gift className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-[#0F172A]">
                    Bonus +3 Menit Ngobrol Hari Ini
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600">
                    Selesaikan semua 3 misi harian di atas untuk membuka tambahan kuota suara hari
                    ini.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!gamification.allQuestsDone || bonusClaiming}
                onClick={() => void handleClaimBonus()}
                className={`mt-3 w-full rounded-2xl py-2.5 text-xs font-extrabold transition ${
                  gamification.allQuestsDone
                    ? 'bg-[#0284C7] text-white shadow-sm hover:bg-[#0369A1] active:scale-[0.98]'
                    : 'cursor-not-allowed bg-slate-200 text-slate-500'
                }`}
              >
                {bonusClaiming
                  ? 'Mengklaim...'
                  : gamification.allQuestsDone
                    ? 'Klaim Bonus +3 Menit Sekarang'
                    : 'Selesaikan Semua Misi Dulu'}
              </button>
              {bonusMsg && (
                <p className="mt-2 text-center text-xs font-bold text-[#0369A1]">{bonusMsg}</p>
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'history' && (
          <motion.div
            key="progress-history"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TAB_TRANSITION}
            className="flex flex-col gap-2.5"
          >
            {loading ? (
              <p className="text-xs text-slate-500">Memuat riwayat...</p>
            ) : sessions.length === 0 ? (
              <div className="rounded-3xl border border-slate-200/80 bg-white p-5 text-center text-sm text-slate-600">
                Belum ada sesi latihan. Mulai ngoceh di tab <strong>Ngobrol</strong>!
              </div>
            ) : (
              <motion.div
                variants={STAGGER_CONTAINER}
                initial={false}
                animate="show"
                className="flex flex-col gap-2.5"
              >
                {sessions.map((s) => (
                  <motion.div key={s.id} variants={STAGGER_ITEM} transition={RELAXED_SPRING}>
                    <Link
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
                  </motion.div>
                ))}
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
