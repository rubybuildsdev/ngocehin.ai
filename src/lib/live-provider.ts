import { GoogleGenAI, Modality } from '@google/genai';
import { buildClassicSystemInstruction } from './prompts';
import type { HelpLang, LearnerLevel, SessionMode } from './schemas';

export interface MintTokenParams {
  mode: SessionMode;
  topic: string;
  level: LearnerLevel;
  helpLang: HelpLang;
  durationSec: number;
  resumeHandle?: string;
}

export interface MintedLiveToken {
  token: string;
  model: string;
  apiVersion: string;
  newSessionExpiresAt: string;
  expiresAt: string;
  maxSessionSec: number;
}

export async function mintConstrainedLiveToken(
  params: MintTokenParams
): Promise<MintedLiveToken> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum diset di environment server.');
  }

  const model = process.env.GEMINI_LIVE_MODEL || 'gemini-4-live';
  const apiVersion = process.env.GEMINI_API_VERSION || 'v1beta';

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion },
  });

  const now = Date.now();
  const newSessionExpiresAt = new Date(now + 2 * 60 * 1000).toISOString();
  const expiresAt = new Date(now + (params.durationSec + 60) * 1000).toISOString();

  const systemInstruction = buildClassicSystemInstruction({
    topic: params.topic,
    level: params.level,
    helpLang: params.helpLang,
    mode: params.mode,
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
          sessionResumption: params.resumeHandle
            ? { handle: params.resumeHandle }
            : {},
        },
      },
    },
  });

  if (!tokenRes.name) {
    throw new Error('Gemini API tidak mengembalikan ephemeral token.');
  }

  return {
    token: tokenRes.name,
    model,
    apiVersion,
    newSessionExpiresAt,
    expiresAt,
    maxSessionSec: params.durationSec,
  };
}
