// Семь типов заданий. Каждый рендерер получает задание из поля interactive
// и вызывает ctx.done({score, total, recap}) после правильного ответа.
import { h, shuffle, shuffleNot, good, bad, buzz, plural } from './ui.js';
import { draggable, sortable } from './drag.js';
import { renderSim } from './sims.js';

export const TYPE_INFO = {
  sort: { name: 'Разложи по корзинам', icon: '🧺', how: 'Перетащи карточку в нужную корзину. Можно и тапнуть: сначала карточку, потом корзину.' },
  match: { name: 'Найди пару', icon: '🔗', how: 'Тапни слева, потом справа. Верная пара склеится и исчезнет.' },
  order: { name: 'Расставь по порядку', icon: '🪜', how: 'Перетащи шаги в правильный порядок и нажми «Проверить».' },
  matrix_build: { name: 'Собери матрицу', icon: '🔲', how: 'Перетащи подписи в клетки матрицы. Можно тапнуть подпись, потом клетку.' },
  matrix_place: { name: 'Разложи по матрице', icon: '🧩', how: 'Перетащи каждый пример в свою клетку матрицы.' },
  case: { name: 'Кейс', icon: '🗂', how: 'Прочитай ситуацию и выбери вариант.' },
  sim: { name: 'Симулятор', icon: '🎛', how: 'Двигай ползунки: картинка и итог меняются сразу.' },
};

export function renderTask(task, ctx) {
  const fn = RENDER[task.type];
  if (!fn) return h('div.card.note', `Тип задания «${task.type}» пока не поддерживается.`);
  return fn(task, ctx);
}

const RENDER = { sort: renderSort, match: renderMatch, order: renderOrder, matrix_build: renderMatrixBuild, matrix_place: renderMatrixPlace, case: renderCase, sim: renderSim };

function hintLine() {
  const n = h('div.hint', { 'aria-live': 'polite' });
  n.say = (text, kind = '') => {
    n.className = 'hint ' + kind;
    n.textContent = text;
  };
  return n;
}

// ---------- общая «колода»: sort и matrix_place ----------
function deckTask({ items, zones, zoneOf, ctx, zoneLabel }) {
  // items: [{text, zone}] ; zones: [Element]
  const queue = shuffle(items.map((it, i) => ({ ...it, i, miss: 0 })));
  const total = queue.length;
  let firstTry = 0;
  let picked = null;
  const hint = hintLine();
  const deck = h('div.deck');
  const left = h('span.deck-left');
  const wrap = h('div.deck-wrap', deck, h('div.deck-meta', left));

  const zoneEls = zones;
  zoneEls.forEach((z, zi) => {
    z.addEventListener('click', () => {
      if (picked) tryPlace(zi, picked);
    });
  });

  function showTop() {
    deck.innerHTML = '';
    picked = null;
    zoneEls.forEach((z) => z.classList.remove('hint-glow', 'tap-target'));
    if (!queue.length) return finish();
    left.textContent = `осталось ${queue.length} из ${total}`;
    queue.slice(0, 3).reverse().forEach((it, k, arr) => {
      const top = k === arr.length - 1;
      const c = h('div.drag-card' + (top ? '.top' : '.under'), { style: { '--k': arr.length - 1 - k } }, it.text);
      if (top) {
        c.tabIndex = 0;
        draggable(c, {
          targets: () => zoneEls,
          onDrop: (z) => tryPlace(zoneEls.indexOf(z), c, true),
          onTap: () => {
            picked = picked ? null : c;
            c.classList.toggle('picked', !!picked);
            zoneEls.forEach((z) => z.classList.toggle('tap-target', !!picked));
            if (picked) hint.say('Теперь тапни по ' + zoneLabel);
          },
        });
        c.addEventListener('keydown', (e) => {
          const n = parseInt(e.key, 10);
          if (n >= 1 && n <= zoneEls.length) tryPlace(n - 1, c);
        });
      }
      deck.append(c);
    });
  }

  function tryPlace(zi, cardEl, viaDrag = false) {
    const it = queue[0];
    if (!it) return false;
    const z = zoneEls[zi];
    if (zi === it.zone) {
      if (!it.miss) firstTry++;
      queue.shift();
      const chip = h('div.zone-chip', it.text);
      zoneOf(zi).append(chip);
      good(z);
      hint.say(['Верно!', 'Точно!', 'Да!', 'Так и есть'][Math.floor(Math.random() * 4)], 'ok');
      if (viaDrag) setTimeout(showTop, 200);
      else showTop();
      return viaDrag ? z : true;
    }
    it.miss++;
    bad(cardEl);
    z.classList.add('nope');
    setTimeout(() => z.classList.remove('nope'), 450);
    if (it.miss >= 2) {
      zoneEls[it.zone].classList.add('hint-glow');
      hint.say('Подсказка: нужная ' + (zoneLabel === 'корзине' ? 'корзина' : 'клетка') + ' подсвечена', 'warn');
    } else hint.say('Не сюда. Подумай ещё и попробуй другое место', 'warn');
    if (picked) {
      picked.classList.remove('picked');
      picked = null;
      zoneEls.forEach((zz) => zz.classList.remove('tap-target'));
    }
    return false;
  }

  function finish() {
    left.textContent = '';
    deck.append(h('div.deck-empty', 'Все карточки разложены ✨'));
    ctx.done({ score: firstTry, total, text: `${firstTry} из ${total} с первого раза` });
  }

  showTop();
  return { wrap, hint };
}

