'use client';

import { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle2,
  BookOpen,
  Sparkles,
  Volume2,
  Mic,
  Star,
  Headphones,
  Puzzle,
  PenTool,
} from 'lucide-react';
import { db, type LocalSpeakingSession } from '@/lib/db';
import { useLiveSession } from '@/components/audio/LiveSessionProvider';
import { LEARNING_UNITS, type LearningLesson } from '@/lib/learning-path';
import { LessonPlayer } from '@/components/learn/LessonPlayer';
import { playPop } from '@/lib/sfx';
import { STAGGER_CONTAINER, STAGGER_ITEM, RELAXED_SPRING } from '@/lib/motion';

const COMPLETED_LESSONS_KEY = 'ngocehin_completed_lessons';

const UNIT_THEMES = [
  {
    bg: 'bg-sky-500',
    hex: '#0ea5e9',
    shadowHex: '#0284c7',
    lightBg: 'bg-sky-50',
    text: 'text-sky-600',
    ring: 'ring-sky-200',
  },
  {
    bg: 'bg-violet-500',
    hex: '#8b5cf6',
    shadowHex: '#6d28d9',
    lightBg: 'bg-violet-50',
    text: 'text-violet-600',
    ring: 'ring-violet-200',
  },
  {
    bg: 'bg-amber-500',
    hex: '#f59e0b',
    shadowHex: '#d97706',
    lightBg: 'bg-amber-50',
    text: 'text-amber-600',
    ring: 'ring-amber-200',
  },
  {
    bg: 'bg-pink-500',
    hex: '#ec4899',
    shadowHex: '#db2777',
    lightBg: 'bg-pink-50',
    text: 'text-pink-600',
    ring: 'ring-pink-200',
  },
];

const NODE_OFFSETS = ['-translate-x-10', 'translate-x-0', 'translate-x-10'];

