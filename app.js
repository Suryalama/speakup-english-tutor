import { Store, todayStr } from './store.js?v=130';
import { getDay, WEEKS, TOTAL_DAYS } from './curriculum.js?v=130';
import { buildSystemText, buildSetupConfig, rankLiveModels, MODEL_PREFERENCE, VOICES, KICKOFF, RESUME_TEXT } from './prompt.js?v=130';
import { LiveSession } from './live-session.js?v=130';
import { AudioEngine, Camera, toneWav } from './audio.js?v=130';
import { saveKeyCopy, loadKeyCopy, isHomeScreenApp, saveValue, loadValue } from './keyvault.js?v=130';
import { PhotoFace, loadImage, shrinkPhoto } from './photoface.js?v=130';

export const APP_VERSION = '1.3.0';
const MODELS_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

const $ = (id) => document.getElementById(id);
const store = new Store();
let talk = null; // the running conversation, if any

// ---------- helpers ----------
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
let toastTimer;
function toast(text, ms = 3500) {
  const t = $('toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
function setMsg(id, text, kind = '') { const m = $(id); m.textContent = text; m.className = `msg ${kind}`; }
function fmtTime(sec) { const m = Math.floor(sec / 60); const s = Math.floor(sec % 60); return `${m}:${String(s).padStart(2, '0')}`; }

function show(name) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== `screen-${name}`;
  $('tabs').hidden = name === 'talk' || name === 'setup';
  for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.tab === name);
  window.scrollTo(0, 0);
  if (name === 'home') renderHome();
  if (name === 'progress') renderProgress();
  if (name === 'settings') renderSettings();
}

// ---------- Google key + models ----------
async function checkKey(key) {
  let res;
  try {
    res = await fetch(`${MODELS_URL}?pageSize=1000&key=${encodeURIComponent(key)}`, { referrerPolicy: 'no-referrer' });
  } catch {
    return { ok: false, msg: 'Could not reach Google. Check your internet connection and try again.' };
  }
  let body = {};
  try { body = await res.json(); } catch {}
  if (!res.ok) {
    const reason = body?.error?.message || `HTTP ${res.status}`;
    if (res.status === 400 || res.status === 401 || res.status === 403) {
      return { ok: false, msg: `Google did not accept this key. Copy it again from aistudio.google.com/apikey. (${reason})` };
    }
    return { ok: false, msg: `Google answered with an error: ${reason}` };
  }
  const live = (body.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).includes('bidiGenerateContent'))
    .map((m) => m.name);
  const ranked = rankLiveModels(live);
  return { ok: true, models: ranked, found: live.length };
}

// ---------- Home ----------
function renderHome() {
  const s = store.settings;
  const day = store.currentDay();
  const lesson = getDay(day);
  $('home-hello').textContent = s.name ? `Hi, ${s.name}!` : 'Hi!';
  $('home-week').textContent = 'Your English friend';
  $('course-card').hidden = !s.showCourse;
  $('home-streak').textContent = `🔥 ${store.streak()}`;
  const mins = store.minutesToday();
  const goal = Number(s.dailyGoal) || 20;
  $('goal-fill').style.width = `${Math.min(100, (mins / goal) * 100)}%`;
  $('goal-text').textContent = `Today: ${Math.floor(mins)} of ${goal} minutes`;
  const allDone = store.completedCount() >= TOTAL_DAYS;
  $('lesson-day').textContent = allDone ? 'Plan complete! Keep practising' : `Day ${day} of ${TOTAL_DAYS}`;
  $('lesson-title').textContent = lesson.title;
  $('lesson-scenario').textContent = lesson.scenario;
  $('lesson-grammar').textContent = lesson.grammar;
  const chips = $('lesson-words'); chips.textContent = '';
  for (const w of lesson.words.slice(0, 10)) chips.append(el('span', 'chip', w));
}

