// Сад сессии: роутер и страницы.
import * as store from './store.js';
import { loadIndex, idx, subject, meta, loadTopic, loadSubjectTopics } from './data.js';
import { h, flower, STAGE_NAMES, richText, shuffle, plural, fmt, good, bad, buzz, confetti, toast, sound, reducedMotion } from './ui.js';
import { renderTask, TYPE_INFO, typeCounts } from './tasks.js';

const app = document.getElementById('app');
let cleanups = [];
const onLeave = (fn) => cleanups.push(fn);

// ---------- значки ----------
const BADGES = [
  { id: 'first_flower', icon: '🌸', name: 'Первый цветок', desc: 'Первая тема распустилась' },
  { id: 'week_fire', icon: '🔥', name: 'Неделя огня', desc: '7 дней подряд с занятиями' },
  { id: 'section_bloom', icon: '💐', name: 'Раздел в цвету', desc: 'Все темы одного раздела распустились' },
  { id: 'schema_master', icon: '🧭', name: 'Мастер схем', desc: 'Все задания «собери матрицу» и «расставь по порядку»' },
  { id: 'case_master', icon: '🗂', name: 'Кейсовед', desc: 'Все кейсы по этике решены' },
  { id: 'garden_ready', icon: '🏡', name: 'Сад готов', desc: 'Распустился весь предмет' },
];

const everBloomed = (id) => !!store.topicRec(id).bloomed;

function checkBadges() {
  const I = idx();
  const got = [];
  const all = I.subjects.flatMap((s) => s.topics);
  const tasksOf = (pred) => all.flatMap((t) => t.tasks.map((k, i) => ({ t, k, i })).filter(pred));
  const allDone = (list) => list.length > 0 && list.every(({ t, i }) => store.topicRec(t.id).tasks?.[i]?.done);
  const rules = {
    first_flower: () => all.some((t) => everBloomed(t.id)),
    week_fire: () => store.streak().count >= 7,
    section_bloom: () => I.subjects.some((s) => s.sections.some((sec) => sec.topics.every(everBloomed))),
    schema_master: () => allDone(tasksOf(({ k }) => k.type === 'matrix_build' || k.type === 'order')),
    case_master: () => allDone(tasksOf(({ t, k }) => t.subject === 'ethics' && k.type === 'case')),
    garden_ready: () => I.subjects.some((s) => s.topics.every((t) => everBloomed(t.id))),
  };
  for (const b of BADGES) if (!store.get().badges[b.id] && rules[b.id]() && store.award(b.id)) got.push(b);
  got.forEach((b, i) => setTimeout(() => showBadge(b), 600 + i * 2200));
}

function showBadge(b) {
  sound('win');
  buzz([20, 60, 20]);
  const card = h('div.badge-pop', h('div.badge-medal', b.icon), h('div.badge-k', 'Новый значок'), h('h3', b.name), h('p', b.desc), h('button.btn.primary', { type: 'button', onclick: () => modal.remove() }, 'Ура!'));
  const modal = h('div.modal', { onclick: (e) => e.target === modal && modal.remove() }, card);
  document.body.append(modal);
  setTimeout(() => confetti(card.querySelector('.badge-medal')), 250);
}

// Вызывается после любого прогресса: распускает цветы, выдаёт значки, празднует стадию
function afterProgress(topicId, before) {
  const m = meta(topicId);
  if (m) {
    const st = store.stage(m);
    if (st === 'flower' && store.setBloomed(topicId)) celebrate(m, st);
    else if (before && st !== before && st !== 'wilt' && rank(st) > rank(before)) celebrate(m, st);
  }
  checkBadges();
}
const rank = (st) => ({ seed: 0, sprout: 1, bud: 2, wilt: 2.5, flower: 3 })[st];

function celebrate(m, st) {
  const msg = { sprout: 'Проклюнулся росток', bud: 'Появился бутон', flower: 'Цветок распустился!' }[st];
  if (!msg) return;
  const pic = h('div.bloom-pic', flower(st, m.id, 120));
  const modal = h(
    'div.modal.soft',
    { onclick: () => modal.remove() },
    h('div.bloom-pop', pic, h('h3', msg), h('p', m.title), h('small', st === 'bud' ? 'Все задания сделаны. Пройди тест на 80 %, и тема зацветёт' : st === 'flower' ? 'Повторяй хотя бы раз в неделю, чтобы цветок не завял' : 'Объяснение прочитано. Дальше задания')),
  );
  document.body.append(modal);
  if (st === 'flower') {
    sound('win');
    setTimeout(() => confetti(pic), 500);
  } else sound('ok');
  buzz(20);
  setTimeout(() => modal.isConnected && modal.remove(), 3200);
}

// ---------- каркас ----------
function topbar() {
  const st = store.streak();
  return h(
    'header.topbar',
    h('a.logo', { href: '#/' }, flower('flower', 'logo', 22), h('span', 'Сад ', h('em', 'сессии'))),
    h('a.streak-pill' + (st.activeToday ? '.on' : ''), { href: '#/more', title: 'Серия дней' }, h('span.flame', '🔥'), h('b', st.count), st.frozeThisWeek ? h('span.ice', { title: 'Заморозка на этой неделе использована' }, '❄️') : null),
  );
}

function nav(active) {
  const items = [
    ['home', '#/', '🏡', 'Главная'],
    ['garden', '#/garden', '🌷', 'Сад'],
    ['cards', '#/cards', '🃏', 'Карточки'],
    ['exam', '#/exam', '⏱', 'Экзамен'],
    ['more', '#/more', '🏅', 'Ещё'],
  ];
  return h(
    'nav.bottom-nav',
    items.map(([k, href, ic, label]) => h('a' + (k === active ? '.on' : ''), { href }, h('span.ic', ic), h('span', label))),
  );
}