// ---------- sort ----------
function renderSort(task, ctx) {
  const zones = task.buckets.map((b, i) =>
    h('div.bucket', { role: 'button', 'aria-label': 'Корзина ' + b, style: { '--c': `var(--z${i % 5})` } }, h('div.bucket-title', h('span.bucket-n', i + 1), b), h('div.bucket-body')),
  );
  const { wrap, hint } = deckTask({
    items: task.items.map((it) => ({ text: it.text, zone: it.bucket })),
    zones,
    zoneOf: (i) => zones[i].querySelector('.bucket-body'),
    ctx,
    zoneLabel: 'корзине',
  });
  const grid = h('div.buckets' + (zones.length > 3 ? '.many' : '') + '.n' + zones.length, zones);
  return h('div.task-sort', grid, wrap, hint);
}

// ---------- matrix_place ----------
function renderMatrixPlace(task, ctx) {
  const cells = task.cells.map((c, i) => h('div.mcell.place', { style: { '--c': `var(--z${i})` } }, h('div.mcell-title', c), h('div.mcell-body')));
  const { wrap, hint } = deckTask({
    items: task.items.map((it) => ({ text: it.text, zone: it.cell })),
    zones: cells,
    zoneOf: (i) => cells[i].querySelector('.mcell-body'),
    ctx,
    zoneLabel: 'клетке',
  });
  return h('div.task-mplace', matrixFrame(task, cells), wrap, hint);
}

function matrixFrame(task, cells, center) {
  return h(
    'div.matrix',
    h('div.axis-y', h('span', task.y), h('i.arrow-up')),
    h('div.mgrid', cells, center),
    h('div.axis-x', h('span', task.x), h('i.arrow-right')),
    task.lo || task.hi ? h('div.axis-lohi', h('small', task.lo || ''), h('small', task.hi || '')) : null,
  );
}

// ---------- matrix_build ----------
function renderMatrixBuild(task, ctx) {
  const labels = task.cells.map((c, i) => ({ ...c, cell: i }));
  if (task.center) labels.push({ ...task.center, cell: 4 });
  const cells = task.cells.map((_, i) => h('div.mcell.build', { style: { '--c': `var(--z${i})` } }, h('div.mcell-q', '?')));
  const center = task.center ? h('div.mcenter', h('div.mcell-q', '?')) : null;
  const targets = center ? [...cells, center] : cells;
  const hint = hintLine();
  const pool = h('div.chip-pool');
  let firstTry = 0;
  let placed = 0;
  let picked = null;
  const miss = new Map();

  const place = (zi, chip, lab, viaDrag) => {
    const z = targets[zi];
    if (z.classList.contains('filled')) return false;
    if (zi === lab.cell) {
      if (!miss.get(lab)) firstTry++;
      placed++;
      z.classList.add('filled');
      z.innerHTML = '';
      z.append(h('b', lab.t), lab.s ? h('small', lab.s) : null);
      chip.remove();
      good(z);
      hint.say('Верно! Клетка на месте', 'ok');
      targets.forEach((t) => t.classList.remove('hint-glow', 'tap-target'));
      picked = null;
      if (placed === labels.length) {
        hint.say('Матрица собрана! Это та же схема, что в теме.', 'ok');
        ctx.done({ score: firstTry, total: labels.length, text: `${firstTry} из ${labels.length} с первого раза` });
      }
      return viaDrag ? z : true;
    }
    miss.set(lab, (miss.get(lab) || 0) + 1);
    bad(chip);
    z.classList.add('nope');
    setTimeout(() => z.classList.remove('nope'), 450);
    if (miss.get(lab) >= 2) {
      targets[lab.cell].classList.add('hint-glow');
      hint.say('Подсказка: нужная клетка подсвечена', 'warn');
    } else hint.say(axisHint(task, lab.cell), 'warn');
    return false;
  };

  for (const lab of shuffle(labels)) {
    const chip = h('div.drag-chip', h('b', lab.t), lab.s ? h('small', lab.s) : null);
    draggable(chip, {
      targets: () => targets.filter((t) => !t.classList.contains('filled')),
      onDrop: (z) => place(targets.indexOf(z), chip, lab, true),
      onTap: () => {
        pool.querySelectorAll('.picked').forEach((p) => p !== chip && p.classList.remove('picked'));
        chip.classList.toggle('picked');
        picked = chip.classList.contains('picked') ? { chip, lab } : null;
        targets.forEach((t) => t.classList.toggle('tap-target', !!picked && !t.classList.contains('filled')));
        if (picked) hint.say('Теперь тапни по клетке');
      },
    });
    pool.append(chip);
  }
  targets.forEach((t, zi) => t.addEventListener('click', () => picked && place(zi, picked.chip, picked.lab)));
  return h('div.task-mbuild', matrixFrame(task, cells, center), hint, pool);
}

