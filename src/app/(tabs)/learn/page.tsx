'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'motion/react';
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
  ShoppingBag,
  Trophy,
  Zap,
} from 'lucide-react';
import { db, getUserPrefs, type LocalSpeakingSession } from '@/lib/db';
import { normalizeLearnerLevel, type AiPersona, type LearnerLevel } from '@/lib/schemas';
import { computeGamification } from '@/lib/gamification';
import { getLessonProgressMap, getLessonXpTotal, getShopState } from '@/lib/shop';
import { useLiveSession } from '@/components/audio/LiveSessionProvider';
import { LEARNING_UNITS, type LearningLesson } from '@/lib/learning-path';
import { LessonPlayer } from '@/components/learn/LessonPlayer';
import { LiveMascot } from '@/components/mascot/LiveMascot';
import { ArcadeHub } from '@/components/arcade/ArcadeHub';
import {
  PronunciationPracticeSheet,
  type PronunciationTarget,
} from '@/components/audio/PronunciationPracticeSheet';
import { playBounce, playPop } from '@/lib/sfx';
import { JELLY_TAP, STAGGER_CONTAINER, STAGGER_ITEM, WOBBLE_SPRING } from '@/lib/motion';

const UNIT_THEMES = [
  {
    bg: 'bg-sky-500',
    hex: '#0ea5e9',
    shadowHex: '#0284c7',
    ring: 'ring-sky-200',
  },
  {
    bg: 'bg-violet-500',
    hex: '#8b5cf6',
    shadowHex: '#6d28d9',
    ring: 'ring-violet-200',
  },
];

// Koordinat node pada canvas SVG 340px lebar, 144px tinggi per baris (zig-zag lebar ala sketsa kuning)
const ROW_H = 148;
const PATH_W = 340;
const NODE_CENTERS_EVEN = [84, 256, 84]; // Unit ganjil: Kiri -> Kanan -> Kiri
const NODE_CENTERS_ODD = [256, 84, 256]; // Unit genap: Kanan -> Kiri -> Kanan

interface LearnCache {
  userLevel: LearnerLevel;
  userPersona: AiPersona;
  completedIds: string[];
  availableXp: number;
  sessions: LocalSpeakingSession[];
}

let cachedLearn: LearnCache | null = null;