function page(active, ...content) {
  app.innerHTML = '';
  const focus = active === 'focus';
  app.classList.toggle('focus', focus);
  app.append(...[topbar(), h('main.page', content), focus ? null : nav(active)].filter(Boolean));
}

function scallop(cls = '') {
  return h('div.scallop' + cls, { 'aria-hidden': 'true' });
}

function script(text) {
  return h('em.script', text);
}

function backLink(href, label) {
  return h('a.back', { href }, '← ', label);
}

// ---------- главная ----------
async function home() {
  const I = idx();
  const st = store.streak();
  const s = store.get();
  const now = Date.now();

  const exams = I.subjects.map((sub) => {
    const date = s.settings.examDates[sub.id];
    const bloomed = sub.topics.filter((t) => store.isBloom(store.stage(t))).length;
    const days = date ? Math.ceil((new Date(date + 'T09:00') - now) / 86400000) : null;
    return h(
      'a.exam-card',
      { href: '#/garden/' + sub.id },
      h('div.exam-top', h('span.exam-emoji', sub.emoji), h('span.exam-name', sub.short)),
      date
        ? h('div.exam-days', h('b', days > 0 ? days : days === 0 ? 'сегодня' : '—'), days > 0 ? h('span', plural(days, 'день', 'дня', 'дней') + ' до экзамена') : h('span', days === 0 ? 'экзамен!' : 'экзамен прошёл'))
        : h('div.exam-days.nodate', h('span', 'Дата экзамена не задана'), h('small', 'укажи её во вкладке «Ещё»')),
      h('div.bar', h('i', { style: { width: (bloomed / sub.topics.length) * 100 + '%' } })),
      h('div.exam-sub', `🌸 ${bloomed} из ${sub.topics.length} цветов распустилось`),
    );
  });

  // что делать сегодня
  const all = I.subjects.flatMap((x) => x.topics);
  const wilting = all.filter((t) => store.stage(t) === 'wilt');
  const next = all.find((t) => ['sprout', 'bud'].includes(store.stage(t))) || all.find((t) => store.stage(t) === 'seed');
  const due = Object.values(s.cards).filter((c) => c.due <= now).length;
  const left = Math.max(0, store.DAILY_LIMIT - store.cardsToday());

  const today = h(
    'section.today',
    h('h2.sec-h', 'На сегодня ', script('по чуть-чуть')),
    h(
      'div.today-grid',
      next
        ? h(
            'a.today-card.main',
            { href: '#/t/' + next.id },
            h('div.tc-flower', flower(store.stage(next), next.id, 54)),
            h('div', h('small', store.stage(next) === 'seed' ? 'Новая тема' : 'Продолжить'), h('b', next.title), h('span.tc-sub', subject(next.subject).short + ' · ' + STAGE_NAMES[store.stage(next)])),
            h('span.arrow-btn', '↗'),
          )
        : null,
      h('a.today-card', { href: '#/cards' }, h('div.tc-ic', '🃏'), h('div', h('b', 'Карточки'), h('span.tc-sub', due ? `${due} ждут повторения` : left ? `до ${left} на сегодня` : 'на сегодня всё'))),
      h('a.today-card', { href: '#/exam' }, h('div.tc-ic', '⏱'), h('div', h('b', 'Пробный экзамен'), h('span.tc-sub', '20 вопросов за 15 минут'))),
    ),
    wilting.length
      ? h(
          'div.wilt-box',
          h('b', `🥀 Вянут без повторения: ${wilting.length}`),
          h('div.wilt-list', wilting.slice(0, 6).map((t) => h('a.wilt-chip', { href: `#/t/${t.id}?tab=quiz` }, flower('wilt', t.id, 18), t.title))),
        )
      : null,
  );

  const gardens = I.subjects.map((sub) => {
    const flowers = sub.topics.slice(0, 18).map((t) => flower(store.stage(t), t.id, 26));
    return h(
      'a.garden-arch',
      { href: '#/garden/' + sub.id },
      h('div.arch-top', h('div.arch-flowers', flowers)),
      h('div.arch-foot', h('b', sub.title), h('span.pill-btn', 'Открыть грядку', h('i', '↗'))),
    );
  });

  page(
    'home',
    h(
      'section.hero',
      h('div.hero-in', h('p.hero-k', 'Подготовка к сессии · январь 2027'), h('h1', 'Сад ', script('сессии')), h('p.hero-p', 'Каждая тема это цветок. Читай, тренируйся пальцем, проходи тесты, и грядка зацветёт к экзамену.'), h('div.hero-streak', h('span.big-flame' + (st.activeToday ? '.lit' : ''), '🔥'), h('div', h('b', `${st.count} ${plural(st.count, 'день', 'дня', 'дней')} подряд`), h('small', st.activeToday ? 'Сегодня огонёк горит' : 'Сделай одно задание, чтобы зажечь огонёк')))),
      scallop(),
    ),
    h('section.exams', exams),
    today,
    h('section', h('h2.sec-h', 'Мои ', script('грядки')), h('div.arch-row', gardens)),
  );
}

