// Мелкие помощники интерфейса: элементы, вибрация, звук, конфетти, цветы.
import { get } from './store.js';

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// h('div.card#id', {onclick}, ...children)
export function h(tag, props, ...kids) {
  const [base, ...rest] = tag.split(/(?=[.#])/);
  const node = document.createElement(base || 'div');
  for (const r of rest) {
    if (r[0] === '.') node.classList.add(r.slice(1));
    else node.id = r.slice(1);
  }
  if (props && (typeof props !== 'object' || props instanceof Node || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className += ' ' + v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) sk.startsWith('--') ? node.style.setProperty(sk, sv) : (node.style[sk] = sv);
    else if (k === 'html') node.innerHTML = v;
    else if (k in node && k !== 'list' && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  append(node, kids);
  return node;
}
function append(node, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    node.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}

export const svgNS = 'http://www.w3.org/2000/svg';
export function s(tag, attrs = {}, ...kids) {
  const n = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
// Перемешать так, чтобы порядок точно отличался от исходного (если это возможно)
export function shuffleNot(arr, same = (a, b) => a === b) {
  if (arr.length < 2) return arr.slice();
  for (let k = 0; k < 20; k++) {
    const r = shuffle(arr);
    if (r.some((x, i) => !same(x, arr[i]))) return r;
  }
  return arr.slice().reverse();
}

export const fmt = (n, d = 0) =>
  Number(n).toLocaleString('ru-RU', { minimumFractionDigits: d, maximumFractionDigits: d });

export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

// ---------- тактильность ----------
export function buzz(ms = 15) {
  try {
    navigator.vibrate?.(ms);
  } catch {}
}

let ctx;
export function sound(kind) {
  if (!get().settings.sound) return;
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const now = ctx.currentTime;
    const notes = kind === 'ok' ? [660, 880] : kind === 'win' ? [523, 659, 784, 1046] : [220];
    notes.forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = kind === 'bad' ? 'triangle' : 'sine';
      o.frequency.value = f;
      const t = now + i * 0.08;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
  } catch {}
}

export function good(node) {
  buzz(15);
  sound('ok');
  if (node && !reducedMotion()) {
    node.classList.remove('splash');
    void node.offsetWidth;
    node.classList.add('splash');
  }
}
export function bad(node) {
  buzz([8, 40, 8]);
  sound('bad');
  if (node && !reducedMotion()) {
    node.classList.remove('shake');
    void node.offsetWidth;
    node.classList.add('shake');
    setTimeout(() => node.classList.remove('shake'), 500);
  }
}

export function confetti(origin) {
  if (reducedMotion()) return;
  const colors = ['#8E2C48', '#E7A9B8', '#7C9A72', '#D9A441', '#fff'];
  const r = origin?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 3, width: 0, height: 0 };
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  const layer = h('div.confetti');
  document.body.append(layer);
  for (let i = 0; i < 46; i++) {
    const p = h('i');
    const a = Math.random() * Math.PI * 2;
    const d = 80 + Math.random() * 160;
    p.style.left = cx + 'px';
    p.style.top = cy + 'px';
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', Math.cos(a) * d + 'px');
    p.style.setProperty('--dy', Math.sin(a) * d - 60 + 'px');
    p.style.setProperty('--rot', Math.random() * 720 - 360 + 'deg');
    if (i % 3 === 0) p.style.borderRadius = '50%';
    layer.append(p);
  }
  setTimeout(() => layer.remove(), 1400);
}

export function toast(text, kind = '') {
  const t = h('div.toast' + (kind ? '.' + kind : ''), text);
  document.body.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => {
    t.classList.remove('in');
    setTimeout(() => t.remove(), 400);
  }, 2600);
}

// ---------- цветы ----------
const PETALS = ['#E7A9B8', '#8E2C48', '#D9A441', '#E7A9B8', '#C9788F'];
export function hashStr(str) {
  let x = 0;
  for (const c of str) x = (x * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(x);
}

export function flower(stage, seedStr = '', size = 64) {
  const v = hashStr(seedStr);
  const petal = PETALS[v % PETALS.length];
  const center = petal === '#D9A441' ? '#8E2C48' : '#D9A441';
  const svg = s('svg', { viewBox: '0 0 60 80', width: size, height: (size * 80) / 60, class: 'flower f-' + stage, 'aria-hidden': 'true' });
  // земля
  svg.append(s('ellipse', { cx: 30, cy: 74, rx: 22, ry: 5, fill: '#C9A890', opacity: 0.55 }));
  svg.append(s('path', { d: 'M10 74 Q30 62 50 74 Z', fill: '#A9826A' }));
  if (stage === 'seed') {
    svg.append(s('ellipse', { cx: 30, cy: 66, rx: 4.5, ry: 3, fill: '#7a5a46', transform: 'rotate(-20 30 66)' }));
    svg.append(s('path', { d: 'M27 65 q3 -2 5 0', stroke: '#c9a890', 'stroke-width': 1, fill: 'none' }));
    return svg;
  }
  const g = s('g', { class: 'plant' });
  svg.append(g);
  const sage = '#7C9A72';
  if (stage === 'sprout') {
    g.append(s('path', { d: 'M30 69 C30 60 30 55 30 50', stroke: sage, 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }));
    g.append(s('path', { d: 'M30 54 C22 54 18 48 18 44 C25 44 30 48 30 54Z', fill: sage }));
    g.append(s('path', { d: 'M30 52 C38 52 42 46 43 41 C35 41 30 46 30 52Z', fill: '#93B088' }));
    return svg;
  }
  const wilt = stage === 'wilt';
  const stem = wilt ? 'M30 69 C30 52 31 40 38 34 C42 31 44 34 44 38' : 'M30 69 C30 55 30 42 30 30';
  g.append(s('path', { d: stem, stroke: wilt ? '#9aa58f' : sage, 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }));
  g.append(s('path', { d: wilt ? 'M30 58 C22 60 17 58 15 54 C22 52 27 54 30 58Z' : 'M30 56 C21 56 16 50 16 45 C24 45 30 50 30 56Z', fill: wilt ? '#a3ad97' : sage }));
  g.append(s('path', { d: wilt ? 'M31 52 C38 55 42 54 45 50 C39 47 34 48 31 52Z' : 'M30 50 C39 50 44 44 45 39 C36 39 30 44 30 50Z', fill: wilt ? '#b1b9a6' : '#93B088' }));
  if (stage === 'bud') {
    g.append(s('path', { d: 'M30 31 C24 26 25 17 30 12 C35 17 36 26 30 31Z', fill: petal }));
    g.append(s('path', { d: 'M30 32 C26 30 25 26 26 23 M30 32 C34 30 35 26 34 23', stroke: sage, 'stroke-width': 2.2, fill: 'none', 'stroke-linecap': 'round' }));
    return svg;
  }
  const cx = wilt ? 44 : 30;
  const cy = wilt ? 42 : 22;
  const head = s('g', { class: 'head', transform: wilt ? `rotate(150 ${cx} ${cy})` : null });
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (360 / n) * i + (v % 30);
    head.append(s('ellipse', { cx, cy: cy - 8, rx: 5.2, ry: 8.5, fill: wilt ? '#cdb8bd' : petal, transform: `rotate(${a} ${cx} ${cy})`, opacity: wilt ? 0.8 : 1 }));
  }
  head.append(s('circle', { cx, cy, r: 5, fill: wilt ? '#b9a98a' : center }));
  if (!wilt) head.append(s('circle', { cx: cx - 1.5, cy: cy - 1.5, r: 1.5, fill: '#fff', opacity: 0.6 }));
  g.append(head);
  if (wilt) g.append(s('ellipse', { cx: 18, cy: 70, rx: 4, ry: 2.2, fill: '#cdb8bd', transform: 'rotate(30 18 70)' }));
  return svg;
}

export const STAGE_NAMES = {
  seed: 'Семечко',
  sprout: 'Росток',
  bud: 'Бутон',
  flower: 'Цветок',
  wilt: 'Вянет',
};

// Простой текст с переносами и списками «- » в HTML-узлы
export function richText(text) {
  const out = [];
  let list = null;
  for (const line of String(text || '').split('\n')) {
    const m = line.match(/^\s*[-•]\s+(.*)/);
    if (m) {
      if (!list) out.push((list = h('ul')));
      list.append(h('li', inline(m[1])));
    } else {
      list = null;
      if (line.trim()) out.push(h('p', inline(line)));
    }
  }
  return out;
}
function inline(str) {
  const parts = str.split(/\*\*(.+?)\*\*/g);
  return parts.map((p, i) => (i % 2 ? h('b', p) : p));
}
