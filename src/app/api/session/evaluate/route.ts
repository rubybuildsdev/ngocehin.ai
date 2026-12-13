import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'node:crypto';
import { evaluateRequestSchema, evaluationOutputSchema } from '@/lib/schemas';
import { buildEvaluationPrompt, EVAL_PROMPT_VERSION } from '@/lib/prompts';
import { signDeviceId, verifyDeviceCookie } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEVICE_COOKIE_NAME = 'sp_device';

// Rate limit ringan per device/IP khusus endpoint evaluasi (20 req/jam)
const evalCounters = new Map<string, { count: number; resetAt: number }>();

function checkSimpleEvalLimit(key: string, limit: number): boolean {
  const now = Date.now();
  const entry = evalCounters.get(key);
  if (!entry || entry.resetAt <= now) {
    evalCounters.set(key, { count: 1, resetAt: now + 3600 * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const parsed = evaluateRequestSchema.safeParse(body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Transkrip tidak memenuhi syarat evaluasi.';
    return NextResponse.json(
      { error: firstIssue, details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('x-real-ip') ||
    '127.0.0.1';

  const existingDeviceId = verifyDeviceCookie(req.cookies.get(DEVICE_COOKIE_NAME)?.value);
  const deviceId = existingDeviceId || crypto.randomUUID();

  const enforceLimits =
    process.env.NODE_ENV === 'production' || process.env.ENFORCE_DEV_LIMITS === 'true';
  if (
    enforceLimits &&
    (!checkSimpleEvalLimit(`dev:${deviceId}`, 20) || !checkSimpleEvalLimit(`ip:${ip}`, 60))
  ) {
    return NextResponse.json(
      { error: 'Terlalu banyak permintaan evaluasi dalam satu jam. Coba lagi nanti.' },
      { status: 429 }
    );
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: 'GEMINI_API_KEY belum dikonfigurasi.' }, { status: 500 });
  }

  const evalModel = process.env.GEMINI_EVAL_MODEL || 'gemini-2.5-flash';
  const ai = new GoogleGenAI({ apiKey });

  try {
    const prompt = buildEvaluationPrompt(parsed.data);

    const response = await ai.models.generateContent({
      model: evalModel,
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
          },
        },
      },
    });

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

    rawJson.overall_band = clampBand(rawJson.overall_band);
    if (rawJson.subscores) {
      rawJson.subscores.fluency = clampBand(rawJson.subscores.fluency);
      rawJson.subscores.lexical = clampBand(rawJson.subscores.lexical);
      rawJson.subscores.grammar = clampBand(rawJson.subscores.grammar);
      rawJson.subscores.coherence = clampBand(rawJson.subscores.coherence);
    }

    const validated = evaluationOutputSchema.parse(rawJson);

    const res = NextResponse.json(
      {
        evaluation: validated,
        modelVersion: evalModel,
        promptVersion: EVAL_PROMPT_VERSION,
      },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );

    if (!existingDeviceId) {
      res.cookies.set(DEVICE_COOKIE_NAME, signDeviceId(deviceId), {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 90,
      });
    }

    return res;
  } catch (err) {
    console.error('[api/session/evaluate] error:', err);
    return NextResponse.json(
      { error: 'Evaluasi sesi gagal diproses. Data tersimpan lokal dan bisa dicoba ulang.' },
      { status: 502 }
    );
  }
}
