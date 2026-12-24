// AudioWorklet: takes microphone audio at the device rate (48 kHz on iPhone),
// resamples to 16 kHz mono, converts to 16-bit PCM and posts ~100 ms chunks.
class MicResampler {
  constructor(fromRate, toRate) {
    this.ratio = fromRate / toRate;
    this.pos = 0;
    this.prev = 0;
    this.hasPrev = false;
  }
  process(input, out) {
    const offset = this.hasPrev ? 1 : 0;
    const len = input.length + offset;
    while (this.pos + 1 < len) {
      const i = Math.floor(this.pos);
      const f = this.pos - i;
      const a = i < offset ? this.prev : input[i - offset];
      const b = i + 1 < offset ? this.prev : input[i + 1 - offset];
      out.push(a * (1 - f) + b * f);
      this.pos += this.ratio;
    }
    if (input.length) {
      this.pos -= len - 1;
      this.prev = input[input.length - 1];
      this.hasPrev = true;
    }
  }
}

class MicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // `sampleRate` is a global inside the AudioWorklet scope.
    this.resampler = new MicResampler(sampleRate, 16000);
    this.buf = [];
    this.chunk = 1600; // 100 ms at 16 kHz
    this.peak = 0;
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch && ch.length) {
      this.resampler.process(ch, this.buf);
      for (let i = 0; i < ch.length; i++) {
        const v = Math.abs(ch[i]);
        if (v > this.peak) this.peak = v;
      }
      while (this.buf.length >= this.chunk) {
        const part = this.buf.splice(0, this.chunk);
        const pcm = new Int16Array(part.length);
        for (let i = 0; i < part.length; i++) {
          const s = Math.max(-1, Math.min(1, part[i]));
          pcm[i] = s < 0 ? s * 32768 : s * 32767;
        }
        this.port.postMessage({ pcm: pcm.buffer, level: this.peak }, [pcm.buffer]);
        this.peak = 0;
      }
    }
    return true;
  }
}

registerProcessor('mic-processor', MicProcessor);
