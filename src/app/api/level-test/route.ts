import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { GEMINI_MODELS, isModelFallbackEligible } from '@/lib/gemini-models';
import {
  getFallbackLevelTest,
  LEVEL_TEST_MODES,
  type LevelTestDuration,
  type LevelTestQuestion,
} from '@/lib/level-test';
import {
  attachDeviceCookie,
  checkEvalRateLimit,
  getClientIp,
  getDeviceContext,
  isOriginAllowed,
  readJsonWithLimit,
} from '@/lib/rate-limit';
import { CEFR_LEVELS } from '@/lib/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 16_000;

const levelTestRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('generate'),
    duration: z.union([z.literal(5), z.literal(15), z.literal(30)]).default(5),
  }),
  z.object({
    action: z.literal('grade_speaking'),
    prompt: z.string().min(1).max(300),
    transcript: z.string().min(1).max(2000),
  }),
]);

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient) aiClient = new GoogleGenAI({ apiKey });
  return aiClient;
}

async function generateJsonWithFallback(
  ai: GoogleGenAI,
  contents: string,
  responseSchema: Record<string, unknown>,
  temperature = 0.4
) {
  const callModel = (model: string) =>
    ai.models.generateContent({
      model,
      contents,
      config: {
        temperature,
        responseMimeType: 'application/json',
        responseSchema,
      },
    });

  try {
    return await callModel(GEMINI_MODELS.evalPrimary);
  } catch (err) {
    if (
      GEMINI_MODELS.evalFallback !== GEMINI_MODELS.evalPrimary &&
      isModelFallbackEligible(err)
    ) {
      return await callModel(GEMINI_MODELS.evalFallback);
    }
    throw err;
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }

  const bodyResult = await readJsonWithLimit(req, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }

  const parsed = levelTestRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Permintaan tes tidak valid.' }, { status: 400 });
  }

  const { deviceId, isNew } = getDeviceContext(req);
  const rateLimit = await checkEvalRateLimit(deviceId, ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: rateLimit.error || 'Terlalu banyak permintaan. Coba lagi nanti.' },
      { status: rateLimit.status || 429 }
    );
  }

  const data = parsed.data;
  const ai = getAiClient();

  if (data.action === 'generate') {
    const duration: LevelTestDuration = data.duration;
    const mode = LEVEL_TEST_MODES.find((m) => m.durationMin === duration) ?? LEVEL_TEST_MODES[0];

    if (!ai) {
      const out = NextResponse.json({ ok: true, ...getFallbackLevelTest(duration) });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }

    try {
      const kindsInstruction =
        duration === 5
          ? 'All 8 questions should be "grammar_vocab" ranging progressively from A1 to C1.'
          : duration === 15
            ? 'Include 10 "grammar_vocab", 4 "reading" (with short 2-3 sentence passage), and 4 "listening" (with natural 1-2 sentence audioText) ranging progressively from A1 to C1.'
            : 'Include 16 "grammar_vocab", 6 "reading" (with 2-4 sentence passage), and 6 "listening" (with natural 1-2 sentence audioText) ranging progressively from A1 to C1, plus 1 speakingPrompt.';

      const prompt = [
        `Generate an English CEFR placement test with exactly ${mode.questionCount} multiple-choice questions.`,
        kindsInstruction,
        'Each question MUST have 4 distinct options and a valid correctIndex (0..3).',
        'For "listening" questions, set audioText to the spoken English sentence and prompt to the comprehension question (do not put the answer verbatim in prompt).',
        'For "reading" questions, set passage to the short text and prompt to the question.',
      ].join('\n');

      const res = await generateJsonWithFallback(ai, prompt, {
        type: Type.OBJECT,
        required: ['questions'],
        properties: {
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['id', 'kind', 'difficulty', 'prompt', 'options', 'correctIndex'],
              properties: {
                id: { type: Type.STRING },
                kind: { type: Type.STRING, enum: ['grammar_vocab', 'reading', 'listening'] },
                difficulty: { type: Type.STRING, enum: ['A1', 'A2', 'B1', 'B2', 'C1'] },
                passage: { type: Type.STRING },
                audioText: { type: Type.STRING },
                prompt: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
              },
            },
          },
          ...(mode.includesSpeaking
            ? {
                speakingPrompt: {
                  type: Type.OBJECT,
                  required: ['prompt', 'promptId'],
                  properties: {
                    prompt: { type: Type.STRING },
                    promptId: { type: Type.STRING },
                  },
                },
              }
            : {}),
        },
      });

      const raw = JSON.parse(res.text || '{}') as {
        questions?: LevelTestQuestion[];
        speakingPrompt?: { prompt: string; promptId: string };
      };

      const validQuestions = (raw.questions || [])
        .filter(
          (q) =>
            q &&
            Array.isArray(q.options) &&
            q.options.length === 4 &&
            Number.isInteger(q.correctIndex) &&
            q.correctIndex >= 0 &&
            q.correctIndex < 4
        )
        .slice(0, mode.questionCount)
        .map((q, idx) => ({
          ...q,
          id: q.id || `q-${idx + 1}`,
        }));

      if (validQuestions.length < Math.min(6, mode.questionCount)) {
        const out = NextResponse.json({ ok: true, ...getFallbackLevelTest(duration) });
        attachDeviceCookie(out, deviceId, isNew);
        return out;
      }

      const out = NextResponse.json({
        ok: true,
        questions: validQuestions,
        ...(mode.includesSpeaking
          ? {
              speakingPrompt:
                raw.speakingPrompt ?? getFallbackLevelTest(30).speakingPrompt,
            }
          : {}),
      });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    } catch {
      const out = NextResponse.json({ ok: true, ...getFallbackLevelTest(duration) });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }
  }

  // action === 'grade_speaking'
  if (!ai) {
    const words = data.transcript.trim().split(/\s+/).filter(Boolean).length;
    const score = Math.min(85, Math.max(25, words * 3));
    return NextResponse.json({
      ok: true,
      scorePct: score,
      feedbackId: 'Jawaban bicaramu sudah tercatat dan digabung ke skor akhir.',
    });
  }

  try {
    const prompt = [
      'Grade this short English speaking placement test response from an Indonesian learner.',
      `Prompt: "${data.prompt}"`,
      `Transcript: "${data.transcript}"`,
      'Return JSON: scorePct (0..100 integer based on clarity, grammar, vocabulary, and relevance), estimatedCefr (A1..C1), feedbackId (1 concise sentence in Bahasa Indonesia).',
    ].join('\n');

    const res = await generateJsonWithFallback(
      ai,
      prompt,
      {
        type: Type.OBJECT,
        required: ['scorePct', 'estimatedCefr', 'feedbackId'],
        properties: {
          scorePct: { type: Type.INTEGER },
          estimatedCefr: { type: Type.STRING, enum: [...CEFR_LEVELS.slice(0, 5)] },
          feedbackId: { type: Type.STRING },
        },
      },
      0.2
    );

    const json = JSON.parse(res.text || '{}') as {
      scorePct?: number;
      feedbackId?: string;
    };
    const out = NextResponse.json({
      ok: true,
      scorePct: Math.max(0, Math.min(100, Number(json.scorePct ?? 50))),
      feedbackId: json.feedbackId || 'Penilaian speaking berhasil digabungkan.',
    });
    attachDeviceCookie(out, deviceId, isNew);
    return out;
  } catch {
    const words = data.transcript.trim().split(/\s+/).filter(Boolean).length;
    return NextResponse.json({
      ok: true,
      scorePct: Math.min(85, Math.max(25, words * 3)),
      feedbackId: 'Jawaban bicaramu sudah tercatat dan digabung ke skor akhir.',
    });
  }
}
