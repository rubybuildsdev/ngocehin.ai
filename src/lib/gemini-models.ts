/**
 * Centralized high-RPD / Unlimited Gemini model registry.
 * Avoids low-RPD (20 RPD) text models for public endpoints.
 */
export const GEMINI_MODELS = {
  /** 500 RPD · 250K TPM — session evaluation & coaching JSON generation */
  evalPrimary: process.env.GEMINI_EVAL_MODEL || 'gemini-3.5-flash-lite',
  /** 500 RPD · 250K TPM — fallback for evaluation & coaching */
  evalFallback: process.env.GEMINI_EVAL_FALLBACK_MODEL || 'gemini-3.1-flash-lite',
  /** Unlimited RPM/RPD · 65K TPM — primary live voice conversation */
  livePrimary: process.env.GEMINI_LIVE_MODEL || 'gemini-4-live',
  /** Unlimited RPM/RPD · 1M TPM — high-TPM fallback for live voice */
  liveFallback:
    process.env.GEMINI_LIVE_FALLBACK_MODEL || 'gemini-2.5-flash-native-audio-dialog',
  /** Unlimited RPM/RPD · 20K TPM — real-time translation helper */
  liveTranslate: process.env.GEMINI_LIVE_TRANSLATE_MODEL || 'gemini-4-live-translate',
  /** Unlimited RPM/RPD · 50K TPM — real-time pronunciation transcription */
  transcribeLive: process.env.GEMINI_TRANSCRIBE_LIVE_MODEL || 'gemini-transcribe-live-1',
  /** 10K RPD · 200 RPM · 50K TPM — fast classification / hesitation check */
  decision: process.env.GEMINI_DECISION_MODEL || 'gemini-decision-1',
} as const;

export function isModelFallbackEligible(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const msg =
    err instanceof Error
      ? err.message.toLowerCase()
      : String((err as { message?: unknown }).message ?? err).toLowerCase();
  const status = (err as { status?: number }).status;
  if (status === 404 || status === 429 || status === 503) return true;
  return (
    msg.includes('429') ||
    msg.includes('quota') ||
    msg.includes('resource_exhausted') ||
    msg.includes('not found') ||
    msg.includes('not supported') ||
    msg.includes('unavailable')
  );
}