// ---------- Progress ----------
function renderProgress() {
  $('st-days').textContent = store.completedCount();
  $('st-mins').textContent = Math.round(store.totalMinutes());
  $('st-streak').textContent = store.streak();

  const ml = $('mistakes'); ml.textContent = '';
  const top = store.topMistakes(15);
  if (!top.length) ml.append(el('p', 'empty', 'No mistakes saved yet. Sam saves them while you talk.'));
  for (const m of top) {
    const it = el('div', 'item');
    const line = el('div');
    if (m.said) { line.append(el('span', 'bad', m.said), document.createTextNode(' → ')); }
    line.append(el('span', 'good', m.correct));
    it.append(line, el('div', 'small', `${m.category.replace('_', ' ')} · ${m.count}× ${m.explanation ? '· ' + m.explanation : ''}`));
    ml.append(it);
  }

  const wl = $('words'); wl.textContent = '';
  if (!store.data.words.length) wl.append(el('p', 'empty', 'New words Sam teaches you will appear here.'));
  for (const w of store.data.words.slice(0, 60)) {
    const it = el('div', 'item');
    it.append(el('div', 'good', w.word), el('div', 'small', [w.meaning, w.example].filter(Boolean).join(' — ')));
    wl.append(it);
  }

  const plan = $('plan'); plan.textContent = '';
  const now = store.currentDay();
  WEEKS.forEach((wk, i) => {
    const box = el('div', 'week');
    box.append(el('div', null, `Week ${i + 1}: ${wk.title}`), el('div', 'small', wk.grammar));
    const dots = el('div', 'dots');
    for (let d = 1; d <= 7; d++) {
      const n = i * 7 + d;
      const dot = el('div', 'dot', d === 6 ? '📷' : d === 7 ? '★' : String(d));
      if (store.data.completed[n]) dot.classList.add('done');
      if (n === now) dot.classList.add('now');
      dot.title = getDay(n).title;
      dots.append(dot);
    }
    box.append(dots);
    plan.append(box);
  });
}

// ---------- Settings ----------
function renderSettings() {
  const s = store.settings;
  $('s-name').value = s.name;
  $('s-level').value = s.level;
  $('s-accent').value = s.accent;
  const v = $('s-voice');
  if (!v.options.length) for (const [id, label] of VOICES) v.append(new Option(label, id));
  v.value = s.voice;
  $('s-goal').value = s.dailyGoal;
  $('s-talkmode').value = s.talkMode;
  $('s-interrupt').checked = !!s.allowInterrupt;
  $('s-nativehelp').checked = !!s.nativeHelp;
  $('s-fps').value = String(s.fps);
  $('s-soundmode').value = s.soundMode || 'normal';
  $('s-face').value = s.faceMode === 'photo' ? 'photo' : 'cartoon';
  $('s-hearsounds').checked = s.hearSounds !== false;
  $('s-key').value = s.apiKey;
  $('s-model').value = s.model === 'auto' ? '' : s.model;
  $('app-version').textContent = `SpeakUp ${APP_VERSION}`;
  setMsg('s-msg', '');
}
function readSettingsForm() {
  return {
    name: $('s-name').value.trim().slice(0, 40),
    level: $('s-level').value,
    accent: $('s-accent').value,
    voice: $('s-voice').value,
    dailyGoal: Math.max(5, Math.min(180, Number($('s-goal').value) || 20)),
    talkMode: $('s-talkmode').value,
    allowInterrupt: $('s-interrupt').checked,
    nativeHelp: $('s-nativehelp').checked,
    fps: Number($('s-fps').value) || 1,
    soundMode: $('s-soundmode').value === 'media' ? 'media' : 'normal',
    faceMode: $('s-face').value === 'photo' ? 'photo' : 'cartoon',
    hearSounds: $('s-hearsounds').checked,
    apiKey: $('s-key').value.trim(),
    model: $('s-model').value.trim() || 'auto',
  };
}

// ---------- Talk ----------
const FAIL_TEXT = {
  bad_key: 'Google did not accept your key. Open Settings and paste it again.',
  quota: 'Google\'s free limit is used up for the moment. Wait a minute and try again. If it keeps happening, the daily free limit is used up; try again tomorrow.',
  model: 'Your key cannot use Google\'s live voice models right now. Open Settings and tap "Test key".',
  config: 'Google refused the session settings. Try again, or set Model to "auto" in Settings.',
  network: 'The connection to Google was lost. Check your internet and tap Start again.',
};

