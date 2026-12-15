import type { AiPersona } from './schemas';

export type MascotState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'paused'
  | 'panic';

export type MascotSize = 'sm' | 'md' | 'lg';

export type MascotMood = 'friendly' | 'calm' | 'smug' | 'angry' | 'panic';

export type EyebrowMode = 'none' | 'gentle' | 'flat' | 'smug' | 'angry' | 'raised';

export type EyeShape = 'pill' | 'happyArc' | 'squint' | 'closed' | 'wide' | 'smugHalf';

export type MouthVariant =
  | 'smile'
  | 'bigSmile'
  | 'neutralLine'
  | 'smirk'
  | 'angryFrown'
  | 'sleepy'
  | 'thinking'
  | 'speakSoft'
  | 'speakAngry';

export interface MascotExpression {
  mood: MascotMood;
  isFiery: boolean;
  isAngrySpeech: boolean;
  showBlush: boolean;
  eyebrowMode: EyebrowMode;
  eyeShape: EyeShape;
  defaultGaze: { x: number; y: number };
  mouthVariant: MouthVariant;
  flameIntensity: 0 | 1 | 2;
}

export interface SpeechMorphMetrics {
  mouthScaleX: number;
  mouthScaleY: number;
  faceScaleX: number;
  faceScaleY: number;
  faceLiftY: number;
  ringScale: number;
}

export function resolveMascotExpression(params: {
  state: MascotState;
  persona?: AiPersona;
  isPttActive?: boolean;
  tapReaction?: boolean;
}): MascotExpression {
  const persona: AiPersona = params.persona ?? 'baik';
  const { state, isPttActive = false, tapReaction = false } = params;

  const isFiery = state === 'panic' || persona === 'marah';
  const isAngrySpeech = isFiery && (state === 'speaking' || state === 'panic');

  const mood: MascotMood =
    state === 'panic'
      ? 'panic'
      : persona === 'marah'
        ? 'angry'
        : persona === 'sarkas'
          ? 'smug'
          : persona === 'netral'
            ? 'calm'
            : 'friendly';

  const showBlush = persona === 'baik' && !isFiery && state !== 'paused';

  let eyebrowMode: EyebrowMode = 'gentle';
  if (state === 'paused') {
    eyebrowMode = 'none';
  } else if (isFiery) {
    eyebrowMode = 'angry';
  } else if (persona === 'sarkas') {
    eyebrowMode = 'smug';
  } else if (persona === 'netral') {
    eyebrowMode = 'flat';
  } else if (state === 'listening' || isPttActive || tapReaction) {
    eyebrowMode = 'raised';
  }

  let eyeShape: EyeShape = 'pill';
  if (state === 'paused') {
    eyeShape = 'closed';
  } else if (state === 'panic') {
    eyeShape = 'wide';
  } else if (persona === 'marah') {
    eyeShape = 'squint';
  } else if (tapReaction && persona === 'baik') {
    eyeShape = 'happyArc';
  } else if (persona === 'sarkas') {
    eyeShape = 'smugHalf';
  } else if (isPttActive || state === 'listening') {
    eyeShape = 'pill';
  }

  const defaultGaze =
    state === 'connecting'
      ? { x: 1.5, y: -2.0 }
      : persona === 'sarkas' && state !== 'paused'
        ? { x: tapReaction ? -2.4 : 2.2, y: -0.9 }
        : { x: 0, y: 0 };

  let mouthVariant: MouthVariant;
  if (state === 'paused') {
    mouthVariant = 'sleepy';
  } else if (state === 'connecting') {
    mouthVariant = 'thinking';
  } else if (state === 'speaking' || state === 'panic') {
    mouthVariant = isFiery ? 'speakAngry' : 'speakSoft';
  } else if (persona === 'marah') {
    mouthVariant = 'angryFrown';
  } else if (persona === 'sarkas') {
    mouthVariant = 'smirk';
  } else if (persona === 'netral') {
    mouthVariant = 'neutralLine';
  } else {
    mouthVariant = tapReaction || isPttActive || state === 'listening' ? 'bigSmile' : 'smile';
  }

  const flameIntensity: 0 | 1 | 2 = !isFiery
    ? 0
    : state === 'panic' || state === 'speaking' || tapReaction
      ? 2
      : 1;

  return {
    mood,
    isFiery,
    isAngrySpeech,
    showBlush,
    eyebrowMode,
    eyeShape,
    defaultGaze,
    mouthVariant,
    flameIntensity,
  };
}

export function computeSpeechMorph(rms: number, isAngry: boolean): SpeechMorphMetrics {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(rms) ? rms : 0));
  const energy = Math.min(1, clamped * 1.9);

  if (isAngry) {
    return {
      mouthScaleX: 1.02 + energy * 0.28,
      mouthScaleY: 0.62 + energy * 1.28,
      faceScaleX: 1 + energy * 0.045,
      faceScaleY: 1 + energy * 0.055,
      faceLiftY: -energy * 2.5,
      ringScale: 1.08 + Math.min(0.28, energy * 0.28),
    };
  }

  return {
    mouthScaleX: 0.86 + energy * 0.26,
    mouthScaleY: 0.42 + energy * 1.22,
    faceScaleX: 1 - energy * 0.015,
    faceScaleY: 1 + energy * 0.045,
    faceLiftY: -energy * 2.2,
    ringScale: 1 + Math.min(0.24, energy * 0.24),
  };
}
