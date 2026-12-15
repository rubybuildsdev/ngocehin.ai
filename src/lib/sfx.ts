let sharedAudioCtx: AudioContext | null = null;

function createOrGetCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (window.localStorage.getItem('ngocehin_sfx') === '0') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

export function unlockSfxAudio(): void {
  const ctx = createOrGetCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

async function withResumedCtx(fn: (ctx: AudioContext) => void): Promise<void> {
  const ctx = createOrGetCtx();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return;
    }
  }
  if (ctx.state !== 'running') return;
  fn(ctx);
}

function tone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.18,
  endFreq?: number
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
  }
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.025);
}

export function playDing() {
  void withResumedCtx((ctx) => {
    tone(ctx, 784, 0, 0.14, 'sine', 0.2);
    tone(ctx, 1046.5, 0.07, 0.22, 'sine', 0.22);
  });
}

export function playPop() {
  void withResumedCtx((ctx) => {
    tone(ctx, 480, 0, 0.065, 'triangle', 0.16, 660);
  });
}

export function playBounce() {
  void withResumedCtx((ctx) => {
    tone(ctx, 360, 0, 0.09, 'sine', 0.17, 620);
  });
}

export function playError() {
  void withResumedCtx((ctx) => {
    tone(ctx, 250, 0, 0.13, 'triangle', 0.18, 210);
    tone(ctx, 196, 0.08, 0.18, 'triangle', 0.18, 160);
  });
}

export function playFanfare() {
  void withResumedCtx((ctx) => {
    tone(ctx, 523.25, 0, 0.13, 'sine', 0.18);
    tone(ctx, 659.25, 0.09, 0.13, 'sine', 0.2);
    tone(ctx, 783.99, 0.18, 0.16, 'sine', 0.22);
    tone(ctx, 1046.5, 0.28, 0.28, 'sine', 0.24);
  });
}

export function playCoin() {
  void withResumedCtx((ctx) => {
    tone(ctx, 987.77, 0, 0.08, 'sine', 0.18);
    tone(ctx, 1318.51, 0.075, 0.22, 'sine', 0.22);
  });
}
