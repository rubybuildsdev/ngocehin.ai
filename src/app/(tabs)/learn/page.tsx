'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpenCheck, Check, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { db, type LocalSpeakingSession } from '@/lib/db';
import { LEARNING_UNITS, type LearningLesson } from '@/lib/learning-path';
import { RELAXED_SPRING, STAGGER_CONTAINER, STAGGER_ITEM, TAB_TRANSITION } from '@/lib/motion';
import { playPop } from '@/lib/sfx';
import { useLiveSession } from '@/components/audio/LiveSessionProvider';

type LearnTab = 'path' | 'mistakes';

interface MistakeEntry {
  id: string;
  original: string;
  improved: string;
  reason: string;
  topic: string;
  date: string;
}

function speakEnglish(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'en-US';
    utter.rate = 0.94;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore unsupported browsers
  }
}

export default function LearnPage() {
  const router = useRouter();
  const { setTopicItem, helpLang, live } = useLiveSession();
  const [activeTab, setActiveTab] = useState<LearnTab>('path');
  const [sessions, setSessions] = useState<LocalSpeakingSession[]>([]);

  const loadSessions = useCallback(async () => {
    const list = await db.speaking_sessions.orderBy('created_at').reverse().toArray();
    setSessions(list);
  }, []);

  useEffect(() => {
    void loadSessions();
    const onSynced = () => void loadSessions();
    window.addEventListener('ngocehin:synced', onSynced);
    return () => window.removeEventListener('ngocehin:synced', onSynced);
  }, [loadSessions]);

  const completedTopics = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) {
      set.add(s.topic.trim().toLowerCase());
    }
    return set;
  }, [sessions]);

  const mistakes = useMemo<MistakeEntry[]>(() => {
    const seen = new Set<string>();
    const list: MistakeEntry[] = [];
    for (const s of sessions) {
      if (!s.feedback_json?.corrections?.length) continue;
      for (let i = 0; i < s.feedback_json.corrections.length; i++) {
        const c = s.feedback_json.corrections[i];
        const key = c.original.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        list.push({
          id: `${s.id}-${i}`,
          original: c.original,
          improved: c.improved,
          reason: c.reason,
          topic: s.topic,
          date: s.local_date,
        });
      }
    }
    return list;
  }, [sessions]);

  function handleStartLesson(lesson: LearningLesson) {
    playPop();
    setTopicItem({ id: lesson.titleId, en: lesson.promptEn });
    if (live.status === 'idle' || live.status === 'error') {
      try {
        sessionStorage.setItem('ngocehin_autostart', '1');
      } catch {
        // ignore storage error
      }
    }
    router.push('/');
  }

  return (
    <div className="flex flex-col gap-4 pb-24 pt-1">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">Belajar</h1>
          <p className="text-xs text-slate-500">
            Latihan terarah per unit &amp; ulangi kesalahan terakhirmu.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-extrabold text-[#0369A1]">
          <BookOpenCheck className="h-3.5 w-3.5" />
          4 Unit
        </span>
      </div>

      {/* Segmented Toggle */}
      <div className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-bold">
        {(
          [
            ['path', 'Jalur Belajar'],
            ['mistakes', `Review Kesalahan (${mistakes.length})`],
          ] as Array<[LearnTab, string]>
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
                  layoutId="learn-tab-pill"
                  transition={RELAXED_SPRING}
                  className="absolute inset-0 rounded-xl bg-white shadow-xs"
                />
              )}
              <span className="relative z-10">{label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'path' ? (
          <motion.div
            key="learn-path"
            variants={STAGGER_CONTAINER}
            initial="hidden"
            animate="show"
            exit={{ opacity: 0, y: -6, transition: { duration: 0.2 } }}
            className="flex flex-col gap-4"
          >
            {LEARNING_UNITS.map((unit) => {
              const doneCount = unit.lessons.filter(
                (l) =>
                  completedTopics.has(l.titleId.toLowerCase()) ||
                  completedTopics.has(l.promptEn.toLowerCase())
              ).length;
              return (
                <motion.div
                  key={unit.id}
                  variants={STAGGER_ITEM}
                  className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-[#0369A1]">
                        <Sparkles className="h-3 w-3" />
                        Unit {unit.unitNumber} · {unit.levelBadge}
                      </span>
                      <h2 className="mt-1.5 text-base font-extrabold text-[#0F172A]">
                        {unit.title}
                      </h2>
                      <p className="text-xs text-slate-500">{unit.subtitle}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600">
                      {doneCount}/{unit.lessons.length}
                    </span>
                  </div>

                  <div className="mt-3.5 flex flex-col gap-2">
                    {unit.lessons.map((lesson, idx) => {
                      const done =
                        completedTopics.has(lesson.titleId.toLowerCase()) ||
                        completedTopics.has(lesson.promptEn.toLowerCase());
                      return (
                        <div
                          key={lesson.id}
                          className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                            done
                              ? 'border-emerald-200 bg-emerald-50/60'
                              : 'border-slate-100 bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold ${
                                done
                                  ? 'bg-emerald-500 text-white'
                                  : 'border border-[#BAE6FD] bg-white text-[#0284C7]'
                              }`}
                            >
                              {done ? <Check className="h-4 w-4" /> : idx + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-extrabold text-[#0F172A]">
                                {helpLang === 'none' ? lesson.promptEn : lesson.titleId}
                              </p>
                              <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                                {lesson.descId}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleStartLesson(lesson)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[#0284C7] px-3 py-2 text-[11px] font-extrabold text-white shadow-xs hover:bg-[#0369A1] active:scale-95 transition"
                          >
                            <Play className="h-3 w-3 fill-current" />
                            {done ? 'Ulang' : 'Mulai'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="learn-mistakes"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={TAB_TRANSITION}
            className="flex flex-col gap-2.5"
          >
            {mistakes.length === 0 ? (
              <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center">
                <RotateCcw className="mx-auto h-7 w-7 text-[#0284C7]" />
                <p className="mt-2 text-sm font-extrabold text-[#0F172A]">
                  Belum ada catatan kesalahan
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Selesaikan sesi ngobrol atau Arcade, lalu semua kalimat yang perlu diperbaiki akan
                  terkumpul di sini untuk dilatih ulang.
                </p>
              </div>
            ) : (
              mistakes.map((m) => (
                <div
                  key={m.id}
                  className="rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        {m.topic} · {m.date}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-rose-600 line-through">
                        {m.original}
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-[#0284C7]">{m.improved}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => speakEnglish(m.improved)}
                      aria-label={`Dengarkan ${m.improved}`}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7] hover:bg-[#BAE6FD]/70 active:scale-95 transition"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600">{m.reason}</p>
                </div>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
