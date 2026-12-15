'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { FADE_UP, SNAPPY_SPRING, TAB_TRANSITION } from '@/lib/motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  Loader2,
  Mic,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  addManualVocabItem,
  computeNextVocabReview,
  db,
  deleteVocabItem,
  getUserPrefs,
  reviewVocabItem,
  type LocalVocabItem,
} from '@/lib/db';
import { useLiveSession } from '@/components/audio/LiveSessionProvider';
import { BottomSheet } from '@/components/ui/BottomSheet';
import {
  PronunciationPracticeSheet,
  type PronunciationTarget,
} from '@/components/audio/PronunciationPracticeSheet';
import { playDing, playError, playPop } from '@/lib/sfx';

type FilterTab = 'all' | 'due' | 'learning' | 'mastered';
type PracticeCardMode = 'quiz' | 'type';

interface PracticeStats {
  correct: number;
  total: number;
  leveledUp: number;
  newlyMastered: number;
}

const SINGLE_WORD_RE = /^[a-zA-Z'-]+$/;
const dictionaryAudioCache = new Map<string, string | null>();
let activeAudio: HTMLAudioElement | null = null;
let cachedVocabItems: LocalVocabItem[] | null = null;

function pickBestEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const enVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  if (!enVoices.length) return null;

  const preferredMatchers: Array<(v: SpeechSynthesisVoice) => boolean> = [
    (v) => /google us english/i.test(v.name),
    (v) => /google uk english/i.test(v.name),
    (v) => /samantha/i.test(v.name),
    (v) => /\b(natural|neural)\b/i.test(v.name),
    (v) => v.lang.toLowerCase() === 'en-us',
    (v) => v.lang.toLowerCase() === 'en-gb',
  ];

  for (const match of preferredMatchers) {
    const found = enVoices.find(match);
    if (found) return found;
  }
  return enVoices[0];
}

function speakWithSynthesis(text: string) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    const voice = pickBestEnglishVoice();
    if (voice) {
      utter.voice = voice;
      utter.lang = voice.lang;
    } else {
      utter.lang = 'en-US';
    }
    utter.rate = 0.92;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore unsupported browsers
  }
}

