// Смоук-тест: открывает каждое задание каждой темы на «телефоне» и проверяет формулы симуляторов.
// Запуск: node tests/smoke.mjs  (сервер не нужен: файлы отдаются прямо с диска)
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, dirname, normalize } from 'node:path';
import { existsSync } from 'node:fs';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE || 'http://sad.test/';
const browser = await chromium.launch();
const context = await browser.newContext({ ...devices['iPhone 13'] });
if (!process.env.BASE) {
  await context.route('http://sad.test/**', (route) => {
    let p = decodeURIComponent(new URL(route.request().url()).pathname);
    if (p.endsWith('/')) p += 'index.html';
    const file = normalize(join(ROOT, p));
    if (!file.startsWith(ROOT) || !existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    return route.fulfill({ path: file });
  });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, body: '' }));
}
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
await page.goto(BASE);
await page.waitForSelector('.hero');
const index = await page.evaluate(() => fetch('content/index.json').then((r) => r.json()));

let n = 0;
const bad = [];
for (const sub of index.subjects) {
  for (const t of sub.topics) {
    for (let i = 0; i < t.tasks.length; i++) {
      await page.evaluate((h) => (location.hash = h), `#/t/${t.id}/task/${i}`);
      await page.waitForSelector('.task-body', { timeout: 5000 });
      const ok = await page.evaluate(() => {
        const b = document.querySelector('.task-body');
        return !!b && b.children.length > 0 && !b.querySelector('.note');
      });
      if (!ok) bad.push(`${t.id}#${i}`);
      n++;
    }
    await page.evaluate((h) => (location.hash = h), `#/t/${t.id}`);
    await page.waitForSelector('.block');
  }
}

// Формулы симуляторов сверяются с ТЗ
const f = await page.evaluate(async () => {
  const { F } = await import('./assets/js/sims.js');
  const r = {};
  r.wacc = F.wacc({ equity_share: 60, cost_equity: 20, cost_debt: 16, tax: 25 });
  r.dupont = F.dupont({ margin: 10, turnover: 2, leverage: 2 });
  r.cycle = F.cash_cycle({ inventory_days: 30, receivable_days: 20, payable_days: 15 });
  r.gap = F.cash_gap({ start_cash: 100, salary_day: 5, client_day: 15 });
  r.be = F.breakeven({ price: 100, var_cost: 40, fixed_cost: 12000, volume: 300 });
  r.div = [0, 1, 2, 3].map((who) => F.div_tax({ amount: 3e6, who }));
  r.altman = F.altman({ x1: 0.1, x2: 0.05, x3: 0.04, x4: 0.5, x5: 0.9 });
  r.npv = F.npv({ invest: 100, flows: [30, 40, 50, 30], rate: 10 });
  r.irr = F.irr({ invest: 100, flows: [30, 40, 50, 30] });
  r.npvAtIrr = F.npv({ invest: 100, flows: [30, 40, 50, 30], rate: r.irr });
  r.mk = F.markowitz({ w: 50, corr: 0 });
  r.mk1 = F.markowitz({ w: 60, corr: -1 });
  return r;
});
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;
const npvExp = 30 / 1.1 + 40 / 1.21 + 50 / 1.331 + 30 / 1.4641 - 100;
const checks = {
  wacc: near(f.wacc, 0.6 * 20 + 0.4 * 16 * 0.75),
  dupont: near(f.dupont, 40),
  cash_cycle: f.cycle.op === 50 && f.cycle.fin === 35,
  cash_gap: f.gap[4] === -200 && f.gap[14] === 200 && f.gap.length === 30,
  breakeven: near(f.be.bep, 200) && near(f.be.profit, 6000),
  div_tax: near(f.div[0], 0.13 * 2.4e6 + 0.15 * 0.6e6) && f.div[1] === 0 && near(f.div[2], 390000) && near(f.div[3], 450000),
  altman: near(f.altman, 1.2 * 0.1 + 1.4 * 0.05 + 3.3 * 0.04 + 0.6 * 0.5 + 0.9),
  npv: near(f.npv, npvExp),
  irr: near(f.npvAtIrr, 0, 1e-6),
  markowitz: near(f.mk.ret, 12) && near(f.mk.risk, Math.sqrt(325)) && near(f.mk1.risk, 0, 1e-9),
};
console.log('заданий открыто:', n, '· с проблемами:', bad.length, bad.slice(0, 10));
console.log('формулы:', checks, 'IRR =', f.irr.toFixed(2));
console.log('ошибки страницы:', errors.length, [...new Set(errors)].slice(0, 10));
await browser.close();
if (bad.length || errors.length || Object.values(checks).some((x) => !x)) process.exit(1);
