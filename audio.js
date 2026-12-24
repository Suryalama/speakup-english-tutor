// Browser audio: microphone capture (16 kHz PCM via AudioWorklet) and
// gapless playback of the tutor's 24 kHz PCM voice. Built for iPhone Safari.
import { base64ToBytes, pcm16ToFloat32, bytesToBase64 } from './pcm.js?v=130';

export function rateFromMime(mime, fallback = 24000) {
  const m = /rate=(\d+)/.exec(mime || '');
  const r = m ? Number(m[1]) : fallback;
  return r >= 8000 && r <= 96000 ? r : fallback;
}

// A short WAV tone, for a sound check that does not depend on Web Audio.
export function toneWav(seconds = 0.7, rate = 24000) {
  const n = Math.floor(seconds * rate);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const t = i / rate;
    const f = t < seconds / 2 ? 660 : 880;
    const env = Math.min(1, t * 20, (seconds - t) * 20);
    v.setInt16(44 + i * 2, Math.round(Math.sin(2 * Math.PI * f * t) * 0.5 * env * 32767), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export class AudioEngine {
  // outputMode 'normal': Web Audio straight to the speaker.
  // outputMode 'media': Web Audio through a hidden <audio> element (a workaround
  // for iPhones that send Web Audio to the quiet earpiece while the mic is on).
  constructor({ outputMode = 'normal', volume = 2, hearSounds = true } = {}) {
    this.outputMode = outputMode;
    this.hearSounds = hearSounds;
    this.volume = volume;
    this.ctx = null;
    this.micStream = null;
    this.micSource = null;
    this.worklet = null;
    this.sink = null;
    this.outGain = null;
    this.mediaEl = null;
    this.nextTime = 0;
    this.sources = new Set();
    this.onChunk = null;     // (base64Pcm16k, level) => void
    this.onPlaying = null;   // (isPlaying) => void
    this.onStalled = null;   // () => void : sound is scheduled but the audio clock is not moving
    this.micEnabled = true;
    this.playing = false;
    this.watch = null;
  }

  buildContext() {
    const AC = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AC({ latencyHint: 'interactive' });
    // Louder output with a limiter: iPhones turn playback down while the mic is on.
    const comp = this.ctx.createDynamicsCompressor();
    try {
      comp.threshold.value = -20; comp.knee.value = 10; comp.ratio.value = 6;
      comp.attack.value = 0.003; comp.release.value = 0.2;
    } catch {}
    this.outGain = this.ctx.createGain();
    this.outGain.gain.value = this.volume;
    // The analyser sits in the chain so the avatar's mouth can follow Sam's voice.
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.levelBuf = new Uint8Array(this.analyser.fftSize);
    comp.connect(this.analyser);
    this.analyser.connect(this.outGain);
    this.outIn = comp;
    if (this.outputMode === 'media' && this.ctx.createMediaStreamDestination) {
      const dest = this.ctx.createMediaStreamDestination();
      this.outGain.connect(dest);
      if (!this.mediaEl) {
        this.mediaEl = document.createElement('audio');
        this.mediaEl.setAttribute('playsinline', '');
        this.mediaEl.autoplay = true;
      }
      this.mediaEl.srcObject = dest.stream;
    } else {
      this.outGain.connect(this.ctx.destination);
    }
    this.worklet = null;
    this.sink = null;
  }

  // MUST be called inside a tap/click handler (iOS unlocks audio only on a user gesture).
  async unlock() {
    if (!this.ctx) this.buildContext();
    const p = this.ctx.state !== 'running' ? this.ctx.resume() : Promise.resolve();
    if (this.mediaEl) this.mediaEl.play().catch(() => {});
    await p;
    // Play one silent buffer: needed on some iOS versions to really start output.
    const b = this.ctx.createBuffer(1, 1, 24000);
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.connect(this.outIn); s.start();
    return this.ctx.state;
  }

  isRunning() { return !!this.ctx && this.ctx.state === 'running'; }

  // Loudness of Sam's voice right now, 0..1 (for the avatar's mouth).
  outputLevel() {
    if (!this.analyser || !this.playing) return 0;
    this.analyser.getByteTimeDomainData(this.levelBuf);
    let sum = 0;
    for (let i = 0; i < this.levelBuf.length; i++) { const v = (this.levelBuf[i] - 128) / 128; sum += v * v; }
    return Math.min(1, Math.sqrt(sum / this.levelBuf.length) * 4);
  }

  // True when the audio clock really moves (a 'running' context can still be stuck on iOS).
  async clockMoves(ms = 300) {
    if (!this.ctx) return false;
    const t0 = this.ctx.currentTime;
    await new Promise((r) => setTimeout(r, ms));
    return !!this.ctx && this.ctx.currentTime - t0 > (ms / 1000) * 0.3;
  }

  async ensureWorklet() {
    if (this.worklet) return;
    await this.ctx.audioWorklet.addModule(new URL('./mic-worklet.js?v=130', import.meta.url).href);
    this.worklet = new AudioWorkletNode(this.ctx, 'mic-processor', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    this.worklet.port.onmessage = (ev) => {
      if (!this.micEnabled || !this.onChunk) return;
      this.onChunk(bytesToBase64(new Uint8Array(ev.data.pcm)), ev.data.level);
    };
    // Connect through a muted gain so the graph keeps pulling audio, without echoing the mic.
    this.sink = this.ctx.createGain();
    this.sink.gain.value = 0;
    this.worklet.connect(this.sink);
    this.sink.connect(this.ctx.destination);
  }

  connectMic() {
    try { this.micSource && this.micSource.disconnect(); } catch {}
    this.micSource = this.ctx.createMediaStreamSource(this.micStream);
    this.micSource.connect(this.worklet);
  }

  async startMic() {
    if (this.micAlive()) return;
    this.stopMic();
    this.micStream = await navigator.mediaDevices.getUserMedia({
      // With hearSounds on, the noise filter stays off so Sam can hear sounds around you, not only your voice.
      audio: { echoCancellation: true, noiseSuppression: !this.hearSounds, autoGainControl: true, channelCount: 1 },
      video: false,
    });
    // Starting the mic can pause the audio on iPhone; try to wake it up again.
    if (this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch {} }
    await this.ensureWorklet();
    this.connectMic();
  }

  // Call from a tap. Wakes up the sound, and if the audio clock is still stuck,
  // builds a fresh audio context and reconnects the microphone to it.
  async repair() {
    this.stopPlayback();
    if (this.ctx && this.ctx.state !== 'running') { try { await this.ctx.resume(); } catch {} }
    if (this.mediaEl) this.mediaEl.play().catch(() => {});
    if (this.ctx && this.ctx.state === 'running' && await this.clockMoves(250)) return 'resumed';
    const old = this.ctx;
    try { this.micSource && this.micSource.disconnect(); } catch {}
    this.micSource = null;
    this.buildContext();
    const p = this.ctx.resume();
    if (this.mediaEl) this.mediaEl.play().catch(() => {});
    try { old && old.close(); } catch {}
    await p.catch(() => {});
    if (this.micAlive()) { await this.ensureWorklet(); this.connectMic(); }
    return 'rebuilt';
  }

  micAlive() { return !!this.micStream && this.micStream.getAudioTracks().some((t) => t.readyState === 'live'); }

  stopMic() {
    try { this.micSource && this.micSource.disconnect(); } catch {}
    this.micSource = null;
    if (this.micStream) for (const t of this.micStream.getTracks()) t.stop();
    this.micStream = null;
  }

  // chunk: base64 string, or { data, mimeType } from the live session.
  playChunk(chunk) {
    if (!this.ctx) return;
    const b64 = typeof chunk === 'string' ? chunk : chunk && chunk.data;
    const rate = rateFromMime(typeof chunk === 'string' ? '' : chunk && chunk.mimeType);
    if (!b64) return;
    const samples = pcm16ToFloat32(base64ToBytes(b64));
    if (!samples.length) return;
    const buf = this.ctx.createBuffer(1, samples.length, rate);
    buf.getChannelData(0).set(samples);
    this.schedule(buf);
  }

  schedule(buf) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.outIn);
    const now = this.ctx.currentTime;
    if (this.nextTime < now + 0.03) this.nextTime = now + 0.06; // small cushion against gaps
    src.start(this.nextTime);
    this.nextTime += buf.duration;
    this.sources.add(src);
    this.setPlaying(true);
    src.onended = () => {
      this.sources.delete(src);
      if (!this.sources.size) this.setPlaying(false);
    };
    this.startWatch();
  }

  // If sound is queued but the audio clock does not move, iOS has paused our audio.
  startWatch() {
    if (this.watch || !this.ctx) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime;
    this.watch = setTimeout(() => {
      this.watch = null;
      if (this.ctx !== ctx || !this.sources.size) return;
      if (ctx.state !== 'running' || ctx.currentTime - t0 < 0.3) {
        this.stopPlayback();
        if (this.onStalled) this.onStalled();
      }
    }, 1200);
  }

  // Two short notes through the same path as Sam's voice.
  chime() {
    if (!this.ctx) return;
    const rate = 24000; const secs = 0.6;
    const buf = this.ctx.createBuffer(1, Math.floor(rate * secs), rate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) {
      const t = i / rate; const f = t < secs / 2 ? 660 : 880;
      d[i] = Math.sin(2 * Math.PI * f * t) * 0.4 * Math.min(1, t * 20, (secs - t) * 20);
    }
    this.schedule(buf);
  }

  // The learner started talking over the tutor: stop the voice at once.
  stopPlayback() {
    for (const s of this.sources) { try { s.onended = null; s.stop(); } catch {} }
    this.sources.clear();
    this.nextTime = 0;
    clearTimeout(this.watch); this.watch = null;
    this.setPlaying(false);
  }

  setPlaying(p) {
    if (this.playing === p) return;
    this.playing = p;
    if (this.onPlaying) this.onPlaying(p);
  }

  async close() {
    this.stopPlayback();
    this.stopMic();
    try { this.worklet && this.worklet.disconnect(); } catch {}
    this.worklet = null;
    this.sink = null;
    if (this.mediaEl) { try { this.mediaEl.pause(); this.mediaEl.srcObject = null; } catch {} }
    if (this.ctx) { try { await this.ctx.close(); } catch {} }
    this.ctx = null;
  }
}

// Camera: shows a preview and grabs small JPEG frames for the tutor.
export class Camera {
  constructor(videoEl) {
    this.video = videoEl;
    this.stream = null;
    this.facing = 'environment';
    this.canvas = document.createElement('canvas');
    this.timer = null;
  }
  async start(facing = this.facing) {
    this.stop();
    this.facing = facing;
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15, max: 30 } },
      audio: false,
    });
    this.video.srcObject = this.stream;
    this.video.muted = true;
    this.video.setAttribute('playsinline', '');
    await this.video.play().catch(() => {});
  }
  async flip() { return this.start(this.facing === 'user' ? 'environment' : 'user'); }
  isOn() { return !!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live'); }
  // Returns base64 JPEG (max 640 px wide) or null.
  grab(quality = 0.6) {
    const v = this.video;
    if (!this.isOn() || !v.videoWidth) return null;
    const scale = Math.min(1, 640 / v.videoWidth);
    const w = Math.round(v.videoWidth * scale);
    const h = Math.round(v.videoHeight * scale);
    if (this.canvas.width !== w) this.canvas.width = w;
    if (this.canvas.height !== h) this.canvas.height = h;
    const g = this.canvas.getContext('2d');
    g.drawImage(v, 0, 0, w, h);
    const url = this.canvas.toDataURL('image/jpeg', quality);
    const i = url.indexOf(',');
    return i > 0 ? url.slice(i + 1) : null;
  }
  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    if (this.video) this.video.srcObject = null;
  }
}