function axisHint(task, cell) {
  if (cell === 4) return 'Не сюда. Это «золотая середина»: ищи место в центре';
  const hiY = cell < 2;
  const hiX = cell % 2 === 1;
  return `Не сюда. Подумай: «${task.y}» здесь ${hiY ? 'высокая' : 'низкая'}? А «${task.x}» ${hiX ? 'высокая' : 'низкая'}?`;
}

// ---------- match ----------
function renderMatch(task, ctx) {
  const pairs = task.pairs.map((p, i) => ({ ...p, i }));
  const L = h('div.mcol.left', h('div.mcol-h', task.left_label || ''));
  const R = h('div.mcol.right', h('div.mcol-h', task.right_label || ''));
  const hint = hintLine();
  let sel = null; // {side, i, el}
  let matched = 0;
  let firstTry = 0;
  const miss = new Map();
  const els = { a: new Map(), b: new Map() };

  const tile = (side, p) => {
    const el = h('button.mtile', { type: 'button' }, side === 'a' ? p.a : p.b);
    el.addEventListener('click', () => pick(side, p.i, el));
    els[side].set(p.i, el);
    return el;
  };
  shuffle(pairs).forEach((p) => L.append(tile('a', p)));
  shuffleNot(pairs, (x, y) => x.i === y.i).forEach((p) => R.append(tile('b', p)));

  function pick(side, i, el) {
    if (el.classList.contains('gone')) return;
    if (!sel || sel.side === side) {
      if (sel) sel.el.classList.remove('sel');
      if (sel && sel.el === el) return (sel = null);
      sel = { side, i, el };
      el.classList.add('sel');
      buzz(5);
      return;
    }
    const a = side === 'a' ? { i, el } : sel;
    const b = side === 'b' ? { i, el } : sel;
    sel.el.classList.remove('sel');
    sel = null;
    if (a.i === b.i) {
      if (!miss.get(a.i)) firstTry++;
      matched++;
      good(a.el);
      [a.el, b.el].forEach((n) => n.classList.add('glued'));
      setTimeout(() => [a.el, b.el].forEach((n) => n.classList.add('gone')), 380);
      [...els.a.values(), ...els.b.values()].forEach((n) => n.classList.remove('hint-glow'));
      hint.say(matched === pairs.length ? '' : `Верно! Осталось ${pairs.length - matched}`, 'ok');
      if (matched === pairs.length) {
        setTimeout(() => {
          ctx.done({
            score: firstTry,
            total: pairs.length,
            text: `${firstTry} из ${pairs.length} пар с первого раза`,
            recap: h('dl.recap', task.pairs.map((p) => [h('dt', p.a), h('dd', p.b)])),
          });
        }, 420);
      }
    } else {
      bad(a.el);
      bad(b.el);
      miss.set(a.i, (miss.get(a.i) || 0) + 1);
      if (miss.get(a.i) >= 2) {
        els.b.get(a.i).classList.add('hint-glow');
        els.a.get(a.i).classList.add('hint-glow');
        hint.say('Подсказка: верная пара подсвечена', 'warn');
      } else hint.say('Не пара. Попробуй ещё', 'warn');
    }
  }
  return h('div.task-match', h('div.mcols', L, R), hint);
}

