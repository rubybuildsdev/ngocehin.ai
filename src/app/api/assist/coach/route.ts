import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { GEMINI_MODELS, isModelFallbackEligible } from '@/lib/gemini-models';
import {
  attachDeviceCookie,
  checkEvalRateLimit,
  getClientIp,
  getDeviceContext,
  isOriginAllowed,
  readJsonWithLimit,
} from '@/lib/rate-limit';
import { LEARNER_LEVELS, normalizeLearnerLevel, sanitizeTopic } from '@/lib/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 24_000;

const coachRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('translate_hint'),
    textId: z.string().trim().min(1).max(240),
    level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
    topic: z.string().max(80).optional(),
  }),
  z.object({
    action: z.literal('warmup_phrases'),
    topic: z.string().trim().min(1).max(100),
    level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
  }),
  z.object({
    action: z.literal('listening_quiz'),
    level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
    interests: z.array(z.string().max(40)).max(6).optional().default([]),
  }),
  z.object({
    action: z.literal('vocab_examples'),
    words: z
      .array(
        z.object({
          id: z.string().min(1).max(80),
          word: z.string().trim().min(1).max(60),
          meaning_id: z.string().trim().min(1).max(120),
        })
      )
      .min(1)
      .max(8),
    interests: z.array(z.string().max(40)).max(6).optional().default([]),
    level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
  }),
  z.object({
    action: z.literal('weekly_insight'),
    level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
    weakestSkill: z.string().max(40).default('grammar'),
    sessionsSummary: z
      .array(
        z.object({
          topic: z.string().max(80),
          band: z.number().min(0).max(9),
          grammar: z.number().min(0).max(9),
          fluency: z.number().min(0).max(9),
          lexical: z.number().min(0).max(9),
        })
      )
      .max(10)
      .default([]),
  }),
  z.object({
    action: z.literal('hesitation_check'),
    lastUserText: z.string().max(400).default(''),
    silenceSec: z.number().min(0).max(120).optional().default(0),
    level: z.preprocess((v) => normalizeLearnerLevel(v), z.enum(LEARNER_LEVELS)).default('B1'),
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
  primaryModel: string,
  fallbackModel: string,
  contents: string,
  responseSchema: Record<string, unknown>,
  temperature = 0.35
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
    return await callModel(primaryModel);
  } catch (err) {
    if (fallbackModel !== primaryModel && isModelFallbackEligible(err)) {
      return await callModel(fallbackModel);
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

  const parsed = coachRequestSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Permintaan tidak valid.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { deviceId, isNew } = getDeviceContext(req);
  const rateLimit = await checkEvalRateLimit(deviceId, ip);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: rateLimit.error || 'Terlalu banyak permintaan. Coba lagi nanti.' },
      { status: rateLimit.status || 429 }
    );
  }

  const ai = getAiClient();
  if (!ai) {
    return NextResponse.json({ error: 'Layanan AI sedang tidak tersedia.' }, { status: 500 });
  }

  const data = parsed.data;

  try {
    if (data.action === 'translate_hint') {
      const safeTopic = sanitizeTopic(data.topic || 'Free Talk');
      const prompt = [
        `You are an English speaking coach helping an Indonesian learner (CEFR ${data.level}) during a conversation about "${safeTopic}".`,
        `Translate/adapt this Indonesian thought into natural spoken English: "${sanitizeTopic(data.textId)}"`,
        'Provide:',
        '- casual: natural everyday spoken English sentence',
        '- polite: slightly more polite/clear English sentence',
        '- tipId: very short 1-sentence tip in Bahasa Indonesia (max 15 words).',
      ].join('\n');

      const res = await generateJsonWithFallback(
        ai,
        GEMINI_MODELS.evalPrimary,
        GEMINI_MODELS.evalFallback,
        prompt,
        {
          type: Type.OBJECT,
          required: ['casual', 'polite', 'tipId'],
          properties: {
            casual: { type: Type.STRING },
            polite: { type: Type.STRING },
            tipId: { type: Type.STRING },
          },
        }
      );

      const json = JSON.parse(res.text || '{}');
      const out = NextResponse.json({ ok: true, data: json });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }

    if (data.action === 'warmup_phrases') {
      const safeTopic = sanitizeTopic(data.topic);
      const prompt = [
        `Generate 3 short, practical spoken English warm-up phrases for an Indonesian learner (CEFR ${data.level}) about to practice the topic: "${safeTopic}".`,
        'Each phrase should be 4-10 words long, natural, and easy to say aloud, paired with a concise Bahasa Indonesia meaning.',
      ].join('\n');

      const res = await generateJsonWithFallback(
        ai,
        GEMINI_MODELS.evalPrimary,
        GEMINI_MODELS.evalFallback,
        prompt,
        {
          type: Type.OBJECT,
          required: ['phrases'],
          properties: {
            phrases: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['en', 'id'],
                properties: {
                  en: { type: Type.STRING },
                  id: { type: Type.STRING },
                },
              },
            },
          },
        }
      );

      const json = JSON.parse(res.text || '{"phrases":[]}');
      const out = NextResponse.json({ ok: true, data: json });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }

    if (data.action === 'listening_quiz') {
      const interestText =
        data.interests.map((x) => sanitizeTopic(x)).filter(Boolean).join(', ') || 'everyday life';
      const prompt = [
        `Create 1 short spoken English listening comprehension item for an Indonesian learner (CEFR ${data.level}).`,
        `Theme/interests: ${interestText}.`,
        'Return JSON:',
        '- sentence: 1 natural spoken English sentence (7-14 words)',
        '- meaningId: concise Bahasa Indonesia meaning of the whole sentence',
        '- questionId: a short question in Bahasa Indonesia asking what the speaker meant',
        '- options: 3 short Bahasa Indonesia answer choices (1 right, 2 plausible distractors)',
        '- correctOption: exact string matching the right choice in options.',
      ].join('\n');

      const res = await generateJsonWithFallback(
        ai,
        GEMINI_MODELS.evalPrimary,
        GEMINI_MODELS.evalFallback,
        prompt,
        {
          type: Type.OBJECT,
          required: ['sentence', 'meaningId', 'questionId', 'options', 'correctOption'],
          properties: {
            sentence: { type: Type.STRING },
            meaningId: { type: Type.STRING },
            questionId: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctOption: { type: Type.STRING },
          },
        },
        0.65
      );

      const json = JSON.parse(res.text || '{}');
      const out = NextResponse.json({ ok: true, data: json });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }

    if (data.action === 'vocab_examples') {
      const interestText =
        data.interests.map((x) => sanitizeTopic(x)).filter(Boolean).join(', ') || 'daily life';
      const wordList = data.words
        .map((w) => `- id: "${w.id}", word: "${sanitizeTopic(w.word)}", meaning: "${sanitizeTopic(w.meaning_id)}"`)
        .join('\n');

      const prompt = [
        `Rewrite natural spoken English example sentences (CEFR ${data.level}) for these vocabulary items, tailored to these personal interests: ${interestText}.`,
        'Each example_sentence MUST naturally contain the exact target word, be 6-14 words long, and feel like real everyday speech.',
        wordList,
      ].join('\n');

      const res = await generateJsonWithFallback(
        ai,
        GEMINI_MODELS.evalPrimary,
        GEMINI_MODELS.evalFallback,
        prompt,
        {
          type: Type.OBJECT,
          required: ['examples'],
          properties: {
            examples: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                required: ['id', 'example_sentence'],
                properties: {
                  id: { type: Type.STRING },
                  example_sentence: { type: Type.STRING },
                },
              },
            },
          },
        },
        0.55
      );

      const json = JSON.parse(res.text || '{"examples":[]}');
      const out = NextResponse.json({ ok: true, data: json });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }

    if (data.action === 'weekly_insight') {
      const summaryLines = data.sessionsSummary
        .map(
          (s) =>
            `topic="${sanitizeTopic(s.topic)}" band=${s.band} grammar=${s.grammar} fluency=${s.fluency} lexical=${s.lexical}`
        )
        .join('\n');

      const prompt = [
        `You are a friendly English coach writing a concise weekly progress insight in Bahasa Indonesia for a CEFR ${data.level} learner.`,
        `Weakest skill: ${sanitizeTopic(data.weakestSkill)}.`,
        `Recent sessions:\n${summaryLines || 'No recent sessions yet.'}`,
        'Return JSON:',
        '- summaryId: 1-2 encouraging sentences in Bahasa Indonesia summarizing their progress',
        '- focusTipId: 1 concrete actionable speaking tip for this week in Bahasa Indonesia',
        '- dailyQuestTitle: short fun daily speaking mission title in Bahasa Indonesia (max 8 words)',
        '- dailyQuestHint: 1 short example phrase or instruction in Bahasa Indonesia/English.',
      ].join('\n');

      const res = await generateJsonWithFallback(
        ai,
        GEMINI_MODELS.evalPrimary,
        GEMINI_MODELS.evalFallback,
        prompt,
        {
          type: Type.OBJECT,
          required: ['summaryId', 'focusTipId', 'dailyQuestTitle', 'dailyQuestHint'],
          properties: {
            summaryId: { type: Type.STRING },
            focusTipId: { type: Type.STRING },
            dailyQuestTitle: { type: Type.STRING },
            dailyQuestHint: { type: Type.STRING },
          },
        },
        0.45
      );

      const json = JSON.parse(res.text || '{}');
      const out = NextResponse.json({ ok: true, data: json });
      attachDeviceCookie(out, deviceId, isNew);
      return out;
    }

    // action === 'hesitation_check' -> powered by Decision 1 (10K RPD) with fallback
    const prompt = [
      `Classify if this Indonesian English learner (CEFR ${data.level}) seems stuck or mixing Indonesian and would benefit from a quick "Bisikin Inggrisnya" translation hint.`,
      `Last user utterance: "${sanitizeTopic(data.lastUserText)}"`,
      `Current silence seconds: ${data.silenceSec}`,
      'Return JSON: needsHint (boolean), reason ("indonesian_mix" | "short_stuck" | "none"), suggestedPromptId (short Indonesian nudge if needsHint is true, else "").',
    ].join('\n');

    const res = await generateJsonWithFallback(
      ai,
      GEMINI_MODELS.decision,
      GEMINI_MODELS.evalFallback,
      prompt,
      {
        type: Type.OBJECT,
        required: ['needsHint', 'reason', 'suggestedPromptId'],
        properties: {
          needsHint: { type: Type.BOOLEAN },
          reason: { type: Type.STRING, enum: ['indonesian_mix', 'short_stuck', 'none'] },
          suggestedPromptId: { type: Type.STRING },
        },
      },
      0.1
    );

    const json = JSON.parse(res.text || '{"needsHint":false,"reason":"none","suggestedPromptId":""}');
    const out = NextResponse.json({ ok: true, data: json });
    attachDeviceCookie(out, deviceId, isNew);
    return out;
  } catch (err) {
    console.error('[api/assist/coach] error:', err);
    return NextResponse.json({ error: 'Gagal memproses bantuan AI.' }, { status: 502 });
  }
}
