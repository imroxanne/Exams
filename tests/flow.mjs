// Сценарий «как пальцем»: решает задания перетаскиванием и тапами, проходит тест,
// листает карточки и проверяет, что сад, серия и значки переживают перезагрузку.
// Запуск: node tests/flow.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, dirname, normalize } from 'node:path';
import { existsSync } from 'node:fs';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'], reducedMotion: 'reduce' });
await context.route('http://sad.test/**', (route) => {
  let p = decodeURIComponent(new URL(route.request().url()).pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(ROOT, p));
  if (!file.startsWith(ROOT) || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
  return route.fulfill({ path: file });
});
await context.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '' }));
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const fails = [];
const check = (name, ok) => (ok ? console.log('✓', name) : (console.log('✗', name), fails.push(name)));

await page.goto('http://sad.test/');
await page.waitForSelector('.hero');
const go = async (hash) => {
  await page.evaluate((x) => (location.hash = x), hash);
  await page.waitForTimeout(250);
};
const topic = (id) => page.evaluate((x) => window.__sad.loadTopic(x).then((d) => JSON.parse(JSON.stringify(d))), id);
const center = async (loc) => {
  const b = await loc.boundingBox();
  return [b.x + b.width / 2, b.y + b.height / 2];
};
async function drag(from, to) {
  await from.scrollIntoViewIfNeeded();
  const [x1, y1] = await center(from);
  const [x2, y2] = await center(to);
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  for (let k = 1; k <= 8; k++) await page.mouse.move(x1 + ((x2 - x1) * k) / 8, y1 + ((y2 - y1) * k) / 8);
  await page.mouse.up();
  await page.waitForTimeout(260);
}
const resultShown = () => page.locator('.result.in').count();

// ---- тема этики 34: sort + matrix_build (с центром) + case ... решаем всё
const id = 'ethics-34';
const d = await topic(id);
await go(`#/t/${id}`);
await page.click('.read-btn');
await page.waitForTimeout(300);
check('прочитано → росток', (await page.evaluate((x) => window.__sad.store.stage(window.__sad.idx().byId[x]), id)) === 'sprout');

for (let i = 0; i < d.interactive.length; i++) {
  const t = d.interactive[i];
  await go(`#/t/${id}/task/${i}`);
  await page.waitForSelector('.task-body');
  if (t.type === 'sort' || t.type === 'matrix_place') {
    const zones = page.locator(t.type === 'sort' ? '.bucket' : '.mcell');
    // одна ошибка специально
    let first = true;
    for (let n = 0; n < t.items.length; n++) {
      const text = (await page.locator('.drag-card.top').innerText()).trim();
      const it = t.items.find((x) => x.text.trim() === text);
      const right = t.type === 'sort' ? it.bucket : it.cell;
      if (first) {
        await drag(page.locator('.drag-card.top'), zones.nth((right + 1) % (await zones.count())));
        first = false;
        check('ошибка: карточка вернулась в колоду', (await page.locator('.drag-card.top').innerText()).trim() === text);
      }
      await drag(page.locator('.drag-card.top'), zones.nth(right));
    }
  } else if (t.type === 'match') {
    for (const p of t.pairs) {
      await page.locator('.mcol.left .mtile:not(.gone)', { hasText: p.a }).first().click();
      await page.locator('.mcol.right .mtile:not(.gone)', { hasText: p.b }).first().click();
      await page.waitForTimeout(450);
    }
  } else if (t.type === 'order') {
    for (let k = 0; k < t.items.length; k++) {
      const items = page.locator('.ord-item');
      const target = items.nth(k);
      const src = page.locator(`.ord-item[data-i="${k}"]`);
      if ((await src.getAttribute('data-i')) !== (await target.getAttribute('data-i'))) await drag(src, target);
    }
    await page.click('button:has-text("Проверить")');
    if (!(await resultShown())) {
      // запасной путь: клавиатура
      console.log('  (order: перетаскивание не дало верный порядок с первого раза)');
    }
  } else if (t.type === 'matrix_build') {
    const labels = [...t.cells.map((c, j) => ({ ...c, j })), ...(t.center ? [{ ...t.center, j: 4 }] : [])];
    for (const l of labels) {
      await page.locator('.drag-chip', { hasText: l.t }).first().click();
      await page.locator(l.j === 4 ? '.mcenter' : '.mcell').nth(l.j === 4 ? 0 : l.j).click();
      await page.waitForTimeout(150);
    }
  } else if (t.type === 'case') {
    const wrong = t.options.find((o) => !o.correct);
    if (wrong) await page.locator('.case-opt', { hasText: wrong.text }).click();
    check('кейс: неверный вариант показывает подсказку', (await page.locator('.case-fb.no').count()) === 1);
    await page.locator('.case-opt', { hasText: t.options.find((o) => o.correct).text }).click();
  } else if (t.type === 'sim') {
    const r = page.locator('input.range').first();
    await r.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.click('text=Поиграла');
  }
  await page.waitForTimeout(300);
  check(`задание ${i + 1} (${t.type}) решено`, (await resultShown()) > 0);
}
check('все задания → бутон', (await page.evaluate((x) => window.__sad.store.stage(window.__sad.idx().byId[x]), id)) === 'bud');

