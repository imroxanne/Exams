// Прогресс пользователя: хранится в localStorage, экспорт/импорт одним файлом.
const KEY = 'sad-sessii.v1';
const DAY = 86400000;
const MIN = 60000;

const blank = () => ({
  v: 1,
  topics: {}, // id -> {read, tasks:{i:{done, score}}, quizBest, quizAt, review, bloomed}
  cards: {}, // "topicId#i" -> {lvl, due, seen}
  days: {}, // "YYYY-MM-DD" -> число действий
  cardDays: {}, // "YYYY-MM-DD" -> сколько карточек пройдено в этот день
  badges: {}, // id -> ts
  exams: [], // история пробных экзаменов
  settings: { examDates: {}, sound: false },
});

let state = load();
const listeners = new Set();

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return blank();
    return normalize(JSON.parse(raw));
  } catch {
    return blank();
  }
}

function normalize(s) {
  const b = blank();
  if (!s || typeof s !== 'object') return b;
  return {
    ...b,
    ...s,
    settings: { ...b.settings, ...(s.settings || {}), examDates: { ...(s.settings?.examDates || {}) } },
  };
}

export function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch (e) {
    console.warn('Не удалось сохранить прогресс', e);
  }
  listeners.forEach((fn) => fn(state));
}

export const onChange = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const get = () => state;

export function dayKey(t = Date.now()) {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function topic(id) {
  return (state.topics[id] ||= { tasks: {} });
}
export const topicRec = (id) => state.topics[id] || { tasks: {} };

function markActive() {
  const k = dayKey();
  state.days[k] = (state.days[k] || 0) + 1;
}

// ---------- действия ----------
export function markRead(id) {
  const t = topic(id);
  if (t.read) return false;
  t.read = Date.now();
  save();
  return true;
}

export function taskDone(id, idx, score) {
  const t = topic(id);
  t.read ||= Date.now();
  const prev = t.tasks[idx];
  t.tasks[idx] = { done: prev?.done || Date.now(), score: score ?? prev?.score ?? null, last: Date.now() };
  markActive();
  save();
}

export function quizResult(id, pct) {
  const t = topic(id);
  t.read ||= Date.now();
  t.quizBest = Math.max(t.quizBest || 0, pct);
  t.quizAt = Date.now();
  t.review = Date.now();
  markActive();
  save();
}

export function touchReview(ids) {
  const now = Date.now();
  for (const id of ids) {
    const t = topic(id);
    t.review = now;
  }
}

export function setBloomed(id) {
  const t = topic(id);
  if (!t.bloomed) {
    t.bloomed = Date.now();
    t.review ||= Date.now();
    save();
    return true;
  }
  return false;
}

// ---------- стадии цветка ----------
// seed → sprout (прочитано) → bud (все задания) → flower (тест ≥ 80 %) ; wilt: цветок не повторяли 7 дней
export function stage(meta, now = Date.now()) {
  const r = topicRec(meta.id);
  const tasksDone = meta.tasks.every((_, i) => r.tasks?.[i]?.done);
  if (r.read && tasksDone && (r.quizBest || 0) >= 0.8) {
    const last = r.review || r.quizAt || r.bloomed || 0;
    return now - last > 7 * DAY ? 'wilt' : 'flower';
  }
  if (r.read && tasksDone) return 'bud';
  if (r.read) return 'sprout';
  return 'seed';
}
export const isBloom = (st) => st === 'flower' || st === 'wilt';

// ---------- серия дней с «заморозкой» ----------
// Один пропущенный день в неделю прощается.
export function streak(now = Date.now()) {
  const active = (t) => (state.days[dayKey(t)] || 0) > 0;
  const today = new Date(now);
  today.setHours(12, 0, 0, 0);
  let t = today.getTime();
  let count = 0;
  let lastFreeze = null;
  let frozeThisWeek = false;
  if (!active(t)) t -= DAY; // сегодня ещё можно успеть
  for (let guard = 0; guard < 2000; guard++) {
    if (active(t)) {
      count++;
      t -= DAY;
      continue;
    }
    const canFreeze = lastFreeze === null || lastFreeze - t >= 7 * DAY;
    if (canFreeze && active(t - DAY)) {
      if (now - t < 7 * DAY) frozeThisWeek = true;
      lastFreeze = t;
      t -= DAY;
      continue;
    }
    break;
  }
  return { count, activeToday: active(now), frozeThisWeek };
}

// ---------- интервальное повторение карточек ----------
// уровень 0 = «повторить» (через 10 мин), дальше 1, 3, 7, 14, 30 дней
const LEVELS = [10 * MIN, 1 * DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY];
export const DAILY_LIMIT = 20;

export function cardAnswer(key, topicId, know) {
  const c = (state.cards[key] ||= { lvl: 0, due: 0 });
  if (know) c.lvl = Math.min(Math.max(c.lvl + 1, 1), LEVELS.length - 1);
  else c.lvl = 0;
  c.due = Date.now() + LEVELS[c.lvl];
  c.seen = Date.now();
  const k = dayKey();
  if (c.day !== k) {
    // лимит считается по разным карточкам за день, а не по нажатиям
    c.day = k;
    state.cardDays[k] = (state.cardDays[k] || 0) + 1;
  }
  topic(topicId).review = Date.now();
  markActive();
  save();
  return c;
}
export const cardRec = (key) => state.cards[key];
export const cardsToday = () => state.cardDays[dayKey()] || 0;

// ---------- экзамен ----------
export function examResult(r) {
  state.exams.unshift(r);
  state.exams = state.exams.slice(0, 30);
  touchReview(r.topics || []);
  markActive();
  save();
}

// ---------- значки ----------
export function award(id) {
  if (state.badges[id]) return false;
  state.badges[id] = Date.now();
  save();
  return true;
}

// ---------- настройки ----------
export function setSetting(k, v) {
  state.settings[k] = v;
  save();
}
export function setExamDate(subject, date) {
  if (date) state.settings.examDates[subject] = date;
  else delete state.settings.examDates[subject];
  save();
}

// ---------- экспорт / импорт ----------
export function exportJSON() {
  return JSON.stringify({ app: 'sad-sessii', exported: new Date().toISOString(), ...state }, null, 1);
}
export function importJSON(text) {
  const d = JSON.parse(text);
  if (!d || d.v !== 1 || typeof d.topics !== 'object') throw new Error('Это не файл прогресса сайта');
  delete d.app;
  delete d.exported;
  state = normalize(d);
  save();
}
export function resetAll() {
  state = blank();
  save();
}