class Talk {
  constructor(mode) {
    this.mode = mode;
    this.lesson = getDay(store.currentDay());
    this.engine = new AudioEngine({ outputMode: store.settings.soundMode || 'normal', hearSounds: store.settings.hearSounds !== false });
    this.camera = new Camera($('cam'));
    this.session = null;
    this.muted = false;
    this.holding = false;
    this.seconds = 0;
    this.unsavedSeconds = 0;
    this.lastRole = null;
    this.curBubble = null;
    this.finished = false;
    this.frameTimer = null;
    this.tick = null;
    this.wakeLock = null;
    this.ended = false;
  }

  status(text, kind = '') { const p = $('talk-status'); p.textContent = text; p.className = `pill ${kind}`; }

  // Called directly from the tap handler.
  async begin() {
    const s = store.settings;
    show('talk');
    $('transcript').textContent = '';
    $('btn-hold').hidden = s.talkMode !== 'hold';
    $('btn-mic').hidden = s.talkMode === 'hold';
    $('btn-mic').classList.remove('off');
    this.status('Starting…');
    try {
      await this.engine.unlock();
    } catch {
      return this.stopWithError('Your phone blocked sound. Tap Start again.');
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      return this.stopWithError('This page cannot use the microphone. Open the app from its https:// link in Safari.');
    }
    try {
      await this.engine.startMic();
    } catch (e) {
      const msg = e && e.name === 'NotAllowedError'
        ? 'Microphone permission is off. On iPhone: Settings > Apps > Safari > Microphone > Allow, then try again.'
        : `The microphone could not start (${e && e.name || 'error'}).`;
      return this.stopWithError(msg);
    }

    // Starting the mic can pause the iPhone's audio. Check the audio clock really runs.
    if (!(await this.engine.clockMoves(300))) this.showResume();
    this.engine.onStalled = () => this.showResume();
    store.data.sessions = (store.data.sessions || 0) + 1; store.save();
    if (store.data.sessions <= 3) {
      this.note('Tip: if Sam sounds quiet, use earphones. While the mic is on, an iPhone can send sound to the small speaker at the top. Tap 🔊 Sound check to test.');
    }

    this.engine.onPlaying = (p) => {
      $('avatar').classList.toggle('speaking', p);
      if (this.session && this.session.isOpen()) this.status(p ? 'Sam is talking' : (s.talkMode === 'hold' ? 'Hold to talk' : 'Listening'), 'live');
    };
    this.startAvatar();
    this.engine.onChunk = (b64, level) => {
      if (level > 0.08) this.lastVoiceAt = performance.now();
      if (!this.session || this.muted) return;
      if (s.talkMode === 'hold' && !this.holding) return;
      if (!s.allowInterrupt && this.engine.playing && !this.holding) return; // half-duplex echo guard
      this.session.sendAudio(b64);
    };
    this.watchContext();

    const day = this.lesson;
    const systemText = buildSystemText({
      settings: s,
      mode: this.mode,
      lesson: day,
      topMistakes: store.topMistakes(6),
      recentWords: store.data.words.slice(0, 12).map((w) => w.word),
    });
    let models = (store.data.liveModels && store.data.liveModels.length) ? store.data.liveModels.slice() : MODEL_PREFERENCE.slice();
    if (s.model && s.model !== 'auto') models = [s.model, ...models.filter((m) => m !== s.model)];
    else if (store.data.lastModel && models.includes(store.data.lastModel)) models = [store.data.lastModel, ...models.filter((m) => m !== store.data.lastModel)];
    const compat = models[0] === store.data.lastModel ? (store.data.lastCompat || 0) : 0;
    const kickoffKey = this.mode === 'lesson' && day.kind === 'camera' ? 'camera' : this.mode;

    this.session = new LiveSession({
      apiKey: s.apiKey,
      models,
      compat,
      buildConfig: (c) => buildSetupConfig({ systemText, voice: s.voice, holdToTalk: s.talkMode === 'hold', compat: c }),
      kickoffText: KICKOFF[kickoffKey] || KICKOFF.free,
      resumeText: RESUME_TEXT,
    });
    const ss = this.session;
    ss.on('state', ({ state }) => {
      if (state === 'connecting') this.status('Connecting…');
      if (state === 'reconnecting') this.status('Reconnecting…', 'warn');
      if (state === 'open') this.status(s.talkMode === 'hold' ? 'Hold to talk' : 'Listening', 'live');
    });
    ss.on('ready', ({ model, compat: c, resumed }) => {
      store.data.lastModel = model; store.data.lastCompat = c; store.save();
      if (resumed) this.note('Connection restored.');
      if (c >= 2) this.note('Note: mistake saving is not available with this model.');
    });
    ss.on('audio', (b64) => this.engine.playChunk(b64));
    ss.on('interrupted', () => this.engine.stopPlayback());
    ss.on('userText', (t) => this.addText('you', t));
    ss.on('tutorText', (t) => this.addText('sam', t));
    ss.on('turnComplete', () => { this.lastRole = 'turn'; });
    ss.on('tool', (call) => this.onTool(call));
    ss.on('failed', ({ kind }) => {
      this.status('Stopped', 'err');
      this.note(FAIL_TEXT[kind] || FAIL_TEXT.network);
    });
    ss.start();

    if (this.mode === 'camera' || (this.mode === 'lesson' && day.kind === 'camera')) {
      this.cameraOn(false).catch(() => {});
    }

    this.tick = setInterval(() => this.onTick(), 1000);
    this.requestWakeLock();
  }

