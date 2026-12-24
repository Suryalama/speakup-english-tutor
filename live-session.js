// Gemini Live API client over a raw WebSocket. Works in the browser and in Node
// (tests inject a WebSocket class). Handles setup, audio/video streaming,
// tool calls, session resumption, GoAway, reconnects and model fallback.

export const LIVE_ENDPOINT =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export const MAX_COMPAT = 3;

export function classifyClose(code, reason = '') {
  const r = String(reason || '');
  if (/api[ _-]?key|API_KEY_INVALID|unauthenticated|permission[ _]denied|PERMISSION_DENIED/i.test(r)) return 'bad_key';
  if (/quota|RESOURCE_EXHAUSTED|rate limit|too many requests/i.test(r)) return 'quota';
  if (/not found|not supported|unsupported|is not available|does not exist|no longer available/i.test(r)) return 'model';
  if (code === 1007 || /invalid|unknown name|cannot find field|INVALID_ARGUMENT/i.test(r)) return 'config';
  if (/session.*(expired|not found)|handle/i.test(r)) return 'handle';
  return 'transient';
}

export class LiveSession {
  constructor(opts) {
    this.apiKey = opts.apiKey;
    this.models = opts.models.slice();
    this.modelIndex = 0;
    this.compat = opts.compat || 0;
    this.buildConfig = opts.buildConfig;          // (compat) => setup body without model
    this.kickoffText = opts.kickoffText || '';
    this.resumeText = opts.resumeText || '';
    this.WS = opts.WebSocketImpl || globalThis.WebSocket;
    this.endpoint = opts.endpoint || LIVE_ENDPOINT;
    this.maxFailures = opts.maxFailures ?? 8;
    this.backoff = opts.backoff || ((n) => Math.min(8000, 500 * 2 ** n));
    this.handlers = {};
    this.state = 'idle';
    this.handle = null;
    this.failures = 0;
    this.handleFailures = 0;
    this.kickedOff = false;
    this.contextLost = false;
    this.userClosed = false;
    this.ws = null;
    this.timer = null;
  }

  get model() { return this.models[this.modelIndex]; }

  on(name, fn) { (this.handlers[name] ||= []).push(fn); return this; }
  emit(name, data) { for (const fn of this.handlers[name] || []) { try { fn(data); } catch (e) { console.error(e); } } }

  setState(s, detail) { this.state = s; this.emit('state', { state: s, ...detail }); }

  start() { this.userClosed = false; this.connect(); }

