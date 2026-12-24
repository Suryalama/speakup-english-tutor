// Browser audio: microphone capture (16 kHz PCM via AudioWorklet) and
// gapless playback of the tutor's 24 kHz PCM voice. Built for iPhone Safari.
import { base64ToBytes, pcm16ToFloat32, bytesToBase64 } from './pcm.js';

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.micStream = null;
    this.micSource = null;
    this.worklet = null;
    this.sink = null;
    this.outGain = null;
    this.nextTime = 0;
    this.sources = new Set();
    this.onChunk = null;     // (base64Pcm16k, level) => void
    this.onPlaying = null;   // (isPlaying) => void
    this.micEnabled = true;
    this.playing = false;
  }

  // MUST be called inside a tap/click handler (iOS unlocks audio only on a user gesture).
  async unlock() {
    if (!this.ctx) {
      // iOS 17+: tell Safari we record and play at the same time (keeps speaker volume normal).
      try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch {}
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'interactive' });
      this.outGain = this.ctx.createGain();
      this.outGain.gain.value = 1;
      this.outGain.connect(this.ctx.destination);
    }
    if (this.ctx.state !== 'running') await this.ctx.resume();
    // Play one silent buffer: needed on some iOS versions to really start output.
    const b = this.ctx.createBuffer(1, 1, 24000);
    const s = this.ctx.createBufferSource();
    s.buffer = b; s.connect(this.outGain); s.start();
    return this.ctx.state;
  }

  isRunning() { return !!this.ctx && this.ctx.state === 'running'; }

  async startMic() {
    if (this.micStream && this.micStream.getAudioTracks().some((t) => t.readyState === 'live')) return;
    this.stopMic();
    this.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      video: false,
    });
    if (!this.worklet) {
      await this.ctx.audioWorklet.addModule(new URL('./mic-worklet.js', import.meta.url).href);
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
    this.micSource = this.ctx.createMediaStreamSource(this.micStream);
    this.micSource.connect(this.worklet);
  }

  micAlive() { return !!this.micStream && this.micStream.getAudioTracks().some((t) => t.readyState === 'live'); }

  stopMic() {
    try { this.micSource && this.micSource.disconnect(); } catch {}
    this.micSource = null;
    if (this.micStream) for (const t of this.micStream.getTracks()) t.stop();
    this.micStream = null;
  }

  playChunk(b64) {
    if (!this.ctx) return;
    const samples = pcm16ToFloat32(base64ToBytes(b64));
    if (!samples.length) return;
    const buf = this.ctx.createBuffer(1, samples.length, 24000);
    buf.getChannelData(0).set(samples);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.outGain);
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
  }

  // The learner started talking over the tutor: stop the voice at once.
  stopPlayback() {
    for (const s of this.sources) { try { s.onended = null; s.stop(); } catch {} }
    this.sources.clear();
    this.nextTime = 0;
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