  // Cartoon Sam: the mouth follows the loudness of Sam's voice, and the head
  // nods while the learner talks. Runs on the phone only, about 30 times a second.
  async startAvatar() {
    const mouth = document.getElementById('sam-mouth');
    const av = $('avatar');
    if (!mouth) return;
    this.lastVoiceAt = 0;
    let photo = null;
    av.classList.remove('photo'); $('sam-photo').hidden = true;
    if (store.settings.faceMode === 'photo') {
      try {
        const face = await loadValue('face');
        if (face && face.blob && face.mouth && face.eyes) {
          photo = new PhotoFace($('sam-photo'), await loadImage(face.blob), face);
          av.classList.add('photo'); $('sam-photo').hidden = false;
        }
      } catch {}
    }
    let open = 0; let last = 0;
    const frame = (t) => {
      if (this.ended) { mouth.setAttribute('ry', '1.6'); av.classList.remove('listening'); return; }
      this.raf = requestAnimationFrame(frame);
      if (t - last < 33) return;
      last = t;
      const target = this.engine.playing ? this.engine.outputLevel() : 0;
      const listening = !this.engine.playing && performance.now() - this.lastVoiceAt < 700;
      if (photo) { photo.draw(target, listening, t); return; }
      open += (target - open) * (target > open ? 0.6 : 0.3);
      mouth.setAttribute('ry', (1.6 + open * 9).toFixed(1));
      av.classList.toggle('listening', listening);
    };
    this.raf = requestAnimationFrame(frame);
  }

  showResume() { if (!this.ended) $('tap-resume').hidden = false; }
  watchContext() {
    const ctx = this.engine.ctx;
    if (ctx) ctx.onstatechange = () => { if (this.engine.ctx === ctx && ctx.state !== 'running') this.showResume(); };
  }
  // Runs from the "Tap to turn on Sam's voice" button (a tap, so iOS lets audio start).
  async fixSound() {
    $('tap-resume').hidden = true;
    let how = 'resumed';
    try { how = await this.engine.repair(); } catch {}
    this.watchContext();
    await this.recover();
    if (!(await this.engine.clockMoves(300))) { this.showResume(); return; }
    this.engine.chime();
    toast(how === 'rebuilt' ? 'Sound restarted. You should hear two notes.' : 'Sound is on. You should hear two notes.');
  }
  soundCheck() {
    if (!this.engine.isRunning()) { this.showResume(); return; }
    this.engine.chime();
    toast('Did you hear two notes? If not: volume up, earphones, or Settings > Sam\'s sound > Sound fix.', 6000);
  }

  onTick() {
    if (!this.session || !this.session.isOpen()) return;
    this.seconds++; this.unsavedSeconds++;
    $('talk-timer').textContent = fmtTime(this.seconds);
    if (this.unsavedSeconds >= 15) this.flushMinutes();
  }
  flushMinutes() {
    if (this.unsavedSeconds > 0) { store.addMinutes(this.unsavedSeconds / 60); this.unsavedSeconds = 0; }
  }