  connect() {
    clearTimeout(this.timer);
    if (this.userClosed) return;
    this.setupDone = false;
    this.usedHandle = !!this.handle;
    this.setState(this.kickedOff ? 'reconnecting' : 'connecting');
    let ws;
    try {
      ws = new this.WS(`${this.endpoint}?key=${encodeURIComponent(this.apiKey)}`);
    } catch (e) {
      return this.onSocketClose(ws, { code: 1006, reason: String(e && e.message) });
    }
    ws.binaryType = 'arraybuffer';
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      const body = this.buildConfig(this.compat);
      body.model = this.model.startsWith('models/') ? this.model : `models/${this.model}`;
      body.sessionResumption = this.handle ? { handle: this.handle } : {};
      this.send({ setup: body });
    };
    ws.onmessage = (ev) => { if (this.ws === ws) this.onMessage(ev.data); };
    ws.onerror = () => {};
    ws.onclose = (ev) => this.onSocketClose(ws, ev || {});
  }

  decode(data) {
    if (typeof data === 'string') return data;
    if (data instanceof ArrayBuffer) return new TextDecoder().decode(data);
    if (ArrayBuffer.isView(data)) return new TextDecoder().decode(data);
    return String(data);
  }

  onMessage(raw) {
    let msg;
    try { msg = JSON.parse(this.decode(raw)); } catch { return; }

    if (msg.setupComplete) {
      this.setupDone = true;
      this.failures = 0;
      this.handleFailures = 0;
      const resumed = this.usedHandle;
      this.setState('open', { model: this.model, compat: this.compat, resumed });
      this.emit('ready', { model: this.model, compat: this.compat, resumed });
      if (!this.kickedOff) {
        this.kickedOff = true;
        if (this.kickoffText) this.sendText(this.kickoffText);
      } else if (this.contextLost && this.resumeText) {
        this.sendText(this.resumeText);
      }
      this.contextLost = false;
    }

    const sc = msg.serverContent;
    if (sc) {
      if (sc.interrupted) this.emit('interrupted');
      if (sc.inputTranscription?.text) this.emit('userText', sc.inputTranscription.text);
      if (sc.outputTranscription?.text) this.emit('tutorText', sc.outputTranscription.text);
      for (const part of sc.modelTurn?.parts || []) {
        if (part.inlineData?.data && /audio/.test(part.inlineData.mimeType || 'audio/pcm')) {
          this.emit('audio', { data: part.inlineData.data, mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000' });
        } else if (part.text && !part.thought) {
          this.emit('modelText', part.text);
        }
      }
      if (sc.turnComplete) this.emit('turnComplete');
    }

    if (msg.toolCall?.functionCalls?.length) {
      const responses = [];
      for (const fc of msg.toolCall.functionCalls) {
        let result = 'saved';
        try { this.emit('tool', { name: fc.name, args: fc.args || {} }); } catch { result = 'error'; }
        responses.push({ id: fc.id, name: fc.name, response: { result, scheduling: 'SILENT' } });
      }
      this.send({ toolResponse: { functionResponses: responses } });
    }

    const upd = msg.sessionResumptionUpdate;
    if (upd && upd.resumable && upd.newHandle) this.handle = upd.newHandle;

    if (msg.goAway) {
      // Server will drop this connection soon: move to a new one now.
      this.emit('goAway', msg.goAway);
      const old = this.ws;
      this.ws = null;
      try { old && old.close(1000, 'goaway'); } catch {}
      this.connect();
    }

    if (msg.usageMetadata) this.emit('usage', msg.usageMetadata);
  }

  onSocketClose(ws, ev) {
    if (ws && this.ws !== ws) return;     // an old socket we already replaced
    this.ws = null;
    if (this.userClosed) { this.setState('closed'); return; }
    const kind = classifyClose(ev.code, ev.reason);
    this.emit('closeInfo', { code: ev.code, reason: ev.reason, kind, setupDone: this.setupDone });

    if (kind === 'bad_key') return this.fail('bad_key', ev.reason);

    if (!this.setupDone) {
      if (this.usedHandle && (kind === 'handle' || kind === 'config' ||
          (kind === 'transient' && ++this.handleFailures >= 2))) {
        // Old resumption handle refused: start a fresh session that recaps.
        this.handle = null;
        this.handleFailures = 0;
        this.contextLost = true;
      } else if (kind === 'model' || kind === 'quota') {
        if (!this.nextModel()) return this.fail(kind, ev.reason);
      } else if (kind === 'config') {
        if (this.compat < MAX_COMPAT) this.compat++;
        else if (!this.nextModel()) return this.fail('config', ev.reason);
      }
    } else if (kind === 'quota') {
      return this.fail('quota', ev.reason);
    }

    this.failures++;
    if (this.failures > this.maxFailures) return this.fail('network', ev.reason);
    this.setState('reconnecting');
    this.timer = setTimeout(() => this.connect(), this.backoff(this.failures - 1));
  }

  nextModel() {
    if (this.modelIndex + 1 >= this.models.length) return false;
    this.modelIndex++;
    this.compat = 0;
    this.handle = null;
    return true;
  }

  fail(kind, reason) {
    clearTimeout(this.timer);
    this.setState('failed', { kind, reason });
    this.emit('failed', { kind, reason });
  }

  // Reconnect now (e.g. the phone came back online or the app returned to the foreground).
  nudge() {
    if (this.userClosed || this.state === 'failed') return;
    if (this.state === 'reconnecting' || !this.ws) { this.failures = 0; this.connect(); }
  }

  isOpen() { return !!(this.ws && this.setupDone && this.ws.readyState === 1); }

  send(obj) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    try { this.ws.send(JSON.stringify(obj)); return true; } catch { return false; }
  }

  sendAudio(b64) { return this.isOpen() && this.send({ realtimeInput: { audio: { data: b64, mimeType: 'audio/pcm;rate=16000' } } }); }
  sendVideo(b64) { return this.isOpen() && this.send({ realtimeInput: { video: { data: b64, mimeType: 'image/jpeg' } } }); }
  sendText(text) { return this.isOpen() && this.send({ realtimeInput: { text } }); }
  activityStart() { return this.isOpen() && this.send({ realtimeInput: { activityStart: {} } }); }
  activityEnd() { return this.isOpen() && this.send({ realtimeInput: { activityEnd: {} } }); }
  audioStreamEnd() { return this.isOpen() && this.send({ realtimeInput: { audioStreamEnd: true } }); }

  close() {
    this.userClosed = true;
    clearTimeout(this.timer);
    const ws = this.ws;
    this.ws = null;
    try { ws && ws.close(1000, 'bye'); } catch {}
    this.setState('closed');
  }
}