// ---------- сад ----------
function garden(subId) {
  const I = idx();
  const sub = subject(subId) || I.subjects[0];
  const tabs = h(
    'div.tabs-pill',
    I.subjects.map((x) => h('a' + (x.id === sub.id ? '.on' : ''), { href: '#/garden/' + x.id }, x.short)),
  );
  const counts = { seed: 0, sprout: 0, bud: 0, flower: 0, wilt: 0 };
  sub.topics.forEach((t) => counts[store.stage(t)]++);
  const legend = h(
    'div.legend',
    ['seed', 'sprout', 'bud', 'flower', 'wilt'].map((k) => h('span', flower(k, 'legend' + k, 18), STAGE_NAMES[k], h('b', counts[k]))),
  );
  const beds = sub.sections.map((sec) => {
    const topics = sec.topics.map(meta);
    const bloomed = topics.filter((t) => everBloomed(t.id)).length;
    return h(
      'section.bed',
      h('div.bed-h', h('h3', sec.title), h('span.bed-c', `${bloomed}/${topics.length}`)),
      h(
        'div.bed-row',
        topics.map((t) => {
          const st = store.stage(t);
          return h('a.plot.st-' + st, { href: '#/t/' + t.id, title: `${t.title}: ${STAGE_NAMES[st]}` }, flower(st, t.id, 46), h('span.plot-n', t.num), h('span.plot-t', t.title));
        }),
      ),
    );
  });
  page('garden', h('div.page-h', h('h1', 'Грядка: ', script(sub.short.toLowerCase())), h('p.muted', sub.title)), tabs, legend, beds);
}

// ---------- тема ----------
async function topicPage(id, q) {
  page('garden', h('div.loading', 'Загружаю тему…'));
  const d = await loadTopic(id);
  const m = d._meta;
  const tab = q.get('tab') || 'learn';
  const st = store.stage(m);
  const rec = store.topicRec(id);
  const doneTasks = m.tasks.filter((_, i) => rec.tasks?.[i]?.done).length;
  const sub = subject(m.subject);

  const steps = h(
    'ol.steps',
    h('li' + (rec.read ? '.ok' : ''), h('span', '1'), 'Прочитать объяснение'),
    h('li' + (doneTasks === m.tasks.length ? '.ok' : ''), h('span', '2'), `Задания ${doneTasks}/${m.tasks.length}`),
    h('li' + ((rec.quizBest || 0) >= 0.8 ? '.ok' : ''), h('span', '3'), `Тест от 80 %${rec.quizBest != null ? ` · лучший ${Math.round(rec.quizBest * 100)} %` : ''}`),
  );

  const head = h(
    'div.topic-head',
    backLink('#/garden/' + m.subject, sub.short),
    h('div.topic-hero', h('div.topic-flower', flower(st, id, 84), h('span.stage-tag.st-' + st, STAGE_NAMES[st])), h('div', h('p.topic-sec', m.section), h('h1.topic-title', d.title), h('p.topic-covers', (d.covers || []).join(' · ')))),
    steps,
    st === 'wilt' ? h('div.wilt-note', '🥀 Цветок вянет: тебя не было здесь больше недели. Пройди тест или карточки, и он снова распустится.') : null,
  );

  const tabsDef = [
    ['learn', '📖 Объяснение'],
    ['tasks', `✋ Задания ${doneTasks}/${m.tasks.length}`],
    ['quiz', '✅ Тест'],
    ['cards', '🃏 Карточки'],
  ];
  const tabs = h('div.tabs-line', tabsDef.map(([k, l]) => h('a' + (k === tab ? '.on' : ''), { href: `#/t/${id}?tab=${k}` }, l)));

  let body;
  if (tab === 'tasks') body = taskList(d);
  else if (tab === 'quiz') body = quizView(d);
  else if (tab === 'cards') body = topicCards(d);
  else body = learnView(d);

  page('garden', head, tabs, h('div.tab-body', body));
}

function learnView(d) {
  const m = d._meta;
  const out = [];
  out.push(h('section.block', h('h2.blk-h', '🧠 Суть'), richText(d.essence)));
  if (d.groups?.length) {
    out.push(
      h(
        'section.block',
        h('h2.blk-h', '🗂 Группы'),
        d.groups.map((g) => h('div.group', h('h3', g.name), h('ul.group-l', (g.types || []).map((t) => h('li', h('b', t.type), t.attributes ? h('span.attr', t.attributes.join(' + ')) : null, h('span', t.meaning)))))),
      ),
    );
  }
  for (const v of d.visuals || []) {
    const src = d._base + v.file;
    out.push(
      h(
        'section.block.visual',
        h('h2.blk-h', '🎨 Схема', v.must_draw_on_exam ? h('span.must', 'рисовать на экзамене') : null),
        h('figure', h('button.img-btn', { type: 'button', onclick: () => zoom(src, v.caption) }, h('img', { src, alt: v.caption || 'Схема', loading: 'lazy' })), v.caption ? h('figcaption', v.caption) : null),
        v.how_to_read?.length ? h('details.how', { open: true }, h('summary', 'Как читать схему'), h('ul', v.how_to_read.map((x) => h('li', x)))) : null,
        v.how_to_draw?.length ? h('details.how', h('summary', 'Как нарисовать на экзамене'), h('ol', v.how_to_draw.map((x) => h('li', x)))) : null,
      ),
    );
  }
  if (d.example) out.push(h('section.block.example', h('h2.blk-h', '☕ Пример из жизни'), richText(d.example)));
  if (d.cheatsheet?.length) out.push(h('section.block.cheat', h('h2.blk-h', '⚡ Шпаргалка на 30 секунд'), h('ul', d.cheatsheet.map((x) => h('li', x)))));
  if (d.exam_plan?.length) out.push(h('section.block', h('h2.blk-h', '🎓 План ответа на экзамене'), h('ol.plan', d.exam_plan.map((x) => h('li', x)))));
  if (d.terms?.length) out.push(h('section.block', h('h2.blk-h', '📖 Термины'), h('div.terms', d.terms.map((t) => h('details.term', h('summary', t.term), h('p', t.definition))))));
  if (d.sources?.length) out.push(h('section.block.sources', h('h2.blk-h', 'Источники'), h('ul', d.sources.map((x) => h('li', x)))));

  const rec = store.topicRec(m.id);
  const readBtn = rec.read
    ? h('div.read-done', '🌱 Объяснение прочитано', h('a.btn.primary', { href: `#/t/${m.id}?tab=tasks` }, 'К заданиям ↗'))
    : h(
        'button.btn.primary.wide.read-btn',
        {
          type: 'button',
          onclick: (e) => {
            const before = store.stage(m);
            store.markRead(m.id);
            good(e.currentTarget);
            afterProgress(m.id, before);
            setTimeout(() => go(`#/t/${m.id}?tab=tasks`), reducedMotion() ? 0 : 1600);
          },
        },
        'Я прочитала, сажаю росток 🌱',
      );
  out.push(readBtn);
  return out;
}