// ---------- order ----------
function renderOrder(task, ctx) {
  const items = task.items.map((t, i) => ({ t, i }));
  const list = h('ol.ord-list');
  const hint = hintLine();
  let checks = 0;
  let firstOk = null;
  for (const it of shuffleNot(items, (a, b) => a.i === b.i)) {
    list.append(h('li.ord-item', { 'data-i': it.i }, h('span.ord-n'), h('span.ord-t', it.t), h('span.grip', { 'aria-hidden': 'true' }, '⋮⋮')));
  }
  const renumber = () => [...list.children].forEach((n, k) => (n.querySelector('.ord-n').textContent = k + 1));
  renumber();
  sortable(list, renumber);

  // кнопки вверх/вниз для доступности
  list.addEventListener('keydown', (e) => {
    const it = e.target.closest('.ord-item');
    if (!it) return;
    if (e.key === 'ArrowUp' && it.previousElementSibling) list.insertBefore(it, it.previousElementSibling);
    else if (e.key === 'ArrowDown' && it.nextElementSibling) list.insertBefore(it.nextElementSibling, it);
    else return;
    e.preventDefault();
    it.focus();
    renumber();
  });
  list.querySelectorAll('.ord-item').forEach((n) => (n.tabIndex = 0));

  const btn = h('button.btn.primary.wide', { type: 'button' }, 'Проверить');
  btn.addEventListener('click', () => {
    checks++;
    const nodes = [...list.children];
    let right = 0;
    nodes.forEach((n, k) => {
      const ok = Number(n.dataset.i) === k;
      n.classList.toggle('ok', ok);
      n.classList.toggle('no', !ok);
      if (ok) right++;
      else bad(n);
    });
    if (firstOk === null) firstOk = right;
    if (right === nodes.length) {
      good(list);
      nodes.forEach((n) => n.classList.add('locked'));
      btn.remove();
      hint.say('Всё по порядку!', 'ok');
      ctx.done({ score: firstOk, total: nodes.length, text: checks === 1 ? 'С первой попытки!' : `Получилось с ${checks}-й попытки` });
    } else {
      const firstWrong = nodes.findIndex((n, k) => Number(n.dataset.i) !== k);
      hint.say(
        checks >= 2
          ? `Подсказка: на месте ${firstWrong + 1} должно стоять «${task.items[firstWrong]}»`
          : `На своих местах ${right} из ${nodes.length}. Зелёные уже верно, двигай остальные`,
        'warn',
      );
    }
  });
  return h('div.task-order', list, hint, btn);
}

// ---------- case ----------
function renderCase(task, ctx) {
  const hint = hintLine();
  let tries = 0;
  let solved = false;
  const fb = h('div.case-fb');
  const opts = h(
    'div.case-opts',
    shuffle(task.options.map((o, i) => ({ ...o, i }))).map((o) => {
      const b = h('button.case-opt', { type: 'button' }, o.text);
      b.addEventListener('click', () => {
        if (solved || b.classList.contains('tried')) return;
        tries++;
        fb.innerHTML = '';
        fb.className = 'case-fb ' + (o.correct ? 'ok' : 'no');
        fb.append(h('b', o.correct ? 'Верно. ' : 'Не совсем. '), o.feedback || '');
        if (o.correct) {
          solved = true;
          b.classList.add('right');
          good(b);
          opts.classList.add('solved');
          hint.say('');
          ctx.done({ score: tries === 1 ? 1 : 0, total: 1, text: tries === 1 ? 'С первого раза!' : `Верный ответ найден с ${tries}-й попытки` });
        } else {
          b.classList.add('tried');
          bad(b);
          hint.say('Попробуй другой вариант', 'warn');
        }
      });
      return b;
    }),
  );
  return h(
    'div.task-case',
    h('div.case-sit', h('div.case-label', 'Ситуация'), h('p', task.situation)),
    h('div.case-q', task.question),
    opts,
    fb,
    hint,
  );
}

export function typeCounts(tasks) {
  const c = {};
  for (const t of tasks) c[t.type] = (c[t.type] || 0) + 1;
  return Object.entries(c)
    .map(([k, n]) => `${TYPE_INFO[k]?.icon || '•'} ${n} ${plural(n, 'задание', 'задания', 'заданий')}`)
    .join(' · ');
}