  addText(role, text) {
    const box = $('transcript');
    if (this.lastRole !== role || !this.curBubble) {
      this.curBubble = el('div', `bubble ${role}`, '');
      box.append(this.curBubble);
      this.lastRole = role;
      while (box.children.length > 80) box.firstChild.remove();
    }
    this.curBubble.textContent += text;
    box.scrollTop = box.scrollHeight;
  }
  note(text, cls = 'note') {
    const box = $('transcript');
    const b = el('div', `bubble ${cls}`, text);
    box.append(b);
    this.curBubble = null; this.lastRole = null;
    box.scrollTop = box.scrollHeight;
    return b;
  }

  onTool({ name, args }) {
    if (name === 'log_correction') {
      const m = store.addMistake(args);
      if (!m) return;
      const b = el('div', 'bubble fix');
      b.append(document.createTextNode('✏️ '));
      if (args.learner_said) b.append(el('span', 'bad', args.learner_said), document.createTextNode(' → '));
      b.append(el('span', 'good', args.correct_version || ''));
      if (args.explanation) b.append(document.createTextNode(` · ${args.explanation}`));
      if (m.count > 1) b.append(document.createTextNode(` (${m.count}× so far)`));
      $('transcript').append(b);
      this.curBubble = null; this.lastRole = null;
      $('transcript').scrollTop = $('transcript').scrollHeight;
    } else if (name === 'save_word') {
      store.addWord(args);
      this.note(`📘 New word: ${args.word}${args.meaning ? ' — ' + args.meaning : ''}`);
    } else if (name === 'finish_lesson') {
      if (this.mode === 'lesson' && !this.finished) {
        this.finished = true;
        store.completeDay(this.lesson.day, args.summary || '');
        this.note(`✅ Lesson ${this.lesson.day} complete${args.score ? ` · score ${args.score}/10` : ''}. ${args.summary || ''}`);
      }
    }
  }

  async cameraOn(announce = true) {
    try {
      await this.camera.start(this.camera.facing);
    } catch (e) {
      this.note(e && e.name === 'NotAllowedError'
        ? 'Camera permission is off. On iPhone: Settings > Apps > Safari > Camera > Allow.'
        : 'The camera could not start.');
      return;
    }
    $('video-wrap').hidden = false;
    document.getElementById('screen-talk').classList.add('video-on');
    $('btn-cam').classList.remove('off');
    clearInterval(this.frameTimer);
    const every = Math.round(1000 / (Number(store.settings.fps) || 1));
    this.frameTimer = setInterval(() => {
      if (!this.session || !this.session.isOpen()) return;
      const jpg = this.camera.grab();
      if (jpg) this.session.sendVideo(jpg);
    }, every);
    if (announce && this.session) this.session.sendText('I turned on my camera. What can you see?');
  }
  cameraOff(announce = true) {
    clearInterval(this.frameTimer); this.frameTimer = null;
    this.camera.stop();
    $('video-wrap').hidden = true;
    document.getElementById('screen-talk').classList.remove('video-on');
    if (announce && this.session) this.session.sendText('I turned off my camera.');
  }

  toggleMute() {
    this.muted = !this.muted;
    $('btn-mic').classList.toggle('off', this.muted);
    $('btn-mic').textContent = this.muted ? '🔇' : '🎙️';
    if (this.muted && this.session) this.session.audioStreamEnd();
    toast(this.muted ? 'Microphone off' : 'Microphone on', 1500);
  }

  holdStart() {
    if (this.holding) return;
    this.holding = true;
    $('btn-hold').classList.add('down');
    this.engine.stopPlayback();
    this.session && this.session.activityStart();
  }
  holdEnd() {
    if (!this.holding) return;
    this.holding = false;
    $('btn-hold').classList.remove('down');
    this.session && this.session.activityEnd();
  }

  async requestWakeLock() {
    try { if ('wakeLock' in navigator) this.wakeLock = await navigator.wakeLock.request('screen'); } catch {}
  }