function zoom(src, caption) {
  const modal = h('div.modal.zoom', { onclick: () => modal.remove() }, h('div.zoom-in', h('img', { src, alt: caption || '' }), h('p', caption || ''), h('button.btn', { type: 'button' }, 'Закрыть')));
  document.body.append(modal);
}

function taskList(d) {
  const m = d._meta;
  const rec = store.topicRec(m.id);
  return [
    h('p.muted.center', 'Каждое задание на 30–90 секунд. Сделай все, и появится бутон.'),
    h(
      'div.task-list',
      d.interactive.map((t, i) => {
        const done = rec.tasks?.[i]?.done;
        const info = TYPE_INFO[t.type] || { icon: '•', name: t.type };
        const sc = rec.tasks?.[i]?.score;
        return h(
          'a.task-row' + (done ? '.done' : ''),
          { href: `#/t/${m.id}/task/${i}` },
          h('span.task-ic', info.icon),
          h('div', h('small', info.name), h('b', t.title)),
          h('span.task-st', done ? (sc ? `✓ ${sc}` : '✓') : '→'),
        );
      }),
    ),
  ];
}

// ---------- экран задания ----------
async function taskPage(id, i) {
  page('garden', h('div.loading', 'Загружаю задание…'));
  const d = await loadTopic(id);
  const m = d._meta;
  const task = d.interactive[i];
  if (!task) return go(`#/t/${id}?tab=tasks`);
  const info = TYPE_INFO[task.type] || { name: task.type, how: '' };
  const before = store.stage(m);
  const result = h('div.result');
  const rec = store.topicRec(id);
  const dots = h(
    'div.task-dots',
    d.interactive.map((_, k) => h('a' + (k === i ? '.cur' : '') + (rec.tasks?.[k]?.done ? '.ok' : ''), { href: `#/t/${id}/task/${k}`, 'aria-label': 'Задание ' + (k + 1) })),
  );
  let body;
  const ctx = {
    done: (r) => {
      store.taskDone(id, i, r.total ? `${r.score}/${r.total}` : null);
      result.innerHTML = '';
      const nextI = d.interactive.findIndex((_, k) => k !== i && !store.topicRec(id).tasks?.[k]?.done);
      result.append(
        h(
          'div.result-card',
          h('div.result-ic', r.sandbox ? '🎛' : r.total && r.score === r.total ? '🌟' : '✨'),
          h('div', h('b', r.sandbox ? 'Отлично!' : 'Готово!'), h('p', r.text || '')),
          r.recap ? h('details.recap-w', h('summary', 'Посмотреть все пары'), r.recap) : null,
          h(
            'div.result-btns',
            h('button.btn', { type: 'button', onclick: () => taskPage(id, i) }, '↻ Ещё раз'),
            nextI >= 0 ? h('a.btn.primary', { href: `#/t/${id}/task/${nextI}` }, 'Следующее ↗') : h('a.btn.primary', { href: `#/t/${id}?tab=quiz` }, 'К тесту ↗'),
          ),
        ),
      );
      result.classList.add('in');
      if (!reducedMotion()) setTimeout(() => result.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 250);
      afterProgress(id, before);
    },
  };
  try {
    body = renderTask(task, ctx);
  } catch (e) {
    console.error(e);
    body = h('div.card.note', 'Не получилось открыть задание: ' + e.message);
  }
  page(
    'focus',
    h('div.task-head.t-' + task.type, backLink(`#/t/${id}?tab=tasks`, m.title), dots, h('div.task-kind', h('span', info.icon), info.name), h('h1.task-title', task.title), h('p.task-how', info.how)),
    h('div.task-body.b-' + task.type, body),
    result,
  );
}

// ---------- тест темы ----------
function quizView(d) {
  const m = d._meta;
  const qs = d.quiz || [];
  if (!qs.length) return h('p.muted', 'В этой теме нет теста.');
  const wrap = h('div.quiz');
  let k = 0;
  let right = 0;
  const order = shuffle(qs);
  const show = () => {
    wrap.innerHTML = '';
    if (k >= order.length) {
      const pct = right / order.length;
      const before = store.stage(m);
      store.quizResult(m.id, pct);
      const passed = pct >= 0.8;
      wrap.append(
        h(
          'div.quiz-end' + (passed ? '.ok' : ''),
          h('div.quiz-score', `${right}/${order.length}`),
          h('b', passed ? 'Тест пройден! 🌸' : 'Почти! Нужно 80 %'),
          h('p', passed ? (before === 'bud' || before === 'wilt' ? 'Цветок распускается.' : 'Результат засчитан.') : 'Перечитай шпаргалку и попробуй ещё раз: ошибки не наказываются.'),
          h('div.result-btns', h('button.btn', { type: 'button', onclick: () => ((k = 0), (right = 0), show()) }, '↻ Ещё раз'), h('a.btn.primary', { href: `#/garden/${m.subject}` }, 'В сад ↗')),
        ),
      );
      if (passed) confetti(wrap.firstChild);
      afterProgress(m.id, before);
      return;
    }
    const q = order[k];
    const opts = q.options.map((o, i) => ({ o, i }));
    let answered = false;
    const expl = h('div.quiz-expl');
    const nextBtn = h('button.btn.primary.wide', { type: 'button', hidden: true, onclick: () => (k++, show()) }, k === order.length - 1 ? 'Итог' : 'Дальше');
    wrap.append(
      h('div.quiz-progress', order.map((_, j) => h('i' + (j < k ? '.done' : j === k ? '.cur' : '')))),
      h('div.quiz-q', h('small', `Вопрос ${k + 1} из ${order.length}`), h('p', q.question)),
      h(
        'div.quiz-opts',
        opts.map(({ o, i }) =>
          h(
            'button.quiz-opt',
            {
              type: 'button',
              onclick: (e) => {
                if (answered) return;
                answered = true;
                const b = e.currentTarget;
                const ok = i === q.answer;
                if (ok) right++, good(b);
                else bad(b);
                b.classList.add(ok ? 'right' : 'wrong');
                b.parentNode.children[opts.findIndex((x) => x.i === q.answer)].classList.add('right');
                b.parentNode.classList.add('answered');
                expl.append(h('b', ok ? 'Верно. ' : 'Не совсем. '), q.explanation || '');
                expl.classList.add(ok ? 'ok' : 'no');
                nextBtn.hidden = false;
              },
            },
            o,
          ),
        ),
      ),
      expl,
      nextBtn,
    );
  };
  show();
  return wrap;
}