async function fetchDictionaryAudio(word: string): Promise<string | null> {
  const key = word.toLowerCase();
  if (dictionaryAudioCache.has(key)) {
    return dictionaryAudioCache.get(key) ?? null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(key)}`,
      { signal: controller.signal }
    );
    if (!res.ok) {
      dictionaryAudioCache.set(key, null);
      return null;
    }
    const entries = (await res.json()) as Array<{
      phonetics?: Array<{ audio?: string }>;
    }>;
    let audioUrl: string | null = null;
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        const found = entry.phonetics?.find(
          (p) => typeof p.audio === 'string' && p.audio.trim().length > 0
        )?.audio;
        if (found) {
          audioUrl = found.startsWith('//') ? `https:${found}` : found;
          break;
        }
      }
    }
    dictionaryAudioCache.set(key, audioUrl);
    return audioUrl;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function speakEnglish(text: string) {
  if (typeof window === 'undefined') return;
  const trimmed = text.trim();
  if (!trimmed) return;

  if (activeAudio) {
    activeAudio.pause();
    activeAudio = null;
  }
  if ('speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }

  if (SINGLE_WORD_RE.test(trimmed)) {
    const audioUrl = await fetchDictionaryAudio(trimmed);
    if (audioUrl) {
      try {
        const audio = new Audio(audioUrl);
        activeAudio = audio;
        await audio.play();
        return;
      } catch {
        activeAudio = null;
      }
    }
  }

  speakWithSynthesis(trimmed);
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildQuizOptions(target: LocalVocabItem, allItems: LocalVocabItem[]): string[] {
  const targetNorm = target.word.trim().toLowerCase();
  const seen = new Set<string>([targetNorm]);
  const distractors: string[] = [];

  for (const candidate of shuffle(allItems)) {
    if (candidate.id === target.id) continue;
    const norm = candidate.word.trim().toLowerCase();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    distractors.push(candidate.word);
    if (distractors.length === 3) break;
  }

  return shuffle([target.word, ...distractors]);
}

function blankWordInSentence(sentence: string, word: string): string {
  const escaped = word.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!escaped) return sentence;
  return sentence.replace(new RegExp(escaped, 'gi'), '____');
}

function MasteryRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 15;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;

  return (
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
      <svg className="h-10 w-10 -rotate-90" viewBox="0 0 38 38" aria-hidden="true">
        <circle cx="19" cy="19" r={r} fill="none" stroke="#E2E8F0" strokeWidth="3.5" />
        <circle
          cx="19"
          cy="19"
          r={r}
          fill="none"
          stroke={clamped >= 80 ? '#10B981' : '#0284C7'}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 350ms ease-out' }}
        />
      </svg>
      <span className="absolute text-[9px] font-extrabold text-[#0F172A]">{clamped}%</span>
    </div>
  );
}

export default function VocabPage() {
  const router = useRouter();
  const { setTopicItem } = useLiveSession();
  const [items, setItems] = useState<LocalVocabItem[]>(() => cachedVocabItems ?? []);
  const [loading, setLoading] = useState(() => cachedVocabItems === null);
  const [nowIso, setNowIso] = useState<string>(() => new Date().toISOString());
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterTab>('all');
  const [practiceTarget, setPracticeTarget] = useState<PronunciationTarget | null>(null);
  const [personalizing, setPersonalizing] = useState(false);
  const [personalizeMsg, setPersonalizeMsg] = useState<string | null>(null);

  // Active Practice Quiz state
  const [reviewQueue, setReviewQueue] = useState<LocalVocabItem[]>([]);
  const [reviewIdx, setReviewIdx] = useState(0);
  const [cardMode, setCardMode] = useState<PracticeCardMode>('quiz');
  const [quizOptions, setQuizOptions] = useState<string[]>([]);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [answerResult, setAnswerResult] = useState<'correct' | 'wrong' | null>(null);
  const [reviewDone, setReviewDone] = useState(false);
  const [practiceStats, setPracticeStats] = useState<PracticeStats>({
    correct: 0,
    total: 0,
    leveledUp: 0,
    newlyMastered: 0,
  });

  // Manual Add Modal state
  const [showAddModal, setShowAddModal] = useState(false);
  const [newWord, setNewWord] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newExample, setNewExample] = useState('');
  const [addError, setAddError] = useState<string | null>(null);

  const loadVocab = useCallback(async () => {
    const all = await db.vocab_items.orderBy('created_at').reverse().toArray();
    cachedVocabItems = all;
    setItems(all);
    setNowIso(new Date().toISOString());
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadVocab();
    const onSynced = () => void loadVocab();
    window.addEventListener('ngocehin:synced', onSynced);
    return () => window.removeEventListener('ngocehin:synced', onSynced);
  }, [loadVocab]);

  const dueItems = useMemo(
    () => items.filter((item) => item.next_review_at <= nowIso),
    [items, nowIso]
  );

  const learningItems = useMemo(
    () => items.filter((item) => item.mastery_pct < 80 && item.next_review_at > nowIso),
    [items, nowIso]
  );

  const masteredItems = useMemo(
    () => items.filter((item) => item.mastery_pct >= 80),
    [items]
  );

  const canUseQuiz = items.length >= 4;

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filter === 'due' && item.next_review_at > nowIso) return false;
      if (filter === 'learning' && !(item.mastery_pct < 80 && item.next_review_at > nowIso)) {
        return false;
      }
      if (filter === 'mastered' && item.mastery_pct < 80) return false;
      if (!q) return true;
      return (
        item.word.toLowerCase().includes(q) ||
        item.meaning_id.toLowerCase().includes(q) ||
        item.example_sentence.toLowerCase().includes(q)
      );
    });
  }, [items, query, filter, nowIso]);

  function setupCard(target: LocalVocabItem, index: number, preferredMode?: PracticeCardMode) {
    const resolvedMode: PracticeCardMode =
      preferredMode && (preferredMode === 'type' || canUseQuiz)
        ? preferredMode
        : canUseQuiz
          ? index % 2 === 0
            ? 'quiz'
            : 'type'
          : 'type';

    setCardMode(resolvedMode);
    setQuizOptions(resolvedMode === 'quiz' ? buildQuizOptions(target, items) : []);
    setSelectedOption(null);
    setTypedAnswer('');
    setAnswerResult(null);
  }

  function startDailyReview() {
    const pool = dueItems.length > 0 ? dueItems.slice(0, 15) : items.slice(0, 10);
    if (pool.length === 0) return;
    setReviewQueue(pool);
    setReviewIdx(0);
    setReviewDone(false);
    setPracticeStats({ correct: 0, total: pool.length, leveledUp: 0, newlyMastered: 0 });
    setupCard(pool[0], 0);
  }

  function recordPracticeResult(isCorrect: boolean) {
    const current = reviewQueue[reviewIdx];
    if (!current || answerResult !== null) return;

    const nextReview = computeNextVocabReview(current, isCorrect);

    if (isCorrect) {
      playDing();
    } else {
      playError();
    }
    setAnswerResult(isCorrect ? 'correct' : 'wrong');
    setPracticeStats((prev) => ({
      ...prev,
      correct: prev.correct + (isCorrect ? 1 : 0),
      leveledUp: prev.leveledUp + (isCorrect && nextReview.mastery_pct > current.mastery_pct ? 1 : 0),
      newlyMastered:
        prev.newlyMastered +
        (isCorrect && current.mastery_pct < 80 && nextReview.mastery_pct >= 80 ? 1 : 0),
    }));

    setItems((prev) =>
      prev.map((item) => (item.id === current.id ? { ...item, ...nextReview } : item))
    );
    setNowIso(new Date().toISOString());
    void reviewVocabItem(current.id, isCorrect);
  }

  function handleSelectQuizOption(option: string) {
    const current = reviewQueue[reviewIdx];
    if (!current || answerResult !== null) return;
    setSelectedOption(option);
    const isCorrect =
      option.trim().toLowerCase() === current.word.trim().toLowerCase();
    recordPracticeResult(isCorrect);
  }

  function handleSubmitTyped(e: React.FormEvent) {
    e.preventDefault();
    const current = reviewQueue[reviewIdx];
    if (!current || answerResult !== null || !typedAnswer.trim()) return;
    const isCorrect = typedAnswer.trim().toLowerCase() === current.word.trim().toLowerCase();
    recordPracticeResult(isCorrect);
  }

  function handleRevealTyped() {
    if (answerResult !== null) return;
    recordPracticeResult(false);
  }

  function handleNextCard() {
    if (reviewIdx + 1 >= reviewQueue.length) {
      setReviewDone(true);
    } else {
      const nextIdx = reviewIdx + 1;
      setReviewIdx(nextIdx);
      setupCard(reviewQueue[nextIdx], nextIdx);
    }
  }

  function handleSwitchMode(nextMode: PracticeCardMode) {
    const current = reviewQueue[reviewIdx];
    if (!current || answerResult !== null) return;
    if (nextMode === 'quiz' && !canUseQuiz) return;
    setupCard(current, reviewIdx, nextMode);
  }

  async function handleAddManual(e: React.FormEvent) {
    e.preventDefault();
    setAddError(null);
    if (!newWord.trim() || !newMeaning.trim()) {
      setAddError('Kata bahasa Inggris dan artinya wajib diisi.');
      return;
    }
    const ok = await addManualVocabItem({
      word: newWord,
      meaning_id: newMeaning,
      example_sentence: newExample,
    });
    if (!ok) {
      setAddError('Kata tersebut sudah ada di daftar Kosakata.');
      return;
    }
    setNewWord('');
    setNewMeaning('');
    setNewExample('');
    setShowAddModal(false);
    await loadVocab();
  }

  function handleStartWordMission() {
    const pool = dueItems.length > 0 ? dueItems : items;
    const picked = pool.slice(0, 3);
    if (picked.length === 0) return;
    playPop();
    const words = picked.map((p) => p.word).join(', ');
    setTopicItem({
      id: `Misi Pakai Kata: ${words}`,
      en: `Help me practice speaking naturally while weaving in these target words: ${words}`,
    });
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('ngocehin_autostart', '1');
    }
    router.push('/');
  }

  async function handlePersonalizeExamples() {
    if (personalizing || items.length === 0) return;
    setPersonalizing(true);
    setPersonalizeMsg(null);
    playPop();
    try {
      const prefs = await getUserPrefs();
      const targetSlice = items.slice(0, 6);
      const res = await fetch('/api/assist/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'vocab_examples',
          words: targetSlice.map((w) => ({
            id: w.id,
            word: w.word,
            meaning_id: w.meaning_id,
          })),
          interests: prefs.interests || [],
          level: prefs.level || 'B1',
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        data?: { examples?: Array<{ id: string; example_sentence: string }> };
      };
      if (json.ok && Array.isArray(json.data?.examples)) {
        const updates = json.data.examples;
        await Promise.all(
          updates.map((u) =>
            db.vocab_items.update(u.id, { example_sentence: u.example_sentence })
          )
        );
        await loadVocab();
        setPersonalizeMsg('Contoh kalimat disesuaikan dengan minatmu!');
      } else {
        setPersonalizeMsg('Belum bisa menyesuaikan contoh saat ini.');
      }
    } catch {
      setPersonalizeMsg('Gagal terhubung ke server AI.');
    } finally {
      setPersonalizing(false);
    }
  }

  async function handleDelete(item: LocalVocabItem) {
    if (!window.confirm(`Hapus "${item.word}" dari daftar Kosakata?`)) return;
    setItems((prev) => prev.filter((v) => v.id !== item.id));
    await deleteVocabItem(item.id);
  }

  // MODE LATIHAN KUIS AKTIF
  if (reviewQueue.length > 0) {
    const current = reviewQueue[reviewIdx];
    const progressPct = reviewDone ? 100 : ((reviewIdx + 1) / reviewQueue.length) * 100;

    return (
      <div className="flex min-h-[calc(100dvh-5.5rem)] flex-col justify-between pb-24 pt-2">
        <div>
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setReviewQueue([])}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E2E8F0] bg-white text-[#0F172A]"
              aria-label="Tutup latihan"
            >
              <X className="h-4 w-4" />
            </button>
            <span className="text-xs font-extrabold text-[#0369A1]">
              Latihan {Math.min(reviewIdx + 1, reviewQueue.length)}/{reviewQueue.length}
            </span>
            <div className="w-10" />
          </div>

          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
            <div
              className="h-full rounded-full bg-[#0284C7] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {!reviewDone && canUseQuiz && (
            <div className="mt-3 flex justify-center gap-1.5">
              {(
                [
                  ['quiz', 'Pilihan Ganda'],
                  ['type', 'Ketik Kata'],
                ] as Array<[PracticeCardMode, string]>
              ).map(([modeKey, label]) => (
                <button
                  key={modeKey}
                  type="button"
                  disabled={answerResult !== null}
                  onClick={() => handleSwitchMode(modeKey)}
                  className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                    cardMode === modeKey
                      ? 'bg-[#0284C7] text-white'
                      : 'border border-[#E2E8F0] bg-white text-slate-600'
                  } disabled:opacity-60`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        {reviewDone ? (
          <div className="animate-bubble-pop my-auto rounded-3xl border border-[#BAE6FD] bg-white p-6 text-center shadow-sm">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7]">
              <Sparkles className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-xl font-extrabold text-[#0F172A]">Latihan Selesai!</h2>
            <p className="mt-2 text-2xl font-extrabold text-[#0284C7]">
              {practiceStats.correct}/{practiceStats.total} benar
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0369A1]">
                {practiceStats.leveledUp} kata naik level
              </span>
              {practiceStats.newlyMastered > 0 && (
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                  {practiceStats.newlyMastered} kata baru Dikuasai!
                </span>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Progres &amp; jadwal ulang kosakata sudah diperbarui.
            </p>
            <button
              type="button"
              onClick={() => setReviewQueue([])}
              className="mt-5 w-full rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white active:scale-[0.98] transition"
            >
              Kembali ke Kosakata
            </button>
          </div>
        ) : (
          <>
            <AnimatePresence mode="wait">
              <motion.div
                key={`${current.id}-${cardMode}`}
                initial={{ opacity: 0, x: 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -16 }}
                transition={TAB_TRANSITION}
                className="my-auto flex flex-col items-center rounded-3xl border border-[#E2E8F0] bg-white p-5 text-center shadow-sm"
              >
                {cardMode === 'quiz' ? (
                  <>
                    <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0369A1]">
                      {current.example_sentence ? 'Lengkapi Kalimat' : 'Tebak Kata Inggris'}
                    </span>

                    {current.example_sentence ? (
                      <p className="mt-4 rounded-2xl bg-[#F8FAFC] px-4 py-3 text-base font-bold leading-relaxed text-[#0F172A]">
                        &ldquo;{blankWordInSentence(current.example_sentence, current.word)}&rdquo;
                      </p>
                    ) : (
                      <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-[#0F172A]">
                        {current.meaning_id}
                      </h2>
                    )}

                    {current.example_sentence && (
                      <p className="mt-2 text-xs font-semibold text-slate-500">
                        Petunjuk arti: <span className="text-slate-700">{current.meaning_id}</span>
                      </p>
                    )}

                    <div className="mt-5 flex w-full flex-col gap-2">
                      {quizOptions.map((option) => {
                        const isCorrectOpt =
                          option.trim().toLowerCase() === current.word.trim().toLowerCase();
                        const isSelected = selectedOption === option;
                        let style =
                          'border-[#E2E8F0] bg-[#F8FAFC] text-[#0F172A] hover:border-[#0284C7]';
                        if (answerResult !== null) {
                          if (isCorrectOpt) {
                            style = 'border-emerald-500 bg-emerald-50 text-emerald-800';
                          } else if (isSelected) {
                            style = 'border-red-400 bg-red-50 text-red-700';
                          } else {
                            style = 'border-[#E2E8F0] bg-white text-slate-400';
                          }
                        }

                        return (
                          <button
                            key={option}
                            type="button"
                            disabled={answerResult !== null}
                            onClick={() => handleSelectQuizOption(option)}
                            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-bold transition active:scale-[0.99] ${style}`}
                          >
                            <span>{option}</span>
                            {answerResult !== null && isCorrectOpt && (
                              <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                            )}
                            {answerResult !== null && isSelected && !isCorrectOpt && (
                              <X className="h-4 w-4 shrink-0 text-red-500" />
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <AnimatePresence>
                      {answerResult !== null && (
                        <motion.div
                          key="quiz-feedback"
                          {...FADE_UP}
                          className="mt-4 flex w-full items-center justify-between gap-2 rounded-2xl border border-[#BAE6FD] bg-[#E0F2FE]/60 p-3.5 text-left"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0369A1]">
                              {current.word}{' '}
                              {current.phonetic ? (
                                <span className="font-normal text-slate-500">{current.phonetic}</span>
                              ) : null}
                            </p>
                            {current.example_sentence && (
                              <p className="mt-0.5 text-xs italic text-slate-700">
                                &ldquo;{current.example_sentence}&rdquo;
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void speakEnglish(current.example_sentence || current.word)
                            }
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-[#0284C7] shadow-xs"
                            aria-label="Putar pelafalan"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                ) : (
                  <>
                    <span className="rounded-full bg-[#E0F2FE] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#0369A1]">
                      Ketik Kata
                    </span>

                    <h2 className="mt-3 text-xl font-extrabold text-[#0F172A]">{current.meaning_id}</h2>

                    {current.example_sentence && (
                      <p className="mt-2 rounded-2xl bg-[#F8FAFC] px-3.5 py-2.5 text-xs italic text-slate-600">
                        &ldquo;{blankWordInSentence(current.example_sentence, current.word)}&rdquo;
                      </p>
                    )}

                    <form onSubmit={handleSubmitTyped} className="mt-5 flex w-full flex-col gap-2.5">
                      <input
                        type="text"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        disabled={answerResult !== null}
                        value={typedAnswer}
                        onChange={(e) => setTypedAnswer(e.target.value)}
                        placeholder="Ketik kata bahasa Inggris..."
                        aria-label="Ketik kata bahasa Inggris"
                        className={`w-full rounded-2xl border px-4 py-3 text-center text-base font-bold focus:outline-none ${
                          answerResult === 'correct'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800'
                            : answerResult === 'wrong'
                              ? 'border-red-400 bg-red-50 text-red-700'
                              : 'border-[#E2E8F0] bg-white text-[#0F172A] focus:border-[#0284C7]'
                        }`}
                      />
                      {answerResult === null && (
                        <div className="grid grid-cols-2 gap-2.5">
                          <button
                            type="button"
                            onClick={handleRevealTyped}
                            className="rounded-2xl border border-[#E2E8F0] bg-white py-3 text-xs font-extrabold text-slate-600 active:scale-[0.98] transition"
                          >
                            Lihat Jawaban
                          </button>
                          <button
                            type="submit"
                            disabled={!typedAnswer.trim()}
                            className="rounded-2xl bg-[#0284C7] py-3 text-xs font-extrabold text-white shadow-xs active:scale-[0.98] transition disabled:opacity-50"
                          >
                            Cek Jawaban
                          </button>
                        </div>
                      )}
                    </form>

                    <AnimatePresence>
                      {answerResult !== null && (
                        <motion.div
                          key="type-feedback"
                          {...FADE_UP}
                          className={`mt-4 w-full rounded-2xl border p-4 text-left ${
                            answerResult === 'correct'
                              ? 'border-emerald-200 bg-emerald-50/70'
                              : 'border-[#BAE6FD] bg-[#E0F2FE]/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p
                                className={`text-xs font-bold ${
                                  answerResult === 'correct' ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {answerResult === 'correct' ? 'Benar! +35% penguasaan' : 'Jawaban benar:'}
                              </p>
                              <p className="mt-0.5 text-lg font-extrabold text-[#0F172A]">
                                {current.word}{' '}
                                {current.phonetic && (
                                  <span className="text-xs font-normal text-slate-500">
                                    {current.phonetic}
                                  </span>
                                )}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void speakEnglish(current.word)}
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-[#0284C7] shadow-xs"
                              aria-label={`Dengarkan pelafalan ${current.word}`}
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>
                          {current.example_sentence && (
                            <p className="mt-2 text-xs italic text-slate-600">
                              &ldquo;{current.example_sentence}&rdquo;
                            </p>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                )}
              </motion.div>
            </AnimatePresence>

            <div className="mt-4">
              {answerResult !== null ? (
                <button
                  type="button"
                  onClick={handleNextCard}
                  className="flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#0284C7] py-4 text-sm font-extrabold text-white shadow-md active:scale-[0.98] transition"
                >
                  {reviewIdx + 1 >= reviewQueue.length ? 'Lihat Ringkasan' : 'Lanjut'}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : cardMode === 'quiz' ? (
                <p className="py-3 text-center text-xs font-medium text-slate-500">
                  Pilih arti bahasa Indonesia yang paling tepat
                </p>
              ) : null}
            </div>
          </>
        )}
      </div>
    );
  }

  // HALAMAN UTAMA KOSAKATA
  return (
    <div className="flex flex-col gap-4 pb-24 pt-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#0F172A]">Kosakata</h1>
          <p className="text-xs text-slate-500">{items.length} kosakata tersimpan lokal</p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-white px-3.5 py-2 text-xs font-bold text-[#0369A1] shadow-xs active:scale-95 transition"
        >
          <Plus className="h-3.5 w-3.5" />
          Tambah
        </button>
      </div>

      {/* Kartu Latihan Kosakata Harian */}
      <div className="rounded-3xl bg-[#0284C7] p-5 text-white shadow-sm">
        <div className="flex items-center justify-between">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-50">
            Ulang Terjadwal
          </span>
          <span className="text-xs font-bold text-sky-100">{dueItems.length} perlu diulang</span>
        </div>
        <h2 className="mt-2 text-lg font-extrabold">Latihan Kosakata Harian</h2>
        <p className="mt-1 text-xs text-sky-100">
          {dueItems.length > 0
            ? `Ada ${dueItems.length} kosakata yang siap kamu latih hari ini.`
            : items.length > 0
              ? 'Semua kosakata terjadwal sudah diulang! Kamu tetap bisa latihan bebas.'
              : 'Selesaikan 1 sesi ngobrol dulu agar kosakata barumu otomatis terkumpul di sini.'}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {items.length > 0 ? (
            <>
              <button
                type="button"
                onClick={startDailyReview}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#0284C7] shadow-xs active:scale-95 transition"
              >
                <BookOpen className="h-4 w-4" />
                {dueItems.length > 0 ? `Mulai Latihan (${dueItems.length})` : 'Latihan Kartu'}
              </button>
              <button
                type="button"
                onClick={handleStartWordMission}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-white/15 px-3.5 py-2.5 text-xs font-extrabold text-white ring-1 ring-white/30 hover:bg-white/25 active:scale-95 transition"
              >
                <Mic className="h-3.5 w-3.5" />
                Pakai di Ngobrol
              </button>
            </>
          ) : (
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#0284C7] shadow-xs"
            >
              Mulai Ngoceh di Tab Ngobrol
            </Link>
          )}
        </div>
      </div>

      {/* Pencarian, Personalisasi & Filter */}
      {items.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={personalizing}
              onClick={() => void handlePersonalizeExamples()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#BAE6FD] bg-[#F0F9FF] px-3 py-1.5 text-[11px] font-bold text-[#0369A1] active:scale-95 transition disabled:opacity-60"
            >
              {personalizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {personalizing ? 'Menyesuaikan contoh...' : 'Sesuaikan Contoh Sesuai Minatku'}
            </button>
            {personalizeMsg && (
              <span className="text-[11px] font-semibold text-emerald-700">{personalizeMsg}</span>
            )}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Cari kosakata"
              placeholder="Cari kata bahasa Inggris atau artinya..."
              className="w-full rounded-2xl border border-[#E2E8F0] bg-white py-2.5 pl-10 pr-4 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', `Semua (${items.length})`],
                ['due', `Perlu Diulang (${dueItems.length})`],
                ['learning', `Dipelajari (${learningItems.length})`],
                ['mastered', `Dikuasai (${masteredItems.length})`],
              ] as Array<[FilterTab, string]>
            ).map(([key, label]) => {
              const isActive = filter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`relative rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                    isActive
                      ? 'border-transparent text-white'
                      : 'border-[#E2E8F0] bg-white text-slate-600'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="vocab-filter-pill"
                      transition={SNAPPY_SPRING}
                      className="absolute -inset-px rounded-full bg-[#0284C7]"
                    />
                  )}
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Daftar Kosakata */}
      {loading ? (
        <p className="py-8 text-center text-xs text-slate-500">Memuat kosakata...</p>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 text-center">
          <p className="text-sm font-bold text-[#0F172A]">
            {items.length === 0 ? 'Belum ada kosakata tersimpan' : 'Tidak ada kata yang cocok'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {items.length === 0
              ? 'Kosakata otomatis masuk setiap selesai sesi, atau tambahkan manual lewat tombol + Tambah.'
              : 'Coba ubah kata kunci pencarian atau filter di atas.'}
          </p>
        </div>
      ) : (
        <motion.div layout className="flex flex-col gap-2.5">
          <AnimatePresence mode="popLayout" initial={false}>
            {filteredItems.map((item, idx) => (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 12, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94, y: -6 }}
                transition={{
                  ...SNAPPY_SPRING,
                  delay: Math.min(idx, 6) * 0.05,
                }}
                className="flex items-start gap-3 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-xs"
              >
              <MasteryRing pct={item.mastery_pct} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-base font-extrabold text-[#0F172A]">{item.word}</p>
                  {item.phonetic && (
                    <span className="truncate text-xs text-slate-500">{item.phonetic}</span>
                  )}
                </div>
                <p className="mt-0.5 text-sm font-semibold text-[#0369A1]">{item.meaning_id}</p>
                {item.example_sentence && (
                  <p className="mt-1 text-xs italic text-slate-500">
                    &ldquo;{item.example_sentence}&rdquo;
                  </p>
                )}
                <div className="mt-2">
                  <button
                    type="button"
                    onClick={() => {
                      playPop();
                      setPracticeTarget({
                        text: item.example_sentence || item.word,
                        meaningId: item.meaning_id,
                        phonetic: item.phonetic,
                      });
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 active:scale-95 transition"
                  >
                    <Mic className="h-3 w-3" />
                    Coba Ucapkan
                  </button>
                </div>
              </div>
              <div className="flex shrink-0 flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => void speakEnglish(item.word)}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-[#E0F2FE] text-[#0284C7] active:scale-95 transition"
                  aria-label={`Dengarkan pelafalan ${item.word}`}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(item)}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:text-red-600"
                  aria-label={`Hapus ${item.word}`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </motion.div>
            ))}
          </AnimatePresence>
        </motion.div>
      )}

      {/* Modal Tambah Kosakata Manual */}
      <BottomSheet
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Tambah Kosakata"
      >
        <form onSubmit={(e) => void handleAddManual(e)} className="flex flex-col gap-3">
          <div>
            <label htmlFor="vocab-word" className="mb-1 block text-xs font-bold text-slate-600">
              Kata atau Frasa Inggris
            </label>
            <input
              id="vocab-word"
              type="text"
              placeholder="mis. figure out"
              value={newWord}
              onChange={(e) => setNewWord(e.target.value)}
              className="w-full rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="vocab-meaning" className="mb-1 block text-xs font-bold text-slate-600">
              Arti Bahasa Indonesia
            </label>
            <input
              id="vocab-meaning"
              type="text"
              placeholder="mis. mencari tahu / memecahkan"
              value={newMeaning}
              onChange={(e) => setNewMeaning(e.target.value)}
              className="w-full rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="vocab-example" className="mb-1 block text-xs font-bold text-slate-600">
              Contoh Kalimat (Opsional)
            </label>
            <input
              id="vocab-example"
              type="text"
              placeholder="mis. I need to figure out this problem."
              value={newExample}
              onChange={(e) => setNewExample(e.target.value)}
              className="w-full rounded-2xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm focus:border-[#0284C7] focus:outline-none"
            />
          </div>

          {addError && <p className="text-xs font-semibold text-red-600">{addError}</p>}

          <button
            type="submit"
            className="mt-1 w-full rounded-2xl bg-[#0284C7] py-3.5 text-sm font-extrabold text-white"
          >
            Simpan ke Kosakata
          </button>
        </form>
      </BottomSheet>
      <PronunciationPracticeSheet
        open={Boolean(practiceTarget)}
        target={practiceTarget}
        onClose={() => setPracticeTarget(null)}
      />
    </div>
  );
}
