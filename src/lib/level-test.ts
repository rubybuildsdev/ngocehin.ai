import type { LearnerLevel } from './schemas';

export type LevelTestDuration = 5 | 15 | 30;

export type LevelTestQuestionKind = 'grammar_vocab' | 'reading' | 'listening';

export interface LevelTestQuestion {
  id: string;
  kind: LevelTestQuestionKind;
  difficulty: LearnerLevel;
  passage?: string;
  audioText?: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export interface SpeakingSubscores {
  fluency: number;
  lexical: number;
  grammar: number;
  coherence: number;
}

export interface LevelTestModeMeta {
  durationMin: LevelTestDuration;
  title: string;
  badge: string;
  desc: string;
  questionCount: number;
  includesSpeaking: boolean;
  maxLevel: LearnerLevel;
  hasCertificate: boolean;
}

export const LEVEL_TEST_MODES: LevelTestModeMeta[] = [
  {
    durationMin: 5,
    title: 'Cek Cepat',
    badge: '5 Menit · Maks. B2',
    desc: 'Grammar, Vocab, Listening, & 1 tugas Speaking singkat (7 soal + bicara).',
    questionCount: 7,
    includesSpeaking: true,
    maxLevel: 'B2',
    hasCertificate: false,
  },
  {
    durationMin: 15,
    title: 'Standar',
    badge: '15 Menit · Hingga C1',
    desc: 'Grammar, Vocab, Reading, Listening, & 1 tugas Speaking (16 soal + bicara).',
    questionCount: 16,
    includesSpeaking: true,
    maxLevel: 'C1',
    hasCertificate: false,
  },
  {
    durationMin: 30,
    title: 'Lengkap + Sertifikat',
    badge: '30 Menit · Hingga C1',
    desc: 'Tes komprehensif Reading, Listening, Grammar, & Speaking + Sertifikat CEFR resmi.',
    questionCount: 26,
    includesSpeaking: true,
    maxLevel: 'C1',
    hasCertificate: true,
  },
];

const DIFFICULTY_WEIGHT: Record<LearnerLevel, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
};

export interface LevelTestScoreResult {
  level: LearnerLevel;
  uncappedLevel: LearnerLevel;
  cappedByDuration: boolean;
  scorePct: number;
  objectivePct: number;
  speakingPct: number;
  subscores: SpeakingSubscores;
  correctCount: number;
  totalCount: number;
}

export function mapScoreToCefr(scorePct: number): LearnerLevel {
  if (scorePct < 25) return 'A1';
  if (scorePct < 45) return 'A2';
  if (scorePct < 65) return 'B1';
  if (scorePct < 83) return 'B2';
  return 'C1';
}

function clampBand9(val: number): number {
  if (!Number.isFinite(val)) return 4.0;
  return Math.min(9, Math.max(0, Math.round(val * 2) / 2));
}