// ---------- карточки ----------
function cardDeck(cards, { onAnswer, onEmpty, limitNote }) {
  // cards: [{key, topicId, front, back, title}]
  const queue = cards.slice();
  const stage = h('div.fc-stage');
  const counter = h('div.fc-counter');
  let known = 0;
  let again = 0;
  const later = [];
  const render = () => {
    stage.innerHTML = '';
    if (!queue.length) {
      counter.textContent = '';
      return onEmpty({ known, again, later });
    }
    counter.textContent = `осталось ${queue.length}` + (limitNote ? ` · ${limitNote}` : '');
    queue.slice(0, 3).reverse().forEach((c, j, arr) => {
      const top = j === arr.length - 1;
      const el = h(
        'div.fc' + (top ? '.top' : '.under'),
        { style: { '--k': arr.length - 1 - j } },
        h('div.fc-in', h('div.fc-face.front', h('small', c.title), h('p', c.front), h('span.fc-tap', 'тапни, чтобы перевернуть')), h('div.fc-face.back', h('small', c.front), h('p', c.back))),
        h('div.fc-stamp.know', 'знаю'),
        h('div.fc-stamp.again', 'повторить'),
      );
      if (top) swipe(el, c);
      stage.append(el);
    });
  };
  const answer = (c, know, el) => {
    queue.shift();
    onAnswer(c, know);
    if (know) known++;
    else {
      again++;
      later.push(c);
    }
    buzz(know ? 12 : [6, 30, 6]);
    if (el && !reducedMotion()) {
      el.classList.add(know ? 'fly-r' : 'fly-l');
      setTimeout(render, 260);
    } else render();
  };
  function swipe(el, c) {
    let x0 = null;
    let dx = 0;
    let moved = false;
    el.addEventListener('pointerdown', (e) => {
      x0 = e.clientX;
      dx = 0;
      moved = false;
      el.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
    });
    el.addEventListener('pointermove', (e) => {
      if (x0 == null) return;
      dx = e.clientX - x0;
      if (Math.abs(dx) > 6) moved = true;
      el.style.transform = `translateX(${dx}px) rotate(${dx / 18}deg)`;
      el.style.setProperty('--know', Math.max(0, Math.min(1, dx / 100)));
      el.style.setProperty('--again', Math.max(0, Math.min(1, -dx / 100)));
    });
    const up = () => {
      if (x0 == null) return;
      x0 = null;
      el.style.transition = '';
      if (dx > 90) return answer(c, true, el);
      if (dx < -90) return answer(c, false, el);
      el.style.transform = '';
      el.style.setProperty('--know', 0);
      el.style.setProperty('--again', 0);
      if (!moved) el.classList.toggle('flipped');
    };
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }
  const btns = h(
    'div.fc-btns',
    h('button.fc-b.again', { type: 'button', onclick: () => queue[0] && answer(queue[0], false, stage.querySelector('.fc.top')) }, '← Повторить'),
    h('button.fc-b.flip', { type: 'button', onclick: () => stage.querySelector('.fc.top')?.classList.toggle('flipped'), 'aria-label': 'Перевернуть' }, '⟲'),
    h('button.fc-b.know', { type: 'button', onclick: () => queue[0] && answer(queue[0], true, stage.querySelector('.fc.top')) }, 'Знаю →'),
  );
  const onKey = (e) => {
    if (!stage.isConnected) return;
    if (e.key === 'ArrowRight' && queue[0]) answer(queue[0], true, stage.querySelector('.fc.top'));
    if (e.key === 'ArrowLeft' && queue[0]) answer(queue[0], false, stage.querySelector('.fc.top'));
    if (e.key === ' ') (e.preventDefault(), stage.querySelector('.fc.top')?.classList.toggle('flipped'));
  };
  document.addEventListener('keydown', onKey);
  onLeave(() => document.removeEventListener('keydown', onKey));
  render();
  return h('div.fc-wrap', counter, stage, btns, h('p.fc-hint', 'Свайп вправо: знаю. Влево: повторить через 10 минут.'));
}

const cardsOf = (d) => (d.flashcards || []).map((c, i) => ({ key: `${d.id}#${i}`, topicId: d.id, front: c.front, back: c.back, title: d.title }));

