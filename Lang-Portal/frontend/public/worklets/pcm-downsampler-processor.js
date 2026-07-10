// pcm-downsampler-processor.js — AudioWorkletProcessor that downsamples the
// mic's native sample rate (typically 48000Hz) to 16kHz mono Int16 PCM for
// the Gemini Live API, and batches small render quanta (128 samples, ~2.7ms
// at 48kHz) into ~100-200ms chunks before posting them to the main thread.

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_DURATION_SEC = 0.15;

class PcmDownsamplerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / TARGET_SAMPLE_RATE;
    this.samplesPerChunk = Math.round(TARGET_SAMPLE_RATE * CHUNK_DURATION_SEC);
    this.buffer = new Int16Array(this.samplesPerChunk);
    this.bufferIndex = 0;
    // Fractional position (in input-sample units) of the next output sample,
    // relative to the start of the current process() call's input buffer.
    // Carries the sub-quantum remainder across calls since `ratio` rarely
    // divides 128 evenly.
    this.pos = 0;
  }

  process(inputs) {
    const input = inputs[0];
    const channel = input && input[0];
    if (!channel || channel.length === 0) {
      return true;
    }

    let i = this.pos;
    while (i < channel.length) {
      const idx = Math.min(Math.round(i), channel.length - 1);
      const sample = Math.max(-1, Math.min(1, channel[idx]));
      this.buffer[this.bufferIndex++] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;

      if (this.bufferIndex >= this.samplesPerChunk) {
        const chunk = this.buffer.buffer.slice(0);
        this.port.postMessage(chunk, [chunk]);
        this.buffer = new Int16Array(this.samplesPerChunk);
        this.bufferIndex = 0;
      }

      i += this.ratio;
    }
    this.pos = i - channel.length;

    return true;
  }
}

registerProcessor('pcm-downsampler-processor', PcmDownsamplerProcessor);