export function scoreLevelTest(params: {
  questions: LevelTestQuestion[];
  answers: Record<string, number>;
  subscores?: SpeakingSubscores | null;
  duration?: LevelTestDuration;
}): LevelTestScoreResult {
  const { questions, answers, duration = 15 } = params;
  if (questions.length === 0) {
    return {
      level: 'A1',
      uncappedLevel: 'A1',
      cappedByDuration: false,
      scorePct: 0,
      objectivePct: 0,
      speakingPct: 0,
      subscores: { fluency: 0, lexical: 0, grammar: 0, coherence: 0 },
      correctCount: 0,
      totalCount: 0,
    };
  }

  let earnedWeight = 0;
  let totalWeight = 0;
  let correctCount = 0;

  for (const q of questions) {
    const w = DIFFICULTY_WEIGHT[q.difficulty] ?? 2;
    totalWeight += w;
    if (answers[q.id] === q.correctIndex) {
      earnedWeight += w;
      correctCount += 1;
    }
  }

  const objectivePct = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;

  const fallbackBand = clampBand9((objectivePct / 100) * 9);
  const cleanSubscores: SpeakingSubscores = params.subscores
    ? {
        fluency: clampBand9(params.subscores.fluency),
        lexical: clampBand9(params.subscores.lexical),
        grammar: clampBand9(params.subscores.grammar),
        coherence: clampBand9(params.subscores.coherence),
      }
    : {
        fluency: fallbackBand,
        lexical: fallbackBand,
        grammar: fallbackBand,
        coherence: fallbackBand,
      };

  const avgBand =
    (cleanSubscores.fluency +
      cleanSubscores.lexical +
      cleanSubscores.grammar +
      cleanSubscores.coherence) /
    4;
  const speakingPct = Math.round((avgBand / 9) * 100);

  // 60% ketepatan objektif + 40% subskor Speaking (timer murni batas waktu)
  const finalPct = Math.round(objectivePct * 0.6 + speakingPct * 0.4);
  const uncappedLevel = mapScoreToCefr(finalPct);
  const modeMeta = LEVEL_TEST_MODES.find((m) => m.durationMin === duration);
  const cappedByDuration = modeMeta?.maxLevel === 'B2' && uncappedLevel === 'C1';
  const level: LearnerLevel = cappedByDuration ? 'B2' : uncappedLevel;

  return {
    level,
    uncappedLevel,
    cappedByDuration,
    scorePct: finalPct,
    objectivePct,
    speakingPct,
    subscores: cleanSubscores,
    correctCount,
    totalCount: questions.length,
  };
}

const CURATED_BANK: LevelTestQuestion[] = [
  {
    id: 'fb-1',
    kind: 'grammar_vocab',
    difficulty: 'A1',
    prompt: 'She ___ to school by bus every morning.',
    options: ['go', 'goes', 'going', 'gone'],
    correctIndex: 1,
  },
  {
    id: 'fb-2',
    kind: 'listening',
    difficulty: 'A2',
    audioText: 'Excuse me, does this train stop at the central station?',
    prompt: 'What is the speaker asking about?',
    options: [
      'The price of a train ticket',
      'Whether the train stops at the central station',
      'Where to buy coffee',
      'What time the station closes',
    ],
    correctIndex: 1,
  },
  {
    id: 'fb-3',
    kind: 'grammar_vocab',
    difficulty: 'A2',
    prompt: 'Yesterday we ___ a great movie at the cinema.',
    options: ['watch', 'watches', 'watched', 'watching'],
    correctIndex: 2,
  },
  {
    id: 'fb-4',
    kind: 'listening',
    difficulty: 'B1',
    audioText: 'I was planning to join the meeting, but my flight got delayed by two hours.',
    prompt: 'Why did the speaker miss the meeting?',
    options: [
      'They forgot the schedule',
      'Their flight was delayed',
      'The meeting was canceled',
      'They were sick',
    ],
    correctIndex: 1,
  },
  {
    id: 'fb-5',
    kind: 'grammar_vocab',
    difficulty: 'B1',
    prompt: 'If it ___ tomorrow, we will stay at home and cook.',
    options: ['rains', 'rained', 'will rain', 'raining'],
    correctIndex: 0,
  },
  {
    id: 'fb-6',
    kind: 'grammar_vocab',
    difficulty: 'B2',
    prompt: 'Despite ___ exhausted, she finished the entire presentation on time.',
    options: ['she was', 'of being', 'being', 'to be'],
    correctIndex: 2,
  },
  {
    id: 'fb-7',
    kind: 'grammar_vocab',
    difficulty: 'C1',
    prompt: 'Had they informed us earlier, we ___ the schedule accordingly.',
    options: ['would adjust', 'adjusted', 'would have adjusted', 'will adjust'],
    correctIndex: 2,
  },
  {
    id: 'fb-8',
    kind: 'reading',
    difficulty: 'B1',
    passage:
      'Remote work has allowed many employees to save hours of daily commuting. However, some teams find spontaneous brainstorming harder without a shared office.',
    prompt: 'According to the passage, what is one challenge of remote work?',
    options: [
      'Longer daily commutes',
      'Higher office rent',
      'Spontaneous brainstorming can be harder',
      'Fewer meetings',
    ],
    correctIndex: 2,
  },
  {
    id: 'fb-9',
    kind: 'listening',
    difficulty: 'B2',
    audioText:
      'While the initial prototype looked promising, user testing revealed several navigation bottlenecks.',
    prompt: 'What happened during user testing?',
    options: [
      'The prototype failed to turn on',
      'Users loved every single screen',
      'Navigation bottlenecks were discovered',
      'The budget was doubled',
    ],
    correctIndex: 2,
  },
  {
    id: 'fb-10',
    kind: 'reading',
    difficulty: 'B2',
    passage:
      'Urban vertical farms use up to 90% less water than traditional agriculture by recirculating nutrient-rich mist directly to plant roots.',
    prompt: 'How do vertical farms conserve water?',
    options: [
      'By planting only desert crops',
      'By relying solely on rainwater',
      'By recirculating nutrient mist to roots',
      'By reducing sunlight exposure',
    ],
    correctIndex: 2,
  },
  {
    id: 'fb-11',
    kind: 'grammar_vocab',
    difficulty: 'B2',
    prompt: 'The new policy was implemented to ___ unnecessary delays.',
    options: ['mitigate', 'exaggerate', 'hesitate', 'comply'],
    correctIndex: 0,
  },
  {
    id: 'fb-12',
    kind: 'grammar_vocab',
    difficulty: 'C1',
    prompt: 'Not until the final audit did the committee ___ the discrepancy.',
    options: ['uncover', 'uncovered', 'uncovering', 'had uncovered'],
    correctIndex: 0,
  },
  {
    id: 'fb-13',
    kind: 'reading',
    difficulty: 'C1',
    passage:
      'Cognitive fluency can mislead learners into mistaking familiarity for mastery; effortless rereading rarely translates into active recall under pressure.',
    prompt: 'What misconception does the passage warn against?',
    options: [
      'Reading too slowly',
      'Confusing familiarity with true mastery',
      'Practicing active recall too often',
      'Studying with flashcards',
    ],
    correctIndex: 1,
  },
  {
    id: 'fb-14',
    kind: 'grammar_vocab',
    difficulty: 'A1',
    prompt: 'Which word is the opposite of "expensive"?',
    options: ['cheap', 'heavy', 'tall', 'slow'],
    correctIndex: 0,
  },
  {
    id: 'fb-15',
    kind: 'grammar_vocab',
    difficulty: 'A2',
    prompt: 'There isn’t ___ milk left in the fridge.',
    options: ['many', 'any', 'few', 'a'],
    correctIndex: 1,
  },
  {
    id: 'fb-16',
    kind: 'grammar_vocab',
    difficulty: 'B1',
    prompt: 'She suggested ___ a short break before continuing.',
    options: ['take', 'to take', 'taking', 'took'],
    correctIndex: 2,
  },
];