function topicCards(d) {
  const cards = shuffle(cardsOf(d));
  if (!cards.length) return h('p.muted', 'В этой теме нет карточек.');
  const box = h('div');
  const before = store.stage(d._meta);
  box.append(
    cardDeck(cards, {
      onAnswer: (c, know) => store.cardAnswer(c.key, c.topicId, know),
      onEmpty: ({ known, again }) => {
        box.innerHTML = '';
        box.append(h('div.quiz-end.ok', h('div.quiz-score', `${known}/${known + again}`), h('b', 'Карточки темы пройдены'), h('p', again ? `Карточки «повторить» вернутся в ежедневную стопку через 10 минут.` : 'Всё знаешь! Карточки вернутся через несколько дней.'), h('button.btn.primary', { type: 'button', onclick: () => go(`#/t/${d.id}?tab=learn`) }, 'К теме')));
        afterProgress(d.id, before);
      },
    }),
  );
  return box;
}

async function cardsPage() {
  page('cards', h('div.loading', 'Собираю стопку…'));
  const I = idx();
  const s = store.get();
  const now = Date.now();
  const all = I.subjects.flatMap((x) => x.topics);
  const read = all.filter((t) => store.topicRec(t.id).read);
  const dueTopics = new Set(Object.keys(s.cards).map((k) => k.split('#')[0]));
  const need = all.filter((t) => store.topicRec(t.id).read || dueTopics.has(t.id));
  const topics = await Promise.all(need.map((t) => loadTopic(t.id)));
  const pool = topics.flatMap(cardsOf);
  const due = pool.filter((c) => s.cards[c.key] && s.cards[c.key].due <= now).sort((a, b) => s.cards[a.key].due - s.cards[b.key].due);
  const fresh = pool.filter((c) => !s.cards[c.key]);
  const left = Math.max(0, store.DAILY_LIMIT - store.cardsToday());
  const deck = [...due, ...fresh].slice(0, left);
  const head = h('div.page-h', h('h1', 'Карточки ', script('на сегодня')), h('p.muted', `Не больше ${store.DAILY_LIMIT} в день. Сначала те, что пора повторить, потом новые из прочитанных тем.`));

  if (!read.length) return page('cards', head, h('div.empty', h('div.empty-ic', '🌱'), h('p', 'Карточки появятся, когда ты прочитаешь первую тему.'), h('a.btn.primary', { href: '#/garden' }, 'Открыть сад')));
  if (!deck.length) {
    const nextDue = Object.values(s.cards).map((c) => c.due).filter((x) => x > now).sort((a, b) => a - b)[0];
    return page('cards', head, h('div.empty', h('div.empty-ic', '🌿'), h('p', left ? 'Все карточки повторены. ' : 'Дневная стопка пройдена. '), nextDue ? h('p.muted', 'Следующее повторение: ' + whenText(nextDue)) : null, h('a.btn', { href: '#/' }, 'На главную')));
  }
  const box = h('div');
  box.append(
    cardDeck(deck, {
      limitNote: `${store.cardsToday()}/${store.DAILY_LIMIT} за сегодня`,
      onAnswer: (c, know) => {
        const before = store.stage(meta(c.topicId));
        store.cardAnswer(c.key, c.topicId, know);
        if (before === 'wilt') afterProgress(c.topicId, before);
      },
      onEmpty: ({ known, again }) => {
        box.innerHTML = '';
        box.append(h('div.quiz-end.ok', h('div.quiz-score', '🃏'), h('b', `Знаю: ${known} · повторить: ${again}`), h('p', again ? 'Карточки «повторить» вернутся через 10 минут: открой эту страницу чуть позже.' : 'Отличная работа! Возвращайся завтра.'), h('a.btn.primary', { href: '#/' }, 'На главную')));
        checkBadges();
      },
    }),
  );
  page('cards', head, box);
}

function whenText(t) {
  const m = Math.round((t - Date.now()) / 60000);
  if (m < 60) return `через ${m} ${plural(m, 'минуту', 'минуты', 'минут')}`;
  const hh = Math.round(m / 60);
  if (hh < 24) return `через ${hh} ${plural(hh, 'час', 'часа', 'часов')}`;
  const dd = Math.round(hh / 24);
  return `через ${dd} ${plural(dd, 'день', 'дня', 'дней')}`;
}

// ---------- режим экзамена ----------
function examStart() {
  const I = idx();
  const last = store.get().exams.slice(0, 5);
  page(
    'exam',
    h('div.page-h', h('h1', 'Пробный ', script('экзамен')), h('p.muted', '20 случайных вопросов из тестов предмета, 15 минут. По этике ещё один кейс: на экзамене он стоит 30 баллов.')),
    h(
      'div.exam-pick',
      I.subjects.map((sub) =>
        h('a.exam-choice', { href: '#/exam/' + sub.id }, h('span.exam-emoji', sub.emoji), h('div', h('b', sub.title), h('small', sub.id === 'ethics' ? '20 вопросов + кейс · 100 баллов' : '20 вопросов · 100 баллов')), h('span.arrow-btn', '↗')),
      ),
    ),
    last.length
      ? h('section', h('h2.sec-h', 'Прошлые ', script('попытки')), h('div.history', last.map((r) => h('div.hist-row', h('span', subject(r.subject)?.short || r.subject), h('span.muted', new Date(r.at).toLocaleDateString('ru-RU')), h('b', `${fmt(r.points, r.points % 1 ? 1 : 0)} / 100`)))))
      : null,
  );
}