export default function LearnPage() {
  const router = useRouter();
  const { setTopicItem } = useLiveSession();
  const [activeTab, setActiveTab] = useState<'path' | 'review'>('path');
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<string[]>([]);
  const [sessions, setSessions] = useState<LocalSpeakingSession[]>([]);
  const [activeLesson, setActiveLesson] = useState<{
    lesson: LearningLesson;
    unitColor: string;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(COMPLETED_LESSONS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setCompletedIds(parsed.filter((x) => typeof x === 'string'));
        }
      }
    } catch {
      // ignore storage errors
    }
    db.speaking_sessions
      .orderBy('created_at')
      .reverse()
      .limit(12)
      .toArray()
      .then(setSessions)
      .catch(() => {});
  }, []);

  const completedTopicsFromSessions = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) {
      if (typeof s.topic === 'string' && s.topic.trim()) {
        set.add(s.topic.toLowerCase());
      }
    }
    return set;
  }, [sessions]);

  const isLessonDone = (lesson: LearningLesson) =>
    completedIds.includes(lesson.id) ||
    completedTopicsFromSessions.has(lesson.titleId.toLowerCase());

  // Find the very first uncompleted lesson across all units for the floating MULAI badge
  const nextLessonId = useMemo(() => {
    for (const unit of LEARNING_UNITS) {
      for (const lesson of unit.lessons) {
        if (!isLessonDone(lesson)) {
          return lesson.id;
        }
      }
    }
    return LEARNING_UNITS[0]?.lessons[0]?.id ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completedIds, completedTopicsFromSessions]);

  const recentMistakes = useMemo(() => {
    const list: Array<{
      id: string;
      original: string;
      corrected: string;
      explanation: string;
      sessionTopic: string;
    }> = [];

    for (const s of sessions) {
      const corrections = s.feedback_json?.corrections;
      if (!Array.isArray(corrections)) continue;
      for (let i = 0; i < corrections.length; i++) {
        const c = corrections[i];
        if (!c?.original || !c?.improved) continue;
        list.push({
          id: `${s.id}-${i}`,
          original: c.original,
          corrected: c.improved,
          explanation: c.reason || '',
          sessionTopic: s.topic || 'Obrolan Bebas',
        });
        if (list.length >= 15) return list;
      }
    }
    return list;
  }, [sessions]);

  const handleOpenLesson = (lesson: LearningLesson, unitColor: string) => {
    playPop();
    setActiveLesson({ lesson, unitColor });
  };

  const handleMarkLessonComplete = (lessonId: string) => {
    setCompletedIds((prev) => {
      if (prev.includes(lessonId)) return prev;
      const next = [...prev, lessonId];
      try {
        localStorage.setItem(COMPLETED_LESSONS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleStartVoiceChallenge = (lesson: LearningLesson) => {
    playPop();
    setTopicItem({
      id: lesson.titleId,
      en: lesson.promptEn,
    });
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ngocehin_autostart', '1');
    }
    setActiveLesson(null);
    router.push('/');
  };

  const speakEnglish = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.92;
    utterance.onstart = () => setSpeakingText(text);
    utterance.onend = () => setSpeakingText(null);
    utterance.onerror = () => setSpeakingText(null);
    window.speechSynthesis.speak(utterance);
  };

  const totalLessons = LEARNING_UNITS.reduce((acc, u) => acc + u.lessons.length, 0);
  const totalCompleted = LEARNING_UNITS.reduce(
    (acc, u) => acc + u.lessons.filter((l) => isLessonDone(l)).length,
    0
  );

  return (
    <div className="mx-auto max-w-md px-4 pt-5 pb-28">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Belajar</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            Latihan interaktif: susun kalimat, dengar audio, &amp; tantang suaramu.
          </p>
        </div>
        <div className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-700">
          <Star className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />
          <span>
            {totalCompleted}/{totalLessons}
          </span>
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="mt-4 grid grid-cols-2 rounded-2xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => {
            playPop();
            setActiveTab('path');
          }}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            activeTab === 'path'
              ? 'bg-white text-sky-600 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Jalur Belajar
        </button>
        <button
          type="button"
          onClick={() => {
            playPop();
            setActiveTab('review');
          }}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            activeTab === 'review'
              ? 'bg-white text-sky-600 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Review Kesalahan ({recentMistakes.length})
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'path' ? (
          <motion.div
            key="path-tab"
            variants={STAGGER_CONTAINER}
            initial="hidden"
            animate="visible"
            exit={{ opacity: 0 }}
            className="mt-5 space-y-8"
          >
            {LEARNING_UNITS.map((unit, unitIdx) => {
              const theme = UNIT_THEMES[unitIdx % UNIT_THEMES.length];
              const doneInUnit = unit.lessons.filter((l) => isLessonDone(l)).length;

              return (
                <motion.section key={unit.id} variants={STAGGER_ITEM} className="space-y-6">
                  {/* Colorful Duolingo-style Unit Banner */}
                  <div
                    className={`relative overflow-hidden rounded-3xl ${theme.bg} p-4 text-white shadow-md`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                          <Sparkles className="h-3 w-3" />
                          Unit {unit.number} &bull; {unit.level}
                        </div>
                        <h2 className="mt-1.5 text-lg font-black leading-tight">{unit.titleId}</h2>
                        <p className="mt-0.5 text-xs text-white/85">{unit.subtitleId}</p>
                      </div>
                      <span className="shrink-0 rounded-2xl bg-white/20 px-3 py-1.5 text-xs font-black">
                        {doneInUnit}/{unit.lessons.length}
                      </span>
                    </div>
                  </div>

                  {/* Winding Staggered Nodes */}
                  <div className="relative flex flex-col items-center gap-7 py-2">
                    {unit.lessons.map((lesson, lessonIdx) => {
                      const done = isLessonDone(lesson);
                      const isCurrentNext = lesson.id === nextLessonId;
                      const offsetClass = NODE_OFFSETS[lessonIdx % NODE_OFFSETS.length];
                      const NodeIcon =
                        lessonIdx === 0 ? Puzzle : lessonIdx === 1 ? PenTool : Headphones;

                      return (
                        <div
                          key={lesson.id}
                          className={`relative flex flex-col items-center ${offsetClass}`}
                        >
                          {/* Floating MULAI badge on next lesson */}
                          {isCurrentNext && (
                            <motion.div
                              animate={{ y: [0, -5, 0] }}
                              transition={{
                                repeat: Infinity,
                                duration: 1.8,
                                ease: 'easeInOut',
                              }}
                              className="mb-2 rounded-xl border border-slate-200 bg-white px-3 py-1 text-[11px] font-black uppercase tracking-wider text-sky-600 shadow-sm"
                            >
                              Mulai di sini
                            </motion.div>
                          )}

                          {/* Circular 3D Lesson Node */}
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.92, y: 3 }}
                            transition={RELAXED_SPRING}
                            onClick={() => handleOpenLesson(lesson, theme.hex)}
                            className={`relative flex h-20 w-20 items-center justify-center rounded-full border-4 border-white text-white transition ${
                              done
                                ? 'bg-emerald-500 shadow-[0_6px_0_#059669]'
                                : isCurrentNext
                                ? `${theme.bg} ring-4 ${theme.ring}`
                                : `${theme.bg} opacity-90`
                            }`}
                            style={
                              done
                                ? undefined
                                : {
                                    boxShadow: `0 6px 0 ${theme.shadowHex}`,
                                  }
                            }
                            aria-label={`Mulai latihan ${lesson.titleId}`}
                          >
                            {done ? (
                              <CheckCircle2 className="h-9 w-9 stroke-[2.5]" />
                            ) : (
                              <NodeIcon className="h-8 w-8 stroke-[2.2]" />
                            )}

                            {/* Small step number badge */}
                            <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-[11px] font-black text-white">
                              {lessonIdx + 1}
                            </span>
                          </motion.button>

                          {/* Node Label */}
                          <div className="mt-2.5 max-w-[200px] text-center">
                            <p className="text-xs font-extrabold leading-snug text-slate-800">
                              {lesson.titleId}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              {lesson.exercises.length} latihan &bull; Suara
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.section>
              );
            })}
          </motion.div>
        ) : (
          <motion.div
            key="review-tab"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="mt-5 space-y-3"
          >
            {recentMistakes.length === 0 ? (
              <div className="rounded-3xl border border-slate-100 bg-white p-8 text-center shadow-sm">
                <BookOpen className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-3 text-sm font-bold text-slate-700">
                  Belum ada catatan kesalahan
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Mulai ngobrol di tab Ngobrol supaya kalimat yang perlu diperbaiki muncul di sini.
                </p>
              </div>
            ) : (
              recentMistakes.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                      {item.sessionTopic}
                    </span>
                    <button
                      type="button"
                      onClick={() => speakEnglish(item.corrected)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        speakingText === item.corrected
                          ? 'bg-sky-500 text-white'
                          : 'bg-sky-50 text-sky-600 hover:bg-sky-100'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Dengarkan
                    </button>
                  </div>

                  <p className="mt-2.5 text-xs text-rose-500 line-through">{item.original}</p>
                  <p className="mt-1 text-sm font-bold text-emerald-700">{item.corrected}</p>
                  {item.explanation && (
                    <p className="mt-1.5 text-xs text-slate-500">{item.explanation}</p>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setTopicItem({
                        id: 'Latih Ulang Kalimat',
                        en: `Help me practice using this sentence naturally: "${item.corrected}"`,
                      });
                      if (typeof window !== 'undefined') {
                        sessionStorage.setItem('ngocehin_autostart', '1');
                      }
                      router.push('/');
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:text-sky-700"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    Latih ulang dengan suara
                  </button>
                </div>
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Interactive Duolingo-style Lesson Player Modal */}
      <AnimatePresence>
        {activeLesson && (
          <LessonPlayer
            lesson={activeLesson.lesson}
            unitColor={activeLesson.unitColor}
            onClose={() => setActiveLesson(null)}
            onComplete={handleMarkLessonComplete}
            onStartVoiceChallenge={handleStartVoiceChallenge}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