export default function LearnPage() {
  const router = useRouter();
  const { setTopicItem } = useLiveSession();
  const [activeTab, setActiveTab] = useState<'path' | 'arcade' | 'review'>('path');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const t = new URLSearchParams(window.location.search).get('tab');
    if (t === 'arcade' || t === 'review' || t === 'path') {
      setActiveTab(t);
    }
  }, []);
  const [userLevel, setUserLevel] = useState<LearnerLevel>(() => cachedLearn?.userLevel ?? 'B1');
  const [userPersona, setUserPersona] = useState<AiPersona>(() => cachedLearn?.userPersona ?? 'baik');
  const [speakingText, setSpeakingText] = useState<string | null>(null);
  const [completedIds, setCompletedIds] = useState<string[]>(() => cachedLearn?.completedIds ?? []);
  const [availableXp, setAvailableXp] = useState(() => cachedLearn?.availableXp ?? 0);
  const [sessions, setSessions] = useState<LocalSpeakingSession[]>(() => cachedLearn?.sessions ?? []);
  const [activeLesson, setActiveLesson] = useState<{
    lesson: LearningLesson;
    unitColor: string;
  } | null>(null);
  const [practiceTarget, setPracticeTarget] = useState<PronunciationTarget | null>(null);

  const loadProgress = useCallback(async () => {
    const [prefs, list, vocabs] = await Promise.all([
      getUserPrefs(),
      db.speaking_sessions.orderBy('created_at').reverse().toArray(),
      db.vocab_items.toArray(),
    ]);
    const nextLevel = normalizeLearnerLevel(prefs.level);
    const nextPersona = prefs.persona || 'baik';
    const progressMap = getLessonProgressMap();
    const nextCompleted = Object.keys(progressMap).filter((k) => progressMap[k]?.completed);

    const lessonXp = getLessonXpTotal();
    const summary = computeGamification(list, vocabs, lessonXp);
    const shop = getShopState();
    const nextAvailableXp = Math.max(0, summary.totalXp - shop.spentXp);

    cachedLearn = {
      userLevel: nextLevel,
      userPersona: nextPersona,
      completedIds: nextCompleted,
      availableXp: nextAvailableXp,
      sessions: list,
    };

    setUserLevel(nextLevel);
    setUserPersona(nextPersona);
    setSessions(list);
    setCompletedIds(nextCompleted);
    setAvailableXp(nextAvailableXp);
  }, []);

  useEffect(() => {
    void loadProgress();
    const onRefresh = () => void loadProgress();
    window.addEventListener('ngocehin:synced', onRefresh);
    window.addEventListener('ngocehin:shop-updated', onRefresh);
    return () => {
      window.removeEventListener('ngocehin:synced', onRefresh);
      window.removeEventListener('ngocehin:shop-updated', onRefresh);
    };
  }, [loadProgress]);

  const filteredUnits = useMemo(
    () => LEARNING_UNITS.filter((u) => u.level === userLevel),
    [userLevel]
  );

  const completedTopicsFromSessions = useMemo(() => {
    const set = new Set<string>();
    for (const s of sessions) {
      if (typeof s.topic === 'string' && s.topic.trim()) {
        set.add(s.topic.toLowerCase());
      }
    }
    return set;
  }, [sessions]);

  const isLessonDone = useCallback(
    (lesson: LearningLesson) =>
      completedIds.includes(lesson.id) ||
      completedTopicsFromSessions.has(lesson.titleId.toLowerCase()),
    [completedIds, completedTopicsFromSessions]
  );

  const nextLessonId = useMemo(() => {
    for (const unit of filteredUnits) {
      for (const lesson of unit.lessons) {
        if (!isLessonDone(lesson)) return lesson.id;
      }
    }
    return filteredUnits[0]?.lessons[0]?.id ?? null;
  }, [filteredUnits, isLessonDone]);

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
    playBounce();
    setActiveLesson({ lesson, unitColor });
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
    playPop();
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

  const totalLessons = filteredUnits.reduce((acc, u) => acc + u.lessons.length, 0);
  const totalCompleted = filteredUnits.reduce(
    (acc, u) => acc + u.lessons.filter((l) => isLessonDone(l)).length,
    0
  );

  return (
    <div className="mx-auto max-w-md px-1 pt-2 pb-28">
      {/* Header + Level Badge + Shop Pill */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-black tracking-tight text-slate-900">Belajar</h1>
            <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-black text-sky-700">
              Level {userLevel}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            Jalur khusus {userLevel} ({totalLessons} latihan) &bull; +25–35 XP per selesai.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <Link
            href="/shop"
            onClick={() => playPop()}
            className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1.5 text-xs font-extrabold text-amber-700 ring-1 ring-amber-200/80 transition active:scale-95"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-amber-600" />
            <span>{availableXp} XP</span>
          </Link>
          <div className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1.5 text-xs font-extrabold text-emerald-700">
            <Star className="h-3.5 w-3.5 fill-emerald-500 text-emerald-500" />
            <span>
              {totalCompleted}/{totalLessons}
            </span>
          </div>
        </div>
      </div>

      {/* Sub-tabs: Jalur Belajar · Arcade · Review */}
      <div className="mt-4 grid grid-cols-3 gap-1 rounded-2xl bg-slate-100 p-1">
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
          Jalur ({totalLessons})
        </button>
        <button
          type="button"
          onClick={() => {
            playPop();
            setActiveTab('arcade');
          }}
          className={`rounded-xl py-2 text-xs font-bold transition ${
            activeTab === 'arcade'
              ? 'bg-white text-sky-600 shadow-sm'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          Arcade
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
          Review ({recentMistakes.length})
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'path' ? (
          <motion.div
            key={`path-tab-${userLevel}`}
            variants={STAGGER_CONTAINER}
            initial={false}
            animate="show"
            exit={{ opacity: 0 }}
            className="mt-5 space-y-8"
          >
            {filteredUnits.map((unit, unitIdx) => {
              const theme = UNIT_THEMES[unitIdx % UNIT_THEMES.length];
              const doneInUnit = unit.lessons.filter((l) => isLessonDone(l)).length;
              const xs = unitIdx % 2 === 0 ? NODE_CENTERS_EVEN : NODE_CENTERS_ODD;
              const containerHeight = unit.lessons.length * ROW_H;

              return (
                <motion.section key={unit.id} variants={STAGGER_ITEM} className="space-y-4">
                  {/* Colorful Unit Banner */}
                  <motion.div
                    whileTap={{ scale: 0.985 }}
                    transition={WOBBLE_SPRING}
                    className={`relative overflow-hidden rounded-3xl ${theme.bg} p-4 text-white shadow-md`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                          <Sparkles className="h-3 w-3" />
                          Unit {unit.number} &bull; {unit.level}
                        </div>
                        <h2 className="mt-1.5 text-lg font-black leading-tight">{unit.titleId}</h2>
                        <p className="mt-0.5 text-xs text-white/90">{unit.subtitleId}</p>
                      </div>
                      <span className="shrink-0 rounded-2xl bg-white/20 px-3 py-1.5 text-xs font-black">
                        {doneInUnit}/{unit.lessons.length}
                      </span>
                    </div>
                  </motion.div>

                  {/* Winding Zig-Zag SVG Path Canvas (ala sketsa kuning) */}
                  <div
                    className="relative mx-auto w-full max-w-[340px]"
                    style={{ height: `${containerHeight}px` }}
                  >
                    {/* Garis Kurva Penghubung Antar Node */}
                    <svg
                      viewBox={`0 0 ${PATH_W} ${containerHeight}`}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                      fill="none"
                      aria-hidden="true"
                    >
                      {unit.lessons.slice(0, -1).map((lesson, i) => {
                        const x1 = xs[i % xs.length];
                        const y1 = i * ROW_H + 54;
                        const x2 = xs[(i + 1) % xs.length];
                        const y2 = (i + 1) * ROW_H + 54;
                        const midY = (y1 + y2) / 2;
                        const segmentDone = isLessonDone(lesson);
                        const d = `M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}`;
                        return (
                          <g key={`path-${lesson.id}`}>
                            <path
                              d={d}
                              stroke={segmentDone ? theme.hex : '#CBD5E1'}
                              strokeWidth={segmentDone ? 6 : 5}
                              strokeLinecap="round"
                              strokeDasharray={segmentDone ? undefined : '10 10'}
                              opacity={segmentDone ? 0.9 : 0.7}
                            />
                          </g>
                        );
                      })}
                    </svg>

                    {/* Side Decorative Companion Prop (Maskot di Unit 1, Peti XP di Unit 2) */}
                    {unitIdx === 0 ? (
                      <motion.div
                        animate={{ y: [0, -6, 0], rotate: [-1.5, 1.5, -1.5] }}
                        transition={{ repeat: Infinity, duration: 3.4, ease: 'easeInOut' }}
                        onClick={() => playBounce()}
                        className="absolute top-[150px] left-3 flex cursor-pointer flex-col items-center select-none"
                      >
                        <LiveMascot state="idle" persona={userPersona} size="sm" />
                        <span className="-mt-1 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-sky-700 shadow-xs ring-1 ring-sky-100">
                          Semangat!
                        </span>
                      </motion.div>
                    ) : (
                      <motion.div
                        animate={{ y: [0, -5, 0], rotate: [2, -2, 2] }}
                        transition={{ repeat: Infinity, duration: 3.2, ease: 'easeInOut' }}
                        className="absolute top-[168px] right-4 flex flex-col items-center text-center"
                      >
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-amber-600 shadow-sm ring-2 ring-amber-200">
                          <Trophy className="h-7 w-7" />
                        </div>
                        <span className="mt-1 inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-700 ring-1 ring-amber-200">
                          <Zap className="h-2.5 w-2.5 fill-amber-500" />
                          +35 XP
                        </span>
                      </motion.div>
                    )}

                    {/* Nodes Zig-Zag */}
                    {unit.lessons.map((lesson, lessonIdx) => {
                      const done = isLessonDone(lesson);
                      const isCurrentNext = lesson.id === nextLessonId;
                      const cx = xs[lessonIdx % xs.length];
                      const topPx = lessonIdx * ROW_H + 14;
                      const NodeIcon =
                        lessonIdx === 0 ? Puzzle : lessonIdx === 1 ? PenTool : Headphones;

                      return (
                        <div
                          key={lesson.id}
                          style={{
                            top: `${topPx}px`,
                            left: `${(cx / PATH_W) * 100}%`,
                          }}
                          className="absolute -translate-x-1/2 flex flex-col items-center"
                        >
                          {isCurrentNext && (
                            <motion.div
                              animate={{ y: [0, -6, 0] }}
                              transition={{
                                repeat: Infinity,
                                duration: 1.6,
                                ease: 'easeInOut',
                              }}
                              className="absolute -top-8 z-20 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-sky-600 shadow-sm"
                            >
                              Mulai di sini
                            </motion.div>
                          )}

                          <motion.button
                            type="button"
                            whileHover={{ scale: 1.06, rotate: lessonIdx % 2 === 0 ? -3 : 3 }}
                            whileTap={JELLY_TAP}
                            transition={WOBBLE_SPRING}
                            onClick={() => handleOpenLesson(lesson, theme.hex)}
                            className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-4 border-white text-white transition ${
                              done
                                ? 'bg-emerald-500 shadow-[0_6px_0_#059669]'
                                : isCurrentNext
                                  ? `${theme.bg} ring-4 ${theme.ring}`
                                  : `${theme.bg} opacity-95`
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

                            <span className="absolute -right-1 -bottom-1 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white bg-slate-900 text-[11px] font-black text-white">
                              {(unit.number - 1) * 3 + lessonIdx + 1}
                            </span>
                          </motion.button>

                          <div className="mt-2 w-[156px] text-center">
                            <p className="text-xs font-extrabold leading-tight text-slate-800">
                              {lesson.titleId}
                            </p>
                            <p className="mt-0.5 text-[10px] font-semibold text-slate-400">
                              {done ? 'Selesai (+XP)' : '3 latihan • +25 XP'}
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
        ) : activeTab === 'arcade' ? (
          <motion.div
            key="arcade-tab"
            initial={false}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <ArcadeHub embedded />
          </motion.div>
        ) : (
          <motion.div
            key="review-tab"
            initial={{ opacity: 0, y: 10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={WOBBLE_SPRING}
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
                    <motion.button
                      type="button"
                      whileTap={JELLY_TAP}
                      transition={WOBBLE_SPRING}
                      onClick={() => speakEnglish(item.corrected)}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold transition ${
                        speakingText === item.corrected
                          ? 'bg-sky-500 text-white'
                          : 'bg-sky-50 text-sky-600 hover:bg-sky-100'
                      }`}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Dengarkan
                    </motion.button>
                  </div>

                  <p className="mt-2.5 text-xs text-rose-500 line-through">{item.original}</p>
                  <p className="mt-1 text-sm font-bold text-emerald-700">{item.corrected}</p>
                  {item.explanation && (
                    <p className="mt-1.5 text-xs text-slate-500">{item.explanation}</p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-3">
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
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-600 hover:text-sky-700"
                    >
                      <Mic className="h-3.5 w-3.5" />
                      Latih ulang dengan suara
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        playPop();
                        setPracticeTarget({
                          text: item.corrected,
                          meaningId: item.explanation || undefined,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100"
                    >
                      <Volume2 className="h-3 w-3" />
                      Coba Ucapkan
                    </button>
                  </div>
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
            onClose={() => {
              setActiveLesson(null);
              void loadProgress();
            }}
            onComplete={() => {
              void loadProgress();
            }}
            onStartVoiceChallenge={handleStartVoiceChallenge}
          />
        )}
      </AnimatePresence>
      <PronunciationPracticeSheet
        open={Boolean(practiceTarget)}
        target={practiceTarget}
        onClose={() => setPracticeTarget(null)}
      />
    </div>
  );
}
