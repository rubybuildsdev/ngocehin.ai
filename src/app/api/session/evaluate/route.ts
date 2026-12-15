import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import { evaluateRequestSchema, evaluationOutputSchema } from '@/lib/schemas';
import { buildEvaluationPrompt, EVAL_PROMPT_VERSION } from '@/lib/prompts';
import { GEMINI_MODELS, isModelFallbackEligible } from '@/lib/gemini-models';
import {
  attachDeviceCookie,
  checkEvalRateLimit,
  getClientIp,
  getDeviceContext,
  isOriginAllowed,
  readJsonWithLimit,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 100_000;

let aiClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey });
  }
  return aiClient;
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (!isOriginAllowed(req)) {
    console.warn('[security][403]', { route: '/api/session/evaluate', reason: 'origin_denied', ip });
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }

  const bodyResult = await readJsonWithLimit(req, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }
  const body = bodyResult.data;

  const parsed = evaluateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Transkrip tidak memenuhi syarat evaluasi.';
    return NextResponse.json(
      { error: firstIssue, details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const { deviceId, isNew } = getDeviceContext(req);

  if (process.env.NODE_ENV === 'production' && isNew) {
    console.warn('[security][403]', { route: '/api/session/evaluate', reason: 'missing_device_cookie', ip });
    return NextResponse.json(
      { error: 'Sesi perangkat tidak valid. Mulai sesi latihan terlebih dahulu.' },
      { status: 403 }
    );
  }

  const rateLimit = await checkEvalRateLimit(deviceId, ip);
  if (!rateLimit.allowed) {
    console.warn('[security][429]', { route: '/api/session/evaluate', ip, deviceId });
    return NextResponse.json(
      { error: rateLimit.error || 'Terlalu banyak permintaan evaluasi. Coba lagi nanti.' },
      { status: rateLimit.status || 429 }
    );
  }

  const ai = getAiClient();
  if (!ai) {
    console.error('[api/session/evaluate] Missing GEMINI_API_KEY configuration.');
    return NextResponse.json(
      { error: 'Layanan evaluasi sedang tidak tersedia. Coba lagi nanti.' },
      { status: 500 }
    );
  }

  const primaryModel = GEMINI_MODELS.evalPrimary;
  const fallbackModel = GEMINI_MODELS.evalFallback;
  let usedModel = primaryModel;

  try {
    const prompt = buildEvaluationPrompt(parsed.data);

    const requestEvaluation = (model: string) =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          temperature: 0.2,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            required: [
              'overall_band',
              'cefr_level',
              'confidence',
              'off_topic',
              'subscores',
              'strengths',
              'areas_for_improvement',
              'corrections',
              'extracted_vocab',
            ],
            properties: {
              overall_band: { type: Type.NUMBER },
              cefr_level: { type: Type.STRING, enum: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] },
              confidence: { type: Type.STRING, enum: ['low', 'medium', 'high'] },
              off_topic: { type: Type.BOOLEAN },
              subscores: {
                type: Type.OBJECT,
                required: ['fluency', 'lexical', 'grammar', 'coherence'],
                properties: {
                  fluency: { type: Type.NUMBER },
                  lexical: { type: Type.NUMBER },
                  grammar: { type: Type.NUMBER },
                  coherence: { type: Type.NUMBER },
                },
              },
              strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
              areas_for_improvement: { type: Type.ARRAY, items: { type: Type.STRING } },
              corrections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['original', 'improved', 'reason'],
                  properties: {
                    original: { type: Type.STRING },
                    improved: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              extracted_vocab: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['word', 'meaning_id', 'example_sentence'],
                  properties: {
                    word: { type: Type.STRING },
                    phonetic: { type: Type.STRING },
                    meaning_id: { type: Type.STRING },
                    example_sentence: { type: Type.STRING },
                  },
                },
              },
              natural_upgrades: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  required: ['original', 'natural', 'note_id'],
                  properties: {
                    original: { type: Type.STRING },
                    natural: { type: Type.STRING },
                    note_id: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

    let response;
    try {
      response = await requestEvaluation(primaryModel);
    } catch (primaryErr) {
      if (fallbackModel !== primaryModel && isModelFallbackEligible(primaryErr)) {
        console.warn('[api/session/evaluate] Falling back to', fallbackModel);
        usedModel = fallbackModel;
        response = await requestEvaluation(fallbackModel);
      } else {
        throw primaryErr;
      }
    }

    const rawText = response.text;
    if (!rawText) {
      throw new Error('Model tidak mengembalikan output JSON.');
    }

    const rawJson = JSON.parse(rawText);

    // Clamp nilai band ke rentang 0..9 sebelum validasi Zod
    const clampBand = (n: unknown) => {
      const v = Number(n);
      if (!Number.isFinite(v)) return 4.0;
      return Math.min(9, Math.max(0, Math.round(v * 2) / 2));
    };

    if (rawJson.subscores) {
      rawJson.subscores.fluency = clampBand(rawJson.subscores.fluency);
      rawJson.subscores.lexical = clampBand(rawJson.subscores.lexical);
      rawJson.subscores.grammar = clampBand(rawJson.subscores.grammar);
      rawJson.subscores.coherence = clampBand(rawJson.subscores.coherence);
      const avg =
        (rawJson.subscores.fluency +
          rawJson.subscores.lexical +
          rawJson.subscores.grammar +
          rawJson.subscores.coherence) /
        4;
      rawJson.overall_band = clampBand(avg);
    } else {
      rawJson.overall_band = clampBand(rawJson.overall_band);
    }

    const validated = evaluationOutputSchema.parse(rawJson);

    const res = NextResponse.json(
      {
        evaluation: validated,
        modelVersion: usedModel,
        promptVersion: EVAL_PROMPT_VERSION,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );

    attachDeviceCookie(res, deviceId, isNew);
    return res;
  } catch (err) {
    console.error('[api/session/evaluate] error:', err);
    return NextResponse.json(
      { error: 'Evaluasi sesi gagal diproses. Data tersimpan lokal dan bisa dicoba ulang.' },
      { status: 502 }
    );
  }
}
