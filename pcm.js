// Pure audio + encoding helpers. No browser-only APIs, so they can be tested in Node.

export function bytesToBase64(bytes) {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

// Little-endian 16-bit PCM bytes -> Float32 samples in [-1, 1).
export function pcm16ToFloat32(bytes) {
  const n = Math.floor(bytes.length / 2);
  const out = new Float32Array(n);
  const view = new DataView(bytes.buffer, bytes.byteOffset, n * 2);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
}

export function float32ToPcm16(samples) {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    out[i] = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
  }
  return out;
}

// Streaming linear-interpolation resampler. Keeps state across blocks so
// chunk boundaries do not click. Same algorithm as worklets/mic-worklet.js.
export class StreamResampler {
  constructor(fromRate, toRate) {
    this.ratio = fromRate / toRate;
    this.pos = 0;          // fractional read position into the virtual stream
    this.prev = 0;         // last sample of the previous block
    this.hasPrev = false;
  }
  process(input) {
    const out = [];
    // Virtual buffer = [prev, ...input]; index 0 is prev.
    const offset = this.hasPrev ? 1 : 0;
    const len = input.length + offset;
    const at = (i) => (i < offset ? this.prev : input[i - offset]);
    while (this.pos + 1 < len) {
      const i = Math.floor(this.pos);
      const f = this.pos - i;
      out.push(at(i) * (1 - f) + at(i + 1) * f);
      this.pos += this.ratio;
    }
    if (input.length) {
      this.pos -= len - 1;          // re-base so the last sample becomes index 0
      this.prev = input[input.length - 1];
      this.hasPrev = true;
    }
    return Float32Array.from(out);
  }
}

// Root-mean-square level, used for the "you are speaking" meter.
export function rms(samples) {
  if (!samples.length) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return Math.sqrt(sum / samples.length);
}