export function getFallbackLevelTest(duration: LevelTestDuration): {
  questions: LevelTestQuestion[];
  speakingPrompt: { prompt: string; promptId: string };
} {
  const mode = LEVEL_TEST_MODES.find((m) => m.durationMin === duration) ?? LEVEL_TEST_MODES[0];
  const targetCount = mode.questionCount;
  const result: LevelTestQuestion[] = [];

  for (let i = 0; i < targetCount; i++) {
    const base = CURATED_BANK[i % CURATED_BANK.length];
    result.push({
      ...base,
      id: `${base.id}-${i + 1}`,
    });
  }

  return {
    questions: result,
    speakingPrompt:
      duration === 5
        ? {
            prompt: 'Tell me briefly about your favorite way to relax after a busy day.',
            promptId: 'Ceritakan singkat cara favoritmu bersantai setelah hari yang sibuk.',
          }
        : duration === 15
          ? {
              prompt: 'What is one goal you are working toward this year, and why does it matter?',
              promptId: 'Apa satu target yang sedang kamu kejar tahun ini, dan mengapa itu penting?',
            }
          : {
              prompt:
                'Describe a skill you would like to master and explain how it could change your future.',
              promptId:
                'Jelaskan satu keterampilan yang ingin kamu kuasai dan bagaimana hal itu bisa mengubah masa depanmu.',
            },
  };
}
