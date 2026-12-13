import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Modality } from '@google/genai';
import { tokenRequestSchema } from '@/lib/schemas';
import { buildClassicSystemInstruction } from '@/lib/prompts';
import {
  attachDeviceCookie,
  checkAndReserveQuota,
  getClientIp,
  getDeviceContext,
  isOriginAllowed,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 8192;

let aiClient: GoogleGenAI | null = null;
let cachedApiVersion: string | null = null;

function getAiClient(apiVersion: string): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!aiClient || cachedApiVersion !== apiVersion) {
    aiClient = new GoogleGenAI({ apiKey, httpOptions: { apiVersion } });
    cachedApiVersion = apiVersion;
  }
  return aiClient;
}

export async function POST(req: NextRequest) {
  if (!isOriginAllowed(req)) {
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }

  const contentLength = Number(req.headers.get('content-length') || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return NextResponse.json({ error: 'Ukuran permintaan terlalu besar.' }, { status: 413 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON tidak valid.' }, { status: 400 });
  }

  const parsed = tokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Input tidak valid.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const ip = getClientIp(req);
  const { deviceId, isNew } = getDeviceContext(req);

  const quota = await checkAndReserveQuota({
    sessionId: data.sessionId,
    deviceId,
    ip,
    mode: data.mode,
    isReconnect: data.isReconnect,
  });

  if (!quota.allowed) {
    return NextResponse.json(
      { error: quota.error || 'Kuota tercapai.' },
      { status: quota.status || 429 }
    );
  }

  const model = process.env.GEMINI_LIVE_MODEL || 'gemini-4-live';
  const apiVersion = process.env.GEMINI_API_VERSION || 'v1beta';
  const ai = getAiClient(apiVersion);

  if (!ai) {
    console.error('[api/live/token] Missing GEMINI_API_KEY configuration.');
    return NextResponse.json(
      { error: 'Layanan audio AI sedang tidak tersedia. Coba lagi nanti.' },
      { status: 500 }
    );
  }

  try {
    const now = Date.now();
    const newSessionExpiresAt = new Date(now + 2 * 60 * 1000).toISOString();
    const expiresAt = new Date(now + (quota.remainingSec + 60) * 1000).toISOString();

    const systemInstruction = buildClassicSystemInstruction({
      topic: data.topic,
      level: data.level,
      helpLang: data.helpLang,
      mode: data.mode,
      goal: data.goal,
      interests: data.interests,
    });

    const tokenRes = await ai.authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime: newSessionExpiresAt,
        expireTime: expiresAt,
        liveConnectConstraints: {
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: {
              parts: [{ text: systemInstruction }],
            },
            // Gemini Developer API tidak mendukung languageCodes pada AudioTranscriptionConfig
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            sessionResumption: data.resumeHandle ? { handle: data.resumeHandle } : {},
          },
        },
      },
    });

    if (!tokenRes.name) {
      throw new Error('Gemini API did not return an ephemeral token.');
    }

    const res = NextResponse.json(
      {
        token: tokenRes.name,
        model,
        apiVersion,
        newSessionExpiresAt,
        expiresAt,
        maxSessionSec: quota.remainingSec,
        sessionId: data.sessionId,
        reconnectCount: quota.reconnectCount,
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );

    attachDeviceCookie(res, deviceId, isNew);
    return res;
  } catch (err) {
    console.error('[api/live/token] mint error:', err);
    return NextResponse.json(
      { error: 'Gagal menyiapkan sesi audio AI. Coba lagi sebentar.' },
      { status: 502 }
    );
  }
}
