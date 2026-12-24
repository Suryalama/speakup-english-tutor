// Saves settings and learning progress on the phone (localStorage).
// Nothing leaves the phone except what is sent to Google during a live session.
import { TOTAL_DAYS } from './curriculum.js?v=130';

const KEY = 'speakup.v1';

export const DEFAULT_SETTINGS = {
  apiKey: '',
  name: '',
  nativeLanguage: 'Nepali',
  level: 'beginner',          // beginner | intermediate | advanced
  accent: 'American',         // American | British
  voice: 'Puck',
  nativeHelp: true,           // short explanations in the native language when stuck
  talkMode: 'handsfree',      // handsfree | hold
  allowInterrupt: true,       // full duplex; turn off if the tutor keeps cutting itself off
  dailyGoal: 20,              // minutes
  fps: 1,                     // camera frames per second sent to the tutor
  soundMode: 'normal',        // normal | media (iPhone earpiece workaround)
  faceMode: 'cartoon',        // cartoon | photo
  showCourse: false,          // the optional 84-day lesson plan is hidden until opened
  hearSounds: true,           // let the tutor hear sounds around the learner (noise filter off)
  model: 'auto',              // auto or an exact model id
};

export function todayStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function blank() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    startDate: null,
    completed: {},        // dayNumber -> { date, summary }
    minutes: {},          // 'YYYY-MM-DD' -> minutes practised
    mistakes: {},         // key -> { said, correct, explanation, category, count, first, last }
    words: [],            // { word, meaning, example, date }
    sessions: 0,
    lastModel: null,
    lastCompat: 0,
  };
}

export function mistakeKey(correct) {
  return String(correct || '').toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
}

export class Store {
  constructor(storage = globalThis.localStorage) {
    this.storage = storage;
    this.data = this.load();
  }
  load() {
    try {
      const raw = this.storage.getItem(KEY);
      if (!raw) return blank();
      const parsed = JSON.parse(raw);
      const b = blank();
      return { ...b, ...parsed, settings: { ...b.settings, ...(parsed.settings || {}) } };
    } catch {
      return blank();
    }
  }
  save() {
    try { this.storage.setItem(KEY, JSON.stringify(this.data)); return true; }
    catch { return false; }
  }

  get settings() { return this.data.settings; }
  updateSettings(patch) { Object.assign(this.data.settings, patch); this.save(); }

  // The next lesson is the first day not yet completed.
  currentDay() {
    for (let i = 1; i <= TOTAL_DAYS; i++) if (!this.data.completed[i]) return i;
    return TOTAL_DAYS;
  }
  completeDay(day, summary = '', date = todayStr()) {
    if (!this.data.startDate) this.data.startDate = date;
    if (!this.data.completed[day]) this.data.completed[day] = { date, summary: String(summary).slice(0, 400) };
    this.save();
  }
  completedCount() { return Object.keys(this.data.completed).length; }

  addMinutes(mins, date = todayStr()) {
    if (!this.data.startDate) this.data.startDate = date;
    this.data.minutes[date] = Math.round(((this.data.minutes[date] || 0) + mins) * 100) / 100;
    this.save();
  }
  minutesToday(date = todayStr()) { return this.data.minutes[date] || 0; }
  totalMinutes() { return Object.values(this.data.minutes).reduce((a, b) => a + b, 0); }

  // Days in a row (ending today or yesterday) with at least 5 minutes of practice.
  streak(now = new Date()) {
    const d = new Date(now);
    if ((this.data.minutes[todayStr(d)] || 0) < 5) d.setDate(d.getDate() - 1);
    let n = 0;
    while ((this.data.minutes[todayStr(d)] || 0) >= 5) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  addMistake({ learner_said, correct_version, explanation, category }, date = todayStr()) {
    const key = mistakeKey(correct_version);
    if (!key) return null;
    const m = this.data.mistakes[key] || { said: '', correct: correct_version, explanation: '', category: 'other', count: 0, first: date };
    m.said = String(learner_said || m.said).slice(0, 200);
    m.correct = String(correct_version).slice(0, 200);
    m.explanation = String(explanation || m.explanation).slice(0, 300);
    m.category = String(category || m.category || 'other');
    m.count += 1;
    m.last = date;
    this.data.mistakes[key] = m;
    // Keep storage small: at most 400 distinct mistakes.
    const keys = Object.keys(this.data.mistakes);
    if (keys.length > 400) {
      keys.sort((a, b) => (this.data.mistakes[a].count - this.data.mistakes[b].count) || String(this.data.mistakes[a].last).localeCompare(String(this.data.mistakes[b].last)));
      delete this.data.mistakes[keys[0]];
    }
    this.save();
    return m;
  }
  topMistakes(n = 6) {
    return Object.values(this.data.mistakes)
      .sort((a, b) => b.count - a.count || String(b.last).localeCompare(String(a.last)))
      .slice(0, n);
  }
  categoryCounts() {
    const c = {};
    for (const m of Object.values(this.data.mistakes)) c[m.category] = (c[m.category] || 0) + m.count;
    return c;
  }

  addWord({ word, meaning, example }, date = todayStr()) {
    const w = String(word || '').trim();
    if (!w) return;
    if (this.data.words.some((x) => x.word.toLowerCase() === w.toLowerCase())) return;
    this.data.words.unshift({ word: w.slice(0, 60), meaning: String(meaning || '').slice(0, 200), example: String(example || '').slice(0, 200), date });
    if (this.data.words.length > 1000) this.data.words.length = 1000;
    this.save();
  }

  exportJSON() {
    const copy = JSON.parse(JSON.stringify(this.data));
    copy.settings.apiKey = ''; // never put the key in a backup file
    return JSON.stringify({ app: 'speakup', version: 1, exported: new Date().toISOString(), data: copy }, null, 2);
  }
  importJSON(text) {
    const parsed = JSON.parse(text);
    if (!parsed || parsed.app !== 'speakup' || !parsed.data) throw new Error('This is not a SpeakUp backup file.');
    const key = this.data.settings.apiKey;
    const b = blank();
    this.data = { ...b, ...parsed.data, settings: { ...b.settings, ...(parsed.data.settings || {}), apiKey: key } };
    this.save();
  }
  reset() {
    const key = this.data.settings.apiKey;
    this.data = blank();
    this.data.settings.apiKey = key;
    this.save();
  }
}
