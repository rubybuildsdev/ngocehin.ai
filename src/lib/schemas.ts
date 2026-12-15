import { z } from 'zod';

export const SESSION_MODES = [
  'classic_chat',
  'speaking_challenge',
  'speak_or_die',
  'word_sprint',
  'roleplay_express',
] as const;
export type SessionMode = (typeof SESSION_MODES)[number];

export const LEARNER_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1'] as const;
export type LearnerLevel = (typeof LEARNER_LEVELS)[number];

export const CEFR_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export type CefrLevel = (typeof CEFR_LEVELS)[number];

export const DAILY_TARGETS = [5, 10, 15, 30] as const;
export type DailyTargetMin = (typeof DAILY_TARGETS)[number];

export const HELP_LANGS = ['none', 'id'] as const;
export type HelpLang = (typeof HELP_LANGS)[number];

export const AI_PERSONAS = ['baik', 'marah', 'sarkas', 'netral'] as const;
export type AiPersona = (typeof AI_PERSONAS)[number];

export const MAX_TURN_CHARS = 1500;
export const MAX_TRANSCRIPT_CHARS = 35_000;
export const MAX_TRANSCRIPT_WORDS = 6000;

export function sanitizeTopic(raw: string): string {
  return raw.replace(/[\r\n"<>]/g, ' ').replace(/\s+/g, ' ').trim();
}

export function countWords(turns: Array<{ text: string }>): number {
  let total = 0;
  for (const turn of turns) {
    const trimmed = turn.text.trim();
    if (trimmed) {
      total += trimmed.split(/\s+/).length;
    }
  }
  return total;
}

// Normalisasi level lama (A1-A2, B1-B2, C1+, unknown) agar data IndexedDB lama tetap valid
export function normalizeLearnerLevel(raw: unknown): LearnerLevel {
  if (raw === 'A1' || raw === 'A2' || raw === 'B1' || raw === 'B2' || raw === 'C1') {
    return raw;
  }
  if (raw === 'A1-A2') return 'A1';
  if (raw === 'C1+') return 'C1';
  return 'B1';
}

const sanitizedTopicSchema = z
  .string()
  .transform(sanitizeTopic)
  .pipe(z.string().min(1).max(80));

export const tokenRequestSchema = z.object({
  mode: z.enum(SESSION_MODES).default('classic_chat'),
  topic: sanitizedTopicSchema.default('Free Talk'),
  level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
  helpLang: z.enum(HELP_LANGS).default('id'),
  persona: z.enum(AI_PERSONAS).default('baik'),
  goal: z
    .string()
    .transform((v) => sanitizeTopic(v).slice(0, 50))
    .optional(),
  interests: z
    .array(z.string().transform((v) => sanitizeTopic(v).slice(0, 40)))
    .max(6)
    .transform((arr) => arr.filter(Boolean))
    .optional(),
  sessionId: z.string().uuid(),
  isReconnect: z.boolean().optional().default(false),
  resumeHandle: z.string().max(512).optional(),
});

export const transcriptTurnSchema = z.object({
  role: z.enum(['user', 'assistant']),
  text: z.string().min(1).max(MAX_TURN_CHARS),
  ts: z.number().int().nonnegative(),
});

export const vadMetricsSchema = z.object({
  speakingTimeSec: z.number().min(0).max(3600),
  pauseCount: z.number().int().min(0).max(500),
  longestPauseSec: z.number().min(0).max(600),
});

export const evaluateRequestSchema = z
  .object({
    mode: z.enum(SESSION_MODES),
    topic: sanitizedTopicSchema,
    durationSec: z.number().int().min(1).max(3600),
    vadMetrics: vadMetricsSchema,
    transcript: z.array(transcriptTurnSchema).min(1).max(200),
  })
  .superRefine((data, ctx) => {
    const totalChars = data.transcript.reduce((sum, t) => sum + t.text.length, 0);
    if (totalChars > MAX_TRANSCRIPT_CHARS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Transkrip melebihi batas maksimal karakter.',
        path: ['transcript'],
      });
    }

    const totalWords = countWords(data.transcript);
    if (totalWords > MAX_TRANSCRIPT_WORDS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Transkrip melebihi batas maksimal 6.000 kata.',
        path: ['transcript'],
      });
    }

    const userTurns = data.transcript.filter((t) => t.role === 'user');
    const totalUserWords = countWords(userTurns);

    if (data.mode === 'classic_chat' && userTurns.length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Sesi chat minimal membutuhkan 2 giliran bicara user untuk dievaluasi.',
        path: ['transcript'],
      });
    } else if (data.mode !== 'classic_chat' && totalUserWords < 15) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Mode Arcade minimal membutuhkan 15 kata dari user untuk dievaluasi.',
        path: ['transcript'],
      });
    }
  });

export const evaluationOutputSchema = z.object({
  overall_band: z.number().min(0).max(9),
  cefr_level: z.enum(CEFR_LEVELS),
  confidence: z.enum(['low', 'medium', 'high']),
  off_topic: z.boolean(),
  subscores: z.object({
    fluency: z.number().min(0).max(9),
    lexical: z.number().min(0).max(9),
    grammar: z.number().min(0).max(9),
    coherence: z.number().min(0).max(9),
  }),
  strengths: z.array(z.string()),
  areas_for_improvement: z.array(z.string()),
  corrections: z.array(
    z.object({
      original: z.string(),
      improved: z.string(),
      reason: z.string(),
    })
  ),
  extracted_vocab: z.array(
    z.object({
      word: z.string().transform((w) => w.trim().toLowerCase()),
      phonetic: z.string().optional().default(''),
      meaning_id: z.string(),
      example_sentence: z.string(),
    })
  ),
  natural_upgrades: z
    .array(
      z.object({
        original: z.string(),
        natural: z.string(),
        note_id: z.string(),
      })
    )
    .optional()
    .default([]),
});