  async onVisible() {
    if (this.ended) return;
    this.requestWakeLock();
    if (!this.engine.isRunning() || !(await this.engine.clockMoves(250))) { this.showResume(); return; }
    await this.recover();
  }
  async recover() {
    if (!this.engine.micAlive()) { try { await this.engine.startMic(); } catch {} }
    if (this.frameTimer && !this.camera.isOn()) { try { await this.camera.start(this.camera.facing); } catch {} }
    this.session && this.session.nudge();
  }

  stopWithError(text) {
    this.status('Stopped', 'err');
    this.note(text);
    this.end(false);
  }

  async end(goHome = true) {
    if (this.ended) { if (goHome) show('home'); return; }
    this.ended = true;
    clearInterval(this.tick); clearInterval(this.frameTimer);
    try { cancelAnimationFrame(this.raf); } catch {}
    this.flushMinutes();
    if (this.session) this.session.close();
    this.cameraOff(false);
    await this.engine.close();
    try { this.wakeLock && this.wakeLock.release(); } catch {}
    if (goHome) {
      talk = null;
      show('home');
      if (this.finished) toast('Great work! Lesson saved.');
    }
  }
}

async function startTalk(mode) {
  if (talk && !talk.ended) return;
  if (!store.settings.apiKey) { show('setup'); return; }
  talk = new Talk(mode);
  await talk.begin();
}