// ---- «расставь по порядку» перетаскиванием (финансы, тема 1)
{
  const f1 = await topic('finance-1');
  const oi = f1.interactive.findIndex((t) => t.type === 'order');
  await go(`#/t/finance-1/task/${oi}`);
  await page.waitForSelector('.ord-item');
  const n = f1.interactive[oi].items.length;
  for (let k = 0; k < n; k++) {
    const src = page.locator(`.ord-item[data-i="${k}"]`);
    const idxNow = await src.evaluate((el) => [...el.parentNode.children].indexOf(el));
    if (idxNow !== k) {
      // тянем выше верхней половины целевого места
      await src.scrollIntoViewIfNeeded();
      const [x1, y1] = await center(src);
      const tb = await page.locator('.ord-item').nth(k).boundingBox();
      const y2 = tb.y + 6;
      await page.mouse.move(x1, y1);
      await page.mouse.down();
      for (let j = 1; j <= 10; j++) await page.mouse.move(x1, y1 + ((y2 - y1) * j) / 10);
      await page.mouse.up();
      await page.waitForTimeout(300);
    }
  }
  console.log('  порядок:', await page.evaluate(() => [...document.querySelectorAll('.ord-list .ord-item')].map((e) => e.dataset.i).join(',')));
  await page.click('button:has-text("Проверить")');
  await page.waitForTimeout(300);
  check('порядок собран перетаскиванием', (await resultShown()) > 0);
}

// ---- тест темы
await go(`#/t/${id}?tab=quiz`);
for (let k = 0; k < d.quiz.length; k++) {
  const q = (await page.locator('.quiz-q p').innerText()).trim();
  const qq = d.quiz.find((x) => x.question.trim() === q);
  await page.locator('.quiz-opt', { hasText: qq.options[qq.answer] }).first().click();
  await page.locator('.quiz .btn.primary').click();
}
await page.waitForTimeout(400);
check('тест 100 % → цветок', (await page.evaluate((x) => window.__sad.store.stage(window.__sad.idx().byId[x]), id)) === 'flower');
check('значок «Первый цветок»', await page.evaluate(() => !!window.__sad.store.get().badges.first_flower));

// ---- карточки: свайп
await page.waitForTimeout(800);
while (await page.locator('.modal').count()) await page.locator('.modal').first().evaluate((m) => m.remove());
await go('#/cards');
await page.waitForSelector('.fc.top');
const before = await page.evaluate(() => window.__sad.store.cardsToday());
const card = page.locator('.fc.top');
const [cx, cy] = await center(card);
await page.mouse.move(cx, cy);
await page.mouse.down();
for (let k = 1; k <= 6; k++) await page.mouse.move(cx + k * 30, cy);
await page.mouse.up();
await page.waitForTimeout(300);
await page.click('.fc-b.again');
await page.waitForTimeout(300);
const after = await page.evaluate(() => window.__sad.store.cardsToday());
check(`свайп вправо и «повторить» засчитаны (${before}→${after})`, after === before + 2);
const again = await page.evaluate(() => Object.values(window.__sad.store.get().cards).find((c) => c.lvl === 0));
check('«повторить» вернётся через ~10 минут', again && Math.abs(again.due - Date.now() - 600000) < 5000);

// ---- серия и перезагрузка
await page.goto('http://sad.test/#/');
await page.reload();
await page.waitForSelector('.hero');
const st = await page.evaluate((x) => ({ stage: window.__sad.store.stage(window.__sad.idx().byId[x]), streak: window.__sad.store.streak().count }), id);
check('после перезагрузки цветок на месте', st.stage === 'flower');
check('серия = 1 день', st.streak === 1);

// ---- заморозка серии и увядание: подделываем даты
const res = await page.evaluate((x) => {
  const s = window.__sad.store;
  const g = s.get();
  const day = (n) => s.dayKey(Date.now() - n * 86400000);
  g.days = { [day(0)]: 1, [day(1)]: 1, [day(3)]: 1, [day(4)]: 1, [day(5)]: 1, [day(6)]: 1, [day(7)]: 1 };
  const streak = s.streak().count; // день 2 пропущен: заморозка → 7 активных дней подряд
  g.days[day(10)] = 1; g.days[day(9)] = 1; // второй пропуск (день 8) в ту же неделю не прощается
  const streak2 = s.streak().count;
  g.topics[x].review = Date.now() - 8 * 86400000;
  g.topics[x].quizAt = g.topics[x].review;
  const wilt = s.stage(window.__sad.idx().byId[x]);
  return { streak, streak2, wilt };
}, id);
check('заморозка прощает 1 пропуск', res.streak === 7);
check('второй пропуск за неделю не прощается', res.streak2 === 7);
check('без повторения 8 дней → вянет', res.wilt === 'wilt');

// ---- экзамен: запускается, есть таймер и кейс
await go('#/exam/ethics');
await page.waitForSelector('.timer');
check('экзамен этики: 20 вопросов + кейс', (await page.locator('.exam-dots button').count()) === 21);
page.on('dialog', (dl) => dl.accept());
await page.click('text=Завершить');
await page.waitForSelector('.exam-result');
check('итог экзамена в баллах', (await page.locator('.exam-result').innerText()).includes('баллов'));

// ---- экспорт/импорт
const exported = await page.evaluate(() => window.__sad.store.exportJSON());
await page.evaluate(() => window.__sad.store.resetAll());
await page.evaluate((t) => window.__sad.store.importJSON(t), exported);
check('импорт восстанавливает прогресс', await page.evaluate(() => !!window.__sad.store.get().badges.first_flower));

console.log('ошибки страницы:', errors);
await browser.close();
if (fails.length || errors.length) process.exit(1);