async function examRun(subId) {
  const sub = subject(subId);
  if (!sub) return go('#/exam');
  page('exam', h('div.loading', 'Готовлю билет…'));
  const topics = await loadSubjectTopics(subId);
  const pool = topics.flatMap((d) => (d.quiz || []).map((q) => ({ ...q, topicId: d.id, topicTitle: d.title })));
  const qs = shuffle(pool).slice(0, 20);
  const cases = subId === 'ethics' ? topics.flatMap((d) => d.interactive.filter((t) => t.type === 'case').map((t) => ({ ...t, topicId: d.id, topicTitle: d.title }))) : [];
  const theCase = cases.length ? shuffle(cases)[0] : null;
  const perQ = theCase ? 70 / qs.length : 100 / qs.length;
  const answers = new Array(qs.length).fill(null);
  let caseAns = null;
  let k = 0;
  const total = qs.length + (theCase ? 1 : 0);
  const deadline = Date.now() + 15 * 60000;
  const timer = h('div.timer');
  const body = h('div.exam-body');
  const dots = h('div.exam-dots');
  let finished = false;

  const tick = () => {
    const left = Math.max(0, deadline - Date.now());
    const mm = Math.floor(left / 60000);
    const ss = Math.floor((left % 60000) / 1000);
    timer.textContent = `⏱ ${mm}:${String(ss).padStart(2, '0')}`;
    timer.classList.toggle('low', left < 120000);
    if (!left) finish(true);
  };
  const iv = setInterval(tick, 500);
  onLeave(() => clearInterval(iv));

  const drawDots = () => {
    dots.innerHTML = '';
    for (let j = 0; j < total; j++) {
      const ans = j < qs.length ? answers[j] !== null : caseAns !== null;
      dots.append(h('button' + (j === k ? '.cur' : '') + (ans ? '.ans' : '') + (j === qs.length ? '.case' : ''), { type: 'button', onclick: () => ((k = j), show()) }, j < qs.length ? j + 1 : 'К'));
    }
  };

  const show = () => {
    drawDots();
    body.innerHTML = '';
    if (k < qs.length) {
      const q = qs[k];
      body.append(
        h('div.quiz-q', h('small', `Вопрос ${k + 1} из ${qs.length} · ${fmt(perQ, perQ % 1 ? 1 : 0)} балла`), h('p', q.question)),
        h(
          'div.quiz-opts',
          q.options.map((o, i) =>
            h(
              'button.quiz-opt' + (answers[k] === i ? '.chosen' : ''),
              {
                type: 'button',
                onclick: () => {
                  answers[k] = i;
                  buzz(8);
                  k = Math.min(k + 1, total - 1);
                  show();
                },
              },
              o,
            ),
          ),
        ),
      );
    } else {
      const c = theCase;
      body.append(
        h('div.case-sit', h('div.case-label', 'Кейс · 30 баллов'), h('p', c.situation)),
        h('div.case-q', c.question),
        h(
          'div.case-opts',
          c.options.map((o, i) => h('button.case-opt' + (caseAns === i ? '.chosen' : ''), { type: 'button', onclick: () => ((caseAns = i), buzz(8), show()) }, o.text)),
        ),
      );
    }
    const answered = answers.filter((a) => a !== null).length + (caseAns !== null ? 1 : 0);
    body.append(
      h(
        'div.exam-nav',
        h('button.btn', { type: 'button', disabled: k === 0, onclick: () => (k--, show()) }, '←'),
        h('button.btn.primary', { type: 'button', onclick: () => (answered < total && !confirm(`Отвечено ${answered} из ${total}. Завершить?`) ? null : finish(false)) }, 'Завершить'),
        h('button.btn', { type: 'button', disabled: k === total - 1, onclick: () => (k++, show()) }, '→'),
      ),
    );
  };

  function finish(timeout) {
    if (finished) return;
    finished = true;
    clearInterval(iv);
    let pts = 0;
    const wrong = [];
    qs.forEach((q, j) => {
      if (answers[j] === q.answer) pts += perQ;
      else wrong.push(q);
    });
    const caseOk = theCase && caseAns !== null && theCase.options[caseAns].correct;
    if (caseOk) pts += 30;
    pts = Math.round(pts * 10) / 10;
    const byTopic = new Map();
    wrong.forEach((q) => byTopic.set(q.topicId, [...(byTopic.get(q.topicId) || []), q]));
    if (theCase && !caseOk) byTopic.set(theCase.topicId, byTopic.get(theCase.topicId) || []);
    const touched = [...new Set([...qs.map((q) => q.topicId), theCase?.topicId].filter(Boolean))];
    const wiltedBefore = touched.filter((t) => store.stage(meta(t)) === 'wilt');
    store.examResult({ subject: subId, at: Date.now(), points: pts, right: qs.length - wrong.length, of: qs.length, caseOk: theCase ? !!caseOk : null, topics: touched });
    const grade = pts >= 85 ? 'Отлично' : pts >= 70 ? 'Хорошо' : pts >= 50 ? 'Удовлетворительно' : 'Нужно ещё потренироваться';
    page(
      'exam',
      h('div.page-h', h('h1', 'Итог ', script('экзамена')), timeout ? h('p.muted', 'Время вышло, засчитаны данные ответы.') : null),
      h('div.exam-result', h('div.quiz-score', `${fmt(pts, pts % 1 ? 1 : 0)}`), h('small', 'баллов из 100'), h('b', grade), h('p', `Вопросы: ${qs.length - wrong.length} из ${qs.length}` + (theCase ? ` · кейс: ${caseOk ? 'верно, +30' : 'неверно'}` : ''))),
      byTopic.size
        ? h(
            'section',
            h('h2.sec-h', 'Где были ', script('ошибки')),
            h(
              'div.err-list',
              [...byTopic.entries()].map(([tid, list]) =>
                h(
                  'div.err-topic',
                  h('div.err-h', h('b', meta(tid)?.title || tid), h('a.mini-link', { href: `#/t/${tid}` }, 'повторить →')),
                  list.map((q) => h('details.err-q', h('summary', q.question), h('p', h('b', 'Верно: '), q.options[q.answer]), q.explanation ? h('p.muted', q.explanation) : null)),
                  theCase && tid === theCase.topicId && !caseOk ? h('details.err-q', h('summary', 'Кейс: ' + theCase.title), h('p', h('b', 'Верно: '), theCase.options.find((o) => o.correct)?.text), h('p.muted', theCase.options.find((o) => o.correct)?.feedback || '')) : null,
                ),
              ),
            ),
          )
        : h('p.center', 'Ни одной ошибки! 🌸'),
      h('div.result-btns', h('a.btn', { href: '#/exam' }, 'Ещё попытка'), h('a.btn.primary', { href: '#/' }, 'На главную')),
    );
    if (pts >= 85) confetti(document.querySelector('.exam-result'));
    wiltedBefore.forEach((t) => afterProgress(t, 'wilt'));
    checkBadges();
  }

  page('focus', h('div.exam-top-bar', h('b', sub.short), timer), dots, body);
  tick();
  show();
}

