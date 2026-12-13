/**
 * AudioWorkletProcessor untuk menangkap audio mikrofon,
 * melakukan downsampling ke PCM 16-bit 16kHz mono (chunk 100ms = 1600 sampel),
 * dan menghitung RMS per chunk (10 Hz) tanpa alokasi berlebih di audio thread.
 */
class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.chunkSamples = 1600; // 100ms pada 16kHz
    this.buffer = new Int16Array(this.chunkSamples);
    this.offset = 0;
    this.sumSq = 0;
    this.rmsCount = 0;
    this.muted = false;

    this.port.onmessage = (event) => {
      if (event.data && typeof event.data.muted === 'boolean') {
        const nextMuted = event.data.muted;
        if (nextMuted && !this.muted) {
          this.offset = 0;
          this.sumSq = 0;
          this.rmsCount = 0;
          this.port.postMessage({ type: 'rms', rms: 0 });
        }
        this.muted = nextMuted;
      }
    };
  }

  process(inputs) {
    if (this.muted) return true;

    const input = inputs[0];
    if (!input || !input[0]) return true;

    const channel = input[0];
    const len = channel.length;
    for (let i = 0; i < len; i++) {
      const v = channel[i];
      this.sumSq += v * v;
    }
    this.rmsCount += len;

    const ratio = sampleRate / this.targetSampleRate;
    const outLength = Math.floor(len / ratio);

    for (let i = 0; i < outLength; i++) {
      const idx = Math.floor(i * ratio);
      const s = Math.max(-1, Math.min(1, channel[idx] || 0));
      this.buffer[this.offset++] = s < 0 ? s * 0x8000 : s * 0x7fff;

      if (this.offset === this.chunkSamples) {
        const out = this.buffer;
        this.buffer = new Int16Array(this.chunkSamples);
        const rms = this.rmsCount > 0 ? Math.sqrt(this.sumSq / this.rmsCount) : 0;
        this.offset = 0;
        this.sumSq = 0;
        this.rmsCount = 0;
        this.port.postMessage({ type: 'audio', pcm: out.buffer, rms }, [out.buffer]);
      }
    }

    return true;
  }
}

registerProcessor('pcm16k-processor', Pcm16kProcessor);