// ---------- wiring ----------
function wire() {
  for (const b of document.querySelectorAll('[data-start]')) b.addEventListener('click', () => startTalk(b.dataset.start));
  for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => show(b.dataset.tab));

  $('setup-save').addEventListener('click', async () => {
    const key = $('setup-key').value.trim();
    if (!key) return setMsg('setup-msg', 'Please paste your key first.', 'err');
    setMsg('setup-msg', 'Checking your key with Google…');
    $('setup-save').disabled = true;
    const r = await checkKey(key);
    $('setup-save').disabled = false;
    if (!r.ok) return setMsg('setup-msg', r.msg, 'err');
    store.data.liveModels = r.models;
    store.updateSettings({ apiKey: key, name: $('setup-name').value.trim().slice(0, 40) });
    await saveKeyCopy(key);
    setMsg('setup-msg', 'Key works! You are ready.', 'ok');
    setTimeout(() => show('home'), 600);
  });

  // Face photo for Sam: pick a picture, then tap the mouth and the point between the eyes.
  let faceDraft = null;
  $('face-file').addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const blob = await shrinkPhoto(f);
      faceDraft = { blob };
      $('face-img').src = URL.createObjectURL(blob);
      $('face-step').innerHTML = '<b>Tap the middle of the mouth.</b>';
      $('face-setup').hidden = false;
    } catch (e) { toast(e.message || 'Could not open that picture.'); }
  });
  $('face-img').addEventListener('click', async (ev) => {
    if (!faceDraft) return;
    const r = $('face-img').getBoundingClientRect();
    const pt = { x: Math.min(1, Math.max(0, (ev.clientX - r.left) / (r.width || 1))), y: Math.min(1, Math.max(0, (ev.clientY - r.top) / (r.height || 1))) };
    if (!faceDraft.mouth) {
      faceDraft.mouth = pt;
      $('face-step').innerHTML = '<b>Now tap between the eyes.</b>';
      return;
    }
    faceDraft.eyes = pt;
    if (faceDraft.eyes.y >= faceDraft.mouth.y) {
      faceDraft.mouth = null; faceDraft.eyes = null;
      $('face-step').innerHTML = 'The eyes should be above the mouth. <b>Tap the middle of the mouth again.</b>';
      return;
    }
    const ok = await saveValue('face', faceDraft);
    faceDraft = null;
    $('face-setup').hidden = true;
    if (ok) { store.updateSettings({ faceMode: 'photo' }); $('s-face').value = 'photo'; toast('Sam\'s face is saved. Start a talk to see him.'); }
    else toast('Could not save the photo on this phone.');
  });
  $('face-cancel').addEventListener('click', () => { faceDraft = null; $('face-setup').hidden = true; });

  $('toggle-course').addEventListener('click', () => {
    store.updateSettings({ showCourse: !store.settings.showCourse });
    renderHome();
    const cc = $('course-card'); if (store.settings.showCourse && cc.scrollIntoView) cc.scrollIntoView({ behavior: 'smooth' });
  });

  $('mark-done').addEventListener('click', () => {
    const d = store.currentDay();
    store.completeDay(d, 'Marked done by you.');
    toast(`Day ${d} marked as done.`);
    renderHome();
  });

  $('s-save').addEventListener('click', () => {
    const f = readSettingsForm();
    if (!f.apiKey) return setMsg('s-msg', 'The key cannot be empty.', 'err');
    store.updateSettings(f);
    saveKeyCopy(f.apiKey);
    setMsg('s-msg', 'Saved.', 'ok');
  });
  $('s-test').addEventListener('click', async () => {
    const key = $('s-key').value.trim();
    if (!key) return setMsg('s-msg', 'Paste your key first.', 'err');
    setMsg('s-msg', 'Checking…');
    const r = await checkKey(key);
    if (!r.ok) return setMsg('s-msg', r.msg, 'err');
    store.data.liveModels = r.models; store.save();
    setMsg('s-msg', `Key works. Live model: ${r.models[0]}${r.found ? '' : ' (Google did not list live models; the app will try the newest ones)'}.`, 'ok');
  });
  $('s-reset').addEventListener('click', () => {
    if (confirm('Delete all your progress, mistakes and words? Your key and settings stay.')) {
      store.reset(); toast('Progress deleted.'); show('home');
    }
  });
  $('export-btn').addEventListener('click', async () => {
    const text = store.exportJSON();
    const name = `speakup-backup-${todayStr()}.json`;
    const file = new File([text], name, { type: 'application/json' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'SpeakUp backup' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = el('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  $('import-file').addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    if (!f) return;
    try { store.importJSON(await f.text()); toast('Backup loaded.'); renderProgress(); }
    catch (e) { toast(e.message || 'Could not read that file.'); }
    ev.target.value = '';
  });

  // Talk controls
  $('btn-end').addEventListener('click', () => talk && talk.end(true));
  $('btn-mic').addEventListener('click', () => talk && talk.toggleMute());
  $('btn-cam').addEventListener('click', () => {
    if (!talk) return;
    if (talk.camera.isOn()) talk.cameraOff(true); else talk.cameraOn(true);
  });
  $('cam-flip').addEventListener('click', async () => { if (talk) { try { await talk.camera.flip(); } catch { toast('Could not switch camera.'); } } });
  const hold = $('btn-hold');
  hold.addEventListener('pointerdown', (e) => { e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch {} talk && talk.holdStart(); });
  for (const evName of ['pointerup', 'pointercancel', 'lostpointercapture']) hold.addEventListener(evName, () => talk && talk.holdEnd());
  hold.addEventListener('contextmenu', (e) => e.preventDefault());
  $('resume-btn').addEventListener('click', () => { if (talk) talk.fixSound(); else $('tap-resume').hidden = true; });
  $('btn-soundcheck').addEventListener('click', () => talk && talk.soundCheck());
  $('s-testsound').addEventListener('click', async () => {
    const a = new Audio(URL.createObjectURL(toneWav()));
    a.setAttribute('playsinline', '');
    try { await a.play(); setMsg('s-msg', 'Playing a test sound: two short notes.', 'ok'); }
    catch { setMsg('s-msg', 'The phone blocked the test sound. Tap the button again.', 'err'); }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && talk) talk.onVisible();
    if (document.visibilityState === 'hidden' && talk) talk.flushMinutes();
  });
  window.addEventListener('online', () => talk && talk.session && talk.session.nudge());
  window.addEventListener('pagehide', () => talk && talk.flushMinutes());
}

async function boot() {
  wire();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch {}
  // Get the key back from the second copy if localStorage lost it.
  if (!store.settings.apiKey) {
    const k = await loadKeyCopy();
    if (k) store.updateSettings({ apiKey: k });
  } else {
    saveKeyCopy(store.settings.apiKey);
  }
  if (store.settings.name) $('setup-name').value = store.settings.name;
  // Inside Safari or another app's browser the key can be forgotten; the Home Screen app keeps it.
  $('setup-where').hidden = isHomeScreenApp();
  show(store.settings.apiKey ? 'home' : 'setup');
}

boot();
