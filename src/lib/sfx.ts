let sharedAudioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (window.localStorage.getItem('ngocehin_sfx') === '0') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function tone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playDing() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 784, 0, 0.14, 'sine', 0.08);
  tone(ctx, 1046.5, 0.07, 0.2, 'sine', 0.09);
}

export function playPop() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 520, 0, 0.07, 'triangle', 0.05);
}

export function playError() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 240, 0, 0.14, 'triangle', 0.07);
  tone(ctx, 196, 0.08, 0.18, 'triangle', 0.06);
}

export function playFanfare() {
  const ctx = getCtx();
  if (!ctx) return;
  tone(ctx, 523.25, 0, 0.14, 'sine', 0.08);
  tone(ctx, 659.25, 0.09, 0.14, 'sine', 0.08);
  tone(ctx, 783.99, 0.18, 0.26, 'sine', 0.1);
}