// ---------- ещё: значки и настройки ----------
function morePage() {
  const s = store.get();
  const st = store.streak();
  const I = idx();
  const badges = h(
    'div.badges',
    BADGES.map((b) => {
      const at = s.badges[b.id];
      return h('div.badge' + (at ? '.got' : ''), h('div.badge-medal', b.icon), h('b', b.name), h('small', b.desc), at ? h('span.badge-at', new Date(at).toLocaleDateString('ru-RU')) : h('span.badge-at', 'ещё впереди'));
    }),
  );
  const fileIn = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  fileIn.addEventListener('change', async () => {
    const f = fileIn.files[0];
    if (!f) return;
    try {
      store.importJSON(await f.text());
      toast('Прогресс загружен 🌸', 'ok');
      morePage();
    } catch (e) {
      toast('Не получилось: ' + e.message, 'bad');
    }
  });
  const exportBtn = () => {
    const blob = new Blob([store.exportJSON()], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `sad-sessii-${store.dayKey()}.json` });
    document.body.append(a);
    a.click();
    a.remove();
    toast('Файл прогресса сохранён', 'ok');
  };
  page(
    'more',
    h('div.page-h', h('h1', 'Значки ', script('и настройки'))),
    h('div.streak-card', h('span.big-flame' + (st.activeToday ? '.lit' : ''), '🔥'), h('div', h('b', `Серия: ${st.count} ${plural(st.count, 'день', 'дня', 'дней')}`), h('small', st.frozeThisWeek ? '❄️ Заморозка этой недели уже спасла серию' : '❄️ Один пропуск в неделю прощается'))),
    badges,
    h(
      'section.settings',
      h('h2.sec-h', 'Даты ', script('экзаменов')),
      I.subjects.map((sub) =>
        h(
          'label.set-row',
          h('span', sub.emoji + ' ' + sub.short),
          h('input.date', {
            type: 'date',
            value: s.settings.examDates[sub.id] || '',
            min: '2026-12-01',
            onchange: (e) => {
              store.setExamDate(sub.id, e.target.value);
              toast('Дата сохранена', 'ok');
            },
          }),
        ),
      ),
      h('h2.sec-h', 'Ощущения'),
      h(
        'label.set-row.switch',
        h('span', '🔈 Звук', h('small', 'Короткие звуки при ответах')),
        h('input', { type: 'checkbox', role: 'switch', checked: !!s.settings.sound, onchange: (e) => (store.setSetting('sound', e.target.checked), e.target.checked && sound('ok')) }),
      ),
      h('p.muted.small', 'Вибрация работает на телефонах с Android. Если в системе включено «уменьшить движение», анимации выключаются сами.'),
      h('h2.sec-h', 'Прогресс ', script('в файле')),
      h('p.muted.small', 'Прогресс хранится в этом браузере. Сохрани файл, чтобы перенести его на новый телефон.'),
      h('div.result-btns', h('button.btn.primary', { type: 'button', onclick: exportBtn }, '⬇ Экспорт'), h('button.btn', { type: 'button', onclick: () => fileIn.click() }, '⬆ Импорт'), fileIn),
      h('button.btn.danger', { type: 'button', onclick: () => confirm('Стереть весь прогресс? Сад станет семечками.') && (store.resetAll(), toast('Прогресс сброшен'), morePage()) }, 'Сбросить прогресс'),
    ),
  );
}

// ---------- роутер ----------
function go(hash) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

async function route() {
  cleanups.forEach((f) => f());
  cleanups = [];
  document.querySelectorAll('.ghost, .modal.zoom').forEach((n) => n.remove());
  const raw = location.hash.slice(1) || '/';
  const [path, qs] = raw.split('?');
  const q = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  const prevPath = route.last;
  route.last = path;
  try {
    if (!parts.length) await home();
    else if (parts[0] === 'garden') garden(parts[1] || route.lastSubject || idx().subjects[0].id), parts[1] && (route.lastSubject = parts[1]);
    else if (parts[0] === 't' && parts[2] === 'task') await taskPage(parts[1], Number(parts[3]) || 0);
    else if (parts[0] === 't') await topicPage(parts[1], q), (route.lastSubject = meta(parts[1])?.subject);
    else if (parts[0] === 'cards') await cardsPage();
    else if (parts[0] === 'exam' && parts[1]) await examRun(parts[1]);
    else if (parts[0] === 'exam') examStart();
    else if (parts[0] === 'more') morePage();
    else await home();
  } catch (e) {
    console.error(e);
    page('home', h('div.empty', h('div.empty-ic', '🥀'), h('p', 'Что-то пошло не так: ' + e.message), h('a.btn', { href: '#/' }, 'На главную')));
  }
  if (prevPath !== path) window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
store.onChange(() => {
  const pill = document.querySelector('.topbar');
  if (pill) pill.replaceWith(topbar());
});

(async () => {
  try {
    await loadIndex();
  } catch (e) {
    app.innerHTML = '';
    app.append(h('div.empty', h('div.empty-ic', '🥀'), h('p', e.message)));
    return;
  }
  checkBadges();
  route();
})();

// для автотестов
window.__sad = { store, loadTopic, idx };
