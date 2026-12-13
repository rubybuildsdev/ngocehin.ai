/**
 * AudioWorkletProcessor untuk menangkap audio mikrofon,
 * melakukan downsampling ke PCM 16-bit 16kHz mono,
 * dan menghitung RMS amplitude untuk animasi maskot + local VAD.
 */
class Pcm16kProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetSampleRate = 16000;
    this.buffer = [];
    this.chunkSamples = 1600; // 100ms pada 16kHz
    this.muted = false;

    this.port.onmessage = (event) => {
      if (event.data && typeof event.data.muted === 'boolean') {
        this.muted = event.data.muted;
      }
    };
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;

    const channel = input[0];
    const ratio = sampleRate / this.targetSampleRate;

    // Hitung RMS dari frame masuk
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) {
      sumSq += channel[i] * channel[i];
    }
    const rms = Math.sqrt(sumSq / channel.length);

    if (this.muted) {
      this.port.postMessage({ type: 'rms', rms: 0 });
      return true;
    }

    // Downsample linear sederhana ke 16kHz
    const outLength = Math.floor(channel.length / ratio);
    for (let i = 0; i < outLength; i++) {
      const idx = Math.floor(i * ratio);
      const s = Math.max(-1, Math.min(1, channel[idx] || 0));
      this.buffer.push(s < 0 ? s * 0x8000 : s * 0x7fff);
    }

    if (this.buffer.length >= this.chunkSamples) {
      const slice = this.buffer.splice(0, this.chunkSamples);
      const int16 = new Int16Array(slice);
      this.port.postMessage(
        { type: 'pcm', rms, buffer: int16.buffer },
        [int16.buffer]
      );
    } else {
      this.port.postMessage({ type: 'rms', rms });
    }

    return true;
  }
}

registerProcessor('pcm16k-processor', Pcm16kProcessor);
