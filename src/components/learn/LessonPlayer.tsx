'use client';

import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  Volume2,
  CheckCircle2,
  XCircle,
  Sparkles,
  Mic,
  ArrowRight,
  RotateCcw,
  Zap,
} from 'lucide-react';
import type { LearningLesson, LessonExercise } from '@/lib/learning-path';
import { recordLessonCompletion } from '@/lib/shop';
import { playBounce, playCoin, playDing, playError, playFanfare, playPop } from '@/lib/sfx';
import { JELLY_TAP, RELAXED_SPRING, WOBBLE_SPRING } from '@/lib/motion';

interface LessonPlayerProps {
  lesson: LearningLesson;
  unitColor: string;
  onClose: () => void;
  onComplete: (lessonId: string) => void;
  onStartVoiceChallenge: (lesson: LearningLesson) => void;
}

export function LessonPlayer({
  lesson,
  unitColor,
  onClose,
  onComplete,
  onStartVoiceChallenge,
}: LessonPlayerProps) {
  const exercises = lesson.exercises;
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [selectedWordIndices, setSelectedWordIndices] = useState<number[]>([]);
  const [checkedStatus, setCheckedStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [correctCount, setCorrectCount] = useState(0);
  const [earnedXpDelta, setEarnedXpDelta] = useState(0);
  const [isFinished, setIsFinished] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const currentExercise: LessonExercise | undefined = exercises[currentIdx];

  const assembledSentence = useMemo(() => {
    if (!currentExercise || currentExercise.type !== 'tile_order') return '';
    return selectedWordIndices.map((idx) => currentExercise.scrambled[idx]).join(' ');
  }, [currentExercise, selectedWordIndices]);

  const canCheck = useMemo(() => {
    if (!currentExercise) return false;
    if (currentExercise.type === 'tile_order') {
      return selectedWordIndices.length > 0;
    }
    return selectedOption !== null;
  }, [currentExercise, selectedOption, selectedWordIndices]);

  const speakText = (text: string, rate = 0.95) => {
    playPop();
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = rate;
    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleWord = (wordIdx: number) => {
    if (checkedStatus !== 'idle') return;
    playPop();
    setSelectedWordIndices((prev) =>
      prev.includes(wordIdx) ? prev.filter((i) => i !== wordIdx) : [...prev, wordIdx]
    );
  };

  const handleSelectOption = (opt: string) => {
    if (checkedStatus !== 'idle') return;
    playPop();
    setSelectedOption(opt);
  };

  const handleCheck = () => {
    if (!currentExercise || checkedStatus !== 'idle') return;
    let isCorrect = false;

    if (currentExercise.type === 'tile_order') {
      isCorrect = assembledSentence.trim() === currentExercise.answer.trim();
    } else {
      isCorrect = selectedOption === currentExercise.answer;
    }

    if (isCorrect) {
      playDing();
      setCheckedStatus('correct');
      setCorrectCount((prev) => prev + 1);
    } else {
      playError();
      setCheckedStatus('wrong');
    }
  };

  const handleNext = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (currentIdx + 1 >= exercises.length) {
      const accuracyPct = Math.round((correctCount / exercises.length) * 100);
      const { xpDelta } = recordLessonCompletion(lesson.id, accuracyPct);
      setEarnedXpDelta(xpDelta);
      playFanfare();
      if (xpDelta > 0) {
        setTimeout(() => playCoin(), 280);
      }
      onComplete(lesson.id);
      setIsFinished(true);
      return;
    }
    playBounce();
    setCurrentIdx((prev) => prev + 1);
    setSelectedOption(null);
    setSelectedWordIndices([]);
    setCheckedStatus('idle');
    setIsSpeaking(false);
  };

  const handleResetTiles = () => {
    if (checkedStatus !== 'idle') return;
    playPop();
    setSelectedWordIndices([]);
  };

  const progressPct = isFinished
    ? 100
    : Math.round(((currentIdx + (checkedStatus !== 'idle' ? 1 : 0)) / exercises.length) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 24 }}
      transition={RELAXED_SPRING}
      className="fixed inset-0 z-50 flex flex-col bg-white"
    >
      {/* Top Progress Header */}
      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4 pt-5 pb-3">
        <motion.button
          type="button"
          whileTap={JELLY_TAP}
          transition={WOBBLE_SPRING}
          onClick={() => {
            playPop();
            if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
              window.speechSynthesis.cancel();
            }
            onClose();
          }}
          aria-label="Tutup latihan"
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-5 w-5" />
        </motion.button>

        <div className="relative h-3.5 flex-1 overflow-hidden rounded-full bg-slate-100">
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: unitColor }}
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={WOBBLE_SPRING}
          />
        </div>

        <span className="min-w-[36px] text-right text-xs font-extrabold text-slate-500">
          {isFinished ? `${exercises.length}/${exercises.length}` : `${currentIdx + 1}/${exercises.length}`}
        </span>
      </div>

      {/* Main Content */}
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-between overflow-y-auto px-5 pb-6">
        <AnimatePresence mode="wait">
          {isFinished ? (
            <motion.div
              key="finished"
              initial={{ opacity: 0, scale: 0.86, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={WOBBLE_SPRING}
              className="my-auto flex flex-col items-center py-6 text-center"
            >
              <motion.div
                animate={{ rotate: [0, -6, 6, -3, 0], scale: [0.9, 1.08, 1] }}
                transition={{ duration: 0.7 }}
                className="mb-5 flex h-24 w-24 items-center justify-center rounded-3xl text-white shadow-lg"
                style={{ backgroundColor: unitColor }}
              >
                <Sparkles className="h-12 w-12" />
              </motion.div>

              <span className="mb-2 rounded-full bg-emerald-50 px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                Latihan Selesai!
              </span>

              <h2 className="text-2xl font-black text-slate-900">{lesson.titleId}</h2>
              <p className="mt-2 max-w-xs text-sm text-slate-500">
                Kamu menjawab benar{' '}
                <span className="font-bold text-slate-800">
                  {correctCount} dari {exercises.length}
                </span>{' '}
                soal. Sekarang waktunya praktik langsung pakai suara!
              </p>

              <div className="mt-6 grid w-full grid-cols-3 gap-2.5 rounded-2xl border border-slate-100 bg-slate-50 p-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Akurasi
                  </p>
                  <p className="mt-1 text-lg font-black text-slate-800">
                    {Math.round((correctCount / exercises.length) * 100)}%
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Bonus XP
                  </p>
                  <p className="mt-1 inline-flex items-center justify-center gap-0.5 text-lg font-black text-amber-500">
                    <Zap className="h-4 w-4 fill-amber-400" />
                    +{earnedXpDelta > 0 ? earnedXpDelta : 0}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Level
                  </p>
                  <p className="mt-1 text-lg font-black text-sky-600">{lesson.level}</p>
                </div>
              </div>

              <div className="mt-8 flex w-full flex-col gap-3">
                <motion.button
                  type="button"
                  whileTap={JELLY_TAP}
                  transition={WOBBLE_SPRING}
                  onClick={() => {
                    playPop();
                    onStartVoiceChallenge(lesson);
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-500 px-5 py-4 text-sm font-extrabold text-white shadow-[0_4px_0_#0284c7] transition active:translate-y-0.5 active:shadow-none"
                >
                  <Mic className="h-4 w-4" />
                  Lanjut Tantangan Suara (Ngobrol)
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    playPop();
                    onClose();
                  }}
                  className="w-full rounded-2xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-bold text-slate-600 transition hover:bg-slate-50"
                >
                  Kembali ke Peta Belajar
                </motion.button>
              </div>
            </motion.div>
          ) : currentExercise ? (
            <motion.div
              key={currentExercise.id}
              initial={{ opacity: 0, x: 28, rotate: 0.6 }}
              animate={{ opacity: 1, x: 0, rotate: 0 }}
              exit={{ opacity: 0, x: -28, rotate: -0.6 }}
              transition={WOBBLE_SPRING}
              className="flex flex-1 flex-col pt-3"
            >
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                  {currentExercise.type === 'tile_order'
                    ? 'Susun Kalimat'
                    : currentExercise.type === 'fill_blank'
                      ? 'Lengkapi Dialog'
                      : 'Dengar & Pilih'}
                </span>
              </div>

              <h3 className="text-lg font-extrabold leading-snug text-slate-900">
                {currentExercise.promptId}
              </h3>

              {/* TILE ORDER EXERCISE */}
              {currentExercise.type === 'tile_order' && (
                <div className="mt-6 flex flex-1 flex-col">
                  <div className="min-h-[112px] rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex flex-wrap gap-2">
                      {selectedWordIndices.length === 0 ? (
                        <span className="text-sm text-slate-400">
                          Ketuk kata-kata di bawah untuk menyusun kalimat...
                        </span>
                      ) : (
                        selectedWordIndices.map((wordIdx) => (
                          <motion.button
                            key={`picked-${wordIdx}`}
                            layout
                            whileTap={JELLY_TAP}
                            transition={WOBBLE_SPRING}
                            type="button"
                            onClick={() => handleToggleWord(wordIdx)}
                            className="rounded-xl border-2 border-sky-200 bg-white px-3.5 py-2 text-sm font-bold text-slate-800 shadow-[0_2px_0_#bae6fd]"
                          >
                            {currentExercise.scrambled[wordIdx]}
                          </motion.button>
                        ))
                      )}
                    </div>
                  </div>

                  {selectedWordIndices.length > 0 && checkedStatus === 'idle' && (
                    <button
                      type="button"
                      onClick={handleResetTiles}
                      className="mt-2 inline-flex items-center gap-1 self-end text-xs font-bold text-slate-400 hover:text-slate-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Ulangi susunan
                    </button>
                  )}

                  <div className="mt-7 flex flex-wrap justify-center gap-2.5">
                    {currentExercise.scrambled.map((word, idx) => {
                      const isUsed = selectedWordIndices.includes(idx);
                      return (
                        <motion.button
                          key={`bank-${idx}-${word}`}
                          type="button"
                          whileTap={isUsed ? undefined : JELLY_TAP}
                          transition={WOBBLE_SPRING}
                          disabled={isUsed || checkedStatus !== 'idle'}
                          onClick={() => handleToggleWord(idx)}
                          className={`rounded-xl border-2 px-3.5 py-2.5 text-sm font-bold transition ${
                            isUsed
                              ? 'border-slate-200 bg-slate-100 text-transparent shadow-none'
                              : 'border-slate-200 bg-white text-slate-800 shadow-[0_3px_0_#e2e8f0] hover:border-sky-300'
                          }`}
                        >
                          {word}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* FILL BLANK EXERCISE */}
              {currentExercise.type === 'fill_blank' && (
                <div className="mt-6 flex flex-1 flex-col">
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5 text-base font-bold leading-relaxed text-slate-800">
                    {currentExercise.sentenceBefore}{' '}
                    <span
                      className={`mx-1 inline-block min-w-[76px] rounded-xl border-b-2 px-3 py-0.5 text-center transition ${
                        selectedOption
                          ? 'border-sky-500 bg-sky-50 text-sky-700'
                          : 'border-slate-300 bg-white text-slate-400'
                      }`}
                    >
                      {selectedOption || '______'}
                    </span>{' '}
                    {currentExercise.sentenceAfter}
                  </div>

                  <div className="mt-6 grid grid-cols-2 gap-3">
                    {currentExercise.options.map((opt) => {
                      const isSelected = selectedOption === opt;
                      return (
                        <motion.button
                          key={opt}
                          type="button"
                          whileTap={JELLY_TAP}
                          transition={WOBBLE_SPRING}
                          disabled={checkedStatus !== 'idle'}
                          onClick={() => handleSelectOption(opt)}
                          className={`rounded-2xl border-2 px-4 py-3.5 text-center text-sm font-bold transition ${
                            isSelected
                              ? 'border-sky-500 bg-sky-50 text-sky-700 shadow-[0_3px_0_#0284c7]'
                              : 'border-slate-200 bg-white text-slate-700 shadow-[0_3px_0_#e2e8f0] hover:border-slate-300'
                          }`}
                        >
                          {opt}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* LISTEN & PICK EXERCISE */}
              {currentExercise.type === 'listen_pick' && (
                <div className="mt-5 flex flex-1 flex-col">
                  <div className="flex items-center justify-center gap-3 rounded-2xl border border-sky-100 bg-sky-50/70 p-4">
                    <motion.button
                      type="button"
                      whileTap={JELLY_TAP}
                      transition={WOBBLE_SPRING}
                      onClick={() => speakText(currentExercise.audioText, 0.95)}
                      className={`flex items-center gap-2.5 rounded-2xl bg-sky-500 px-5 py-3 text-sm font-extrabold text-white shadow-[0_4px_0_#0284c7] transition ${
                        isSpeaking ? 'scale-95 bg-sky-600' : ''
                      }`}
                    >
                      <Volume2 className="h-5 w-5" />
                      {isSpeaking ? 'Memutar...' : 'Putar Audio'}
                    </motion.button>
                    <motion.button
                      type="button"
                      whileTap={JELLY_TAP}
                      transition={WOBBLE_SPRING}
                      onClick={() => speakText(currentExercise.audioText, 0.7)}
                      className="rounded-xl border border-sky-200 bg-white px-3 py-2.5 text-xs font-bold text-sky-700 hover:bg-sky-50"
                    >
                      Pelan
                    </motion.button>
                  </div>

                  <div className="mt-5 flex flex-col gap-2.5">
                    {currentExercise.options.map((opt, i) => {
                      const isSelected = selectedOption === opt;
                      return (
                        <motion.button
                          key={opt}
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          transition={WOBBLE_SPRING}
                          disabled={checkedStatus !== 'idle'}
                          onClick={() => handleSelectOption(opt)}
                          className={`flex items-start gap-3 rounded-2xl border-2 px-4 py-3 text-left text-sm font-semibold transition ${
                            isSelected
                              ? 'border-sky-500 bg-sky-50 text-sky-900 shadow-[0_3px_0_#0284c7]'
                              : 'border-slate-200 bg-white text-slate-700 shadow-[0_3px_0_#e2e8f0] hover:border-slate-300'
                          }`}
                        >
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-slate-200 text-[11px] font-bold text-slate-400">
                            {i + 1}
                          </span>
                          <span>{opt}</span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Bottom Check / Feedback Area */}
              <div className="mt-6 pt-3">
                <AnimatePresence mode="wait">
                  {checkedStatus === 'idle' ? (
                    <motion.button
                      key="check-btn"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      whileTap={canCheck ? JELLY_TAP : undefined}
                      transition={WOBBLE_SPRING}
                      type="button"
                      disabled={!canCheck}
                      onClick={handleCheck}
                      className={`w-full rounded-2xl px-5 py-4 text-sm font-extrabold uppercase tracking-wide transition ${
                        canCheck
                          ? 'bg-emerald-500 text-white shadow-[0_4px_0_#059669]'
                          : 'cursor-not-allowed bg-slate-200 text-slate-400'
                      }`}
                    >
                      Periksa Jawaban
                    </motion.button>
                  ) : (
                    <motion.div
                      key="feedback-box"
                      initial={{ opacity: 0, y: 14, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={WOBBLE_SPRING}
                      className={`rounded-2xl border p-4 ${
                        checkedStatus === 'correct'
                          ? 'border-emerald-200 bg-emerald-50'
                          : 'border-rose-200 bg-rose-50'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        {checkedStatus === 'correct' ? (
                          <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                        ) : (
                          <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                        )}
                        <div className="flex-1">
                          <p
                            className={`text-sm font-extrabold ${
                              checkedStatus === 'correct' ? 'text-emerald-800' : 'text-rose-800'
                            }`}
                          >
                            {checkedStatus === 'correct'
                              ? 'Mantap! Jawabanmu tepat.'
                              : 'Kurang tepat, yuk lihat jawabannya:'}
                          </p>
                          {checkedStatus === 'wrong' && (
                            <p className="mt-1 text-xs font-bold text-rose-700">
                              Jawaban benar: {currentExercise.answer}
                            </p>
                          )}
                          {'explanationId' in currentExercise && currentExercise.explanationId && (
                            <p
                              className={`mt-1 text-xs ${
                                checkedStatus === 'correct' ? 'text-emerald-700' : 'text-rose-700'
                              }`}
                            >
                              {currentExercise.explanationId}
                            </p>
                          )}
                        </div>
                      </div>

                      <motion.button
                        type="button"
                        whileTap={JELLY_TAP}
                        transition={WOBBLE_SPRING}
                        onClick={handleNext}
                        className={`mt-3.5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold text-white transition ${
                          checkedStatus === 'correct'
                            ? 'bg-emerald-500 shadow-[0_3px_0_#059669]'
                            : 'bg-rose-500 shadow-[0_3px_0_#e11d48]'
                        }`}
                      >
                        {currentIdx + 1 >= exercises.length ? 'Lihat Hasil' : 'Lanjut'}
                        <ArrowRight className="h-4 w-4" />
                      </motion.button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
