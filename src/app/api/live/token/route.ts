import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI, Modality } from '@google/genai';
import { tokenRequestSchema, type AiPersona } from '@/lib/schemas';
import { buildClassicSystemInstruction } from '@/lib/prompts';
import { GEMINI_MODELS, isModelFallbackEligible } from '@/lib/gemini-models';
import { verifyFirebaseIdToken } from '@/lib/auth-server';
import {
  attachDeviceCookie,
  checkAndReserveQuota,
  getAccountKey,
  getClientIp,
  getDeviceContext,
  isOriginAllowed,
  readJsonWithLimit,
} from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 8192;

const PERSONA_VOICES: Record<AiPersona, string> = {
  baik: 'Aoede',
  marah: 'Fenrir',
  sarkas: 'Puck',
  netral: 'Kore',
};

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
  const ip = getClientIp(req);
  if (!isOriginAllowed(req)) {
    console.warn('[security][403]', { route: '/api/live/token', reason: 'origin_denied', ip });
    return NextResponse.json({ error: 'Origin tidak diizinkan.' }, { status: 403 });
  }

  const bodyResult = await readJsonWithLimit(req, MAX_BODY_BYTES);
  if (!bodyResult.ok) {
    return NextResponse.json({ error: bodyResult.error }, { status: bodyResult.status });
  }
  const body = bodyResult.data;

  const parsed = tokenRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Input tidak valid.', details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const { deviceId, isNew } = getDeviceContext(req);
  const authUser = await verifyFirebaseIdToken(req.headers.get('authorization'));
  const accountKey = getAccountKey(authUser?.uid, deviceId);

  const quota = await checkAndReserveQuota({
    sessionId: data.sessionId,
    deviceId,
    ip,
    mode: data.mode,
    isReconnect: data.isReconnect,
    accountKey,
    uid: authUser?.uid,
    email: authUser?.email,
    displayName: authUser?.displayName,
  });

  if (!quota.allowed) {
    console.warn('[security][quota]', {
      route: '/api/live/token',
      status: quota.status || 429,
      ip,
      deviceId,
      mode: data.mode,
      isReconnect: data.isReconnect,
    });
    return NextResponse.json(
      { error: quota.error || 'Kuota tercapai.' },
      { status: quota.status || 429 }
    );
  }

  const primaryModel = GEMINI_MODELS.livePrimary;
  const fallbackModel = GEMINI_MODELS.liveFallback;
  let model = primaryModel;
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
      persona: data.persona,
    });

    const createLiveToken = (targetModel: string) =>
      ai.authTokens.create({
        config: {
          uses: 1,
          newSessionExpireTime: newSessionExpiresAt,
          expireTime: expiresAt,
          liveConnectConstraints: {
            model: targetModel,
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: {
                    voiceName: PERSONA_VOICES[data.persona],
                  },
                },
              },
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

    let tokenRes;
    try {
      tokenRes = await createLiveToken(primaryModel);
    } catch (primaryErr) {
      if (fallbackModel !== primaryModel && isModelFallbackEligible(primaryErr)) {
        console.warn('[api/live/token] Falling back to', fallbackModel);
        model = fallbackModel;
        tokenRes = await createLiveToken(fallbackModel);
      } else {
        throw primaryErr;
      }
    }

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
        unlimited: Boolean(quota.unlimited),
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
