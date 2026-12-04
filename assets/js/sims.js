// Девять финансовых симуляторов: ползунки сверху, картинка посередине, итог крупной цифрой.
// Формулы только здесь; пользователю показываются слова из explain.
import { h, s, fmt, buzz } from './ui.js';

const GOOD = '#7C9A72';
const WARN = '#D9A441';
const BAD = '#8E2C48';
const POWDER = '#E7A9B8';
const INK = '#4a2a33';
const MUTED = '#b59aa2';
const STATUS = { good: GOOD, warn: WARN, bad: BAD };

// ---------- формулы (чистые функции, проверяются тестом) ----------
export const F = {
  wacc: ({ equity_share, cost_equity, cost_debt, tax }) => {
    const e = equity_share / 100;
    return e * cost_equity + (1 - e) * cost_debt * (1 - tax / 100);
  },
  dupont: ({ margin, turnover, leverage }) => margin * turnover * leverage, // в %
  cash_cycle: ({ inventory_days, receivable_days, payable_days }) => {
    const op = inventory_days + receivable_days;
    return { op, fin: op - payable_days };
  },
  cash_gap: ({ start_cash, salary_day = 5, client_day }, days = 30) => {
    const out = [];
    let b = start_cash;
    for (let d = 1; d <= days; d++) {
      if (d === salary_day) b -= 300;
      if (d === client_day) b += 400;
      out.push(b);
    }
    return out;
  },
  breakeven: ({ price, var_cost, fixed_cost, volume }) => {
    const m = price - var_cost;
    return { bep: m > 0 ? fixed_cost / m : Infinity, profit: volume * m - fixed_cost };
  },
  div_tax: ({ amount, who }) => {
    if (who === 0) return 0.13 * Math.min(amount, 2.4e6) + 0.15 * Math.max(0, amount - 2.4e6);
    if (who === 1) return 0;
    if (who === 2) return 0.13 * amount;
    return 0.15 * amount;
  },
  altman: ({ x1, x2, x3, x4, x5 }) => 1.2 * x1 + 1.4 * x2 + 3.3 * x3 + 0.6 * x4 + 1.0 * x5,
  npv: ({ invest, flows, rate }) => flows.reduce((sum, cf, i) => sum + cf / Math.pow(1 + rate / 100, i + 1), 0) - invest,
  irr: ({ invest, flows }) => {
    const f = (r) => F.npv({ invest, flows, rate: r });
    let lo = -99;
    let hi = 1000;
    if (f(lo) * f(hi) > 0) return null;
    for (let k = 0; k < 200; k++) {
      const mid = (lo + hi) / 2;
      if (f(lo) * f(mid) <= 0) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  },
  markowitz: ({ w, r1 = 10, s1 = 20, r2 = 14, s2 = 30, corr }) => {
    const a = w / 100;
    const b = 1 - a;
    return {
      ret: a * r1 + b * r2,
      risk: Math.sqrt(a * a * s1 * s1 + b * b * s2 * s2 + 2 * a * b * corr * s1 * s2),
    };
  },
};

const decimals = (step) => (step == null ? 0 : String(step).includes('.') ? String(step).split('.')[1].length : 0);

// ---------- общий каркас ----------
export function renderSim(task, ctx) {
  const params = task.params || {};
  const v = {};
  for (const [k, p] of Object.entries(params)) v[k] = Array.isArray(p.value) ? p.value.slice() : p.value;
  const impl = SIMS[task.sim];
  let touched = 0;
  const controls = h('div.sim-controls');
  const fixedRow = h('div.sim-fixed');
  const svg = s('svg', { viewBox: '0 0 320 200', class: 'sim-svg', role: 'img' });
  const big = h('div.sim-big');
  const cap = h('div.sim-cap');
  const extra = h('div.sim-extra');
  const result = h('div.sim-result', big, cap);
  const sliders = {};

  const update = (fromUser) => {
    if (fromUser) touched++;
    if (!impl) return;
    const r = impl.calc(v, params);
    big.textContent = r.big;
    cap.textContent = r.cap || '';
    result.style.setProperty('--st', STATUS[r.status]);
    result.dataset.status = r.status;
    svg.innerHTML = '';
    impl.draw(svg, v, r, params);
    svg.setAttribute('aria-label', `${r.big}. ${r.cap || ''}`);
    impl.after?.(extra, v, r);
    if (touched >= 2) doneBtn.disabled = false;
  };

  for (const [k, p] of Object.entries(params)) {
    if (p.fixed) {
      fixedRow.append(h('span.fixed-chip', fixedLabel(p)));
      continue;
    }
    if (p.options) {
      const seg = h('div.seg');
      p.options.forEach((o, i) => {
        const b = h('button.seg-b' + (i === v[k] ? '.on' : ''), { type: 'button' }, o);
        b.addEventListener('click', () => {
          v[k] = i;
          seg.querySelectorAll('.seg-b').forEach((x, j) => x.classList.toggle('on', j === i));
          buzz(5);
          update(true);
        });
        seg.append(b);
      });
      controls.append(h('div.ctl', h('label.ctl-l', p.label), seg));
      continue;
    }
    if (Array.isArray(p.value)) {
      const row = h('div.num-row');
      p.value.forEach((_, i) => {
        const inp = h('input.num', { type: 'number', inputmode: 'decimal', value: v[k][i], 'aria-label': `${p.label}, год ${i + 1}` });
        const step = (d) => {
          v[k][i] = Math.max(0, (Number(v[k][i]) || 0) + d);
          inp.value = v[k][i];
          buzz(4);
          update(true);
        };
        inp.addEventListener('input', () => {
          v[k][i] = Number(inp.value) || 0;
          update(true);
        });
        row.append(
          h('div.num-cell', h('small', `${i + 1}-й год`), h('div.num-box', h('button.num-b', { type: 'button', onclick: () => step(-5), 'aria-label': 'меньше' }, '−'), inp, h('button.num-b', { type: 'button', onclick: () => step(5), 'aria-label': 'больше' }, '+'))),
        );
      });
      controls.append(h('div.ctl', h('label.ctl-l', p.label), row));
      continue;
    }
    const dec = decimals(p.step);
    const out = h('output.ctl-v');
    const show = () => (out.textContent = `${fmt(v[k], dec)}${p.unit ? ' ' + p.unit : ''}`);
    const inp = h('input.range', { type: 'range', min: p.min, max: p.max, step: p.step ?? 1, value: p.value, 'aria-label': p.label });
    const paint = () => inp.style.setProperty('--p', ((v[k] - p.min) / (p.max - p.min)) * 100 + '%');
    inp.addEventListener('input', () => {
      v[k] = Number(inp.value);
      show();
      paint();
      update(true);
    });
    inp.addEventListener('change', () => buzz(4));
    sliders[k] = { set: (x) => ((v[k] = x), (inp.value = x), show(), paint()), show: (text) => (out.textContent = text) };
    show();
    paint();
    controls.append(h('div.ctl', h('div.ctl-top', h('label.ctl-l', p.label), out), inp));
  }

  const doneBtn = h('button.btn.primary.wide', { type: 'button', disabled: true }, 'Поиграла, всё понятно');
  doneBtn.addEventListener('click', () => {
    doneBtn.remove();
    ctx.done({ text: 'Песочница пройдена', sandbox: true });
  });

  const slot = h('div.sim-slot');
  const env = { v, sliders, update, extra, slot };
  impl?.init?.(env);
  update(false);
  return h(
    'div.task-sim',
    controls,
    fixedRow.childNodes.length ? fixedRow : null,
    h('div.sim-stage', impl ? svg : h('p.note', 'Для этого симулятора пока нет картинки.')),
    impl ? result : null,
    slot,
    extra,
    task.explain ? h('div.sim-explain', h('span', '💡'), h('p', task.explain)) : null,
    doneBtn,
  );
}

// ---------- svg-помощники ----------
const text = (x, y, t, a = {}) => s('text', { x, y, 'font-size': 11, fill: INK, 'font-family': 'inherit', ...a }, t);
const rect = (x, y, w, hh, a = {}) => s('rect', { x, y, width: Math.max(0, w), height: Math.max(0, hh), rx: 6, ...a });
const line = (x1, y1, x2, y2, a = {}) => s('line', { x1, y1, x2, y2, stroke: INK, 'stroke-width': 1, ...a });
const path = (d, a = {}) => s('path', { d, fill: 'none', ...a });
const pct = (x, d = 1) => `${fmt(x, d)} %`;
const rub = (x) => `${fmt(Math.round(x))} ₽`;

// ---------- реализации ----------
const SIMS = {
  wacc: {
    calc(v) {
      const w = F.wacc(v);
      const debt = 100 - v.equity_share;
      const status = debt > 70 ? 'warn' : w < 12 ? 'good' : w < 18 ? 'warn' : 'bad';
      return {
        big: `WACC ${pct(w)}`,
        cap: debt > 70 ? 'Дёшево, но долга очень много: риск банкротства растёт' : w < 12 ? 'Деньги компании обходятся недорого' : w < 18 ? 'Средняя цена денег' : 'Дорогие деньги: проекты должны приносить больше',
        status,
        w,
      };
    },
    draw(svg, v, r) {
      const base = 170;
      const k = 3.4; // px на 1 %
      const e = v.equity_share / 100;
      const x0 = 30;
      const W = 260;
      const we = Math.max(e * W, e > 0 ? 6 : 0);
      const wd = Math.max((1 - e) * W, e < 1 ? 6 : 0);
      const debtAfter = v.cost_debt * (1 - v.tax / 100);
      svg.append(line(20, base, 300, base, { stroke: MUTED }));
      if (we) {
        svg.append(rect(x0, base - v.cost_equity * k, we - 3, v.cost_equity * k, { fill: POWDER }));
        if (we > 40) svg.append(text(x0 + we / 2, base + 14, `свои ${v.equity_share} %`, { 'text-anchor': 'middle' }));
        svg.append(text(x0 + we / 2, base - v.cost_equity * k - 5, pct(v.cost_equity, 0), { 'text-anchor': 'middle', 'font-weight': 700 }));
      }
      if (wd) {
        const xd = x0 + we;
        svg.append(rect(xd, base - v.cost_debt * k, wd - 3, v.cost_debt * k, { fill: 'none', stroke: GOOD, 'stroke-dasharray': '4 3' }));
        svg.append(rect(xd, base - debtAfter * k, wd - 3, debtAfter * k, { fill: GOOD, opacity: 0.85 }));
        if (wd > 40) svg.append(text(xd + wd / 2, base + 14, `долг ${100 - v.equity_share} %`, { 'text-anchor': 'middle' }));
        if (wd > 60) svg.append(text(xd + wd / 2, base - debtAfter * k + 14, pct(debtAfter), { 'text-anchor': 'middle', fill: '#fff', 'font-weight': 700 }));
        if (wd > 90) svg.append(text(xd + wd / 2, base - v.cost_debt * k - 4, `${pct(v.cost_debt, 0)} до налога`, { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED }));
      }
      const y = base - r.w * k;
      svg.append(line(18, y, 302, y, { stroke: STATUS[r.status], 'stroke-width': 2.5, 'stroke-dasharray': '7 4' }));
      svg.append(path(`M302 ${y} l-8 -5 v10 z`, { fill: STATUS[r.status] }));
      svg.append(rect(214, y - 22, 86, 18, { fill: '#fff', stroke: STATUS[r.status] }));
      svg.append(text(257, y - 9, `средняя ${pct(r.w)}`, { 'text-anchor': 'middle', 'font-weight': 700, fill: STATUS[r.status] }));
    },
  },

  dupont: {
    calc(v) {
      const roe = F.dupont(v);
      const near = Math.abs(roe - 40) <= 1;
      const status = near ? 'good' : roe >= 20 ? 'warn' : 'bad';
      return { big: `ROE ${pct(roe)}`, cap: near ? 'Цель 40 % достигнута!' : roe > 40 ? 'Выше цели. Попробуй попасть ровно в 40 %' : 'Двигай три ручки, чтобы получить 40 %', status, roe, near };
    },
    draw(svg, v, r, params) {
      const knobs = [
        ['margin', 'наценка', `${fmt(v.margin)} %`],
        ['turnover', 'скорость', `×${fmt(v.turnover, 1)}`],
        ['leverage', 'рычаг', `×${fmt(v.leverage, 1)}`],
      ];
      knobs.forEach(([k, name, val], i) => {
        const cx = 55 + i * 105;
        const cy = 62;
        const p = params[k];
        const f = (v[k] - p.min) / (p.max - p.min);
        const R = 34;
        const a0 = Math.PI * 0.75;
        const a1 = a0 + f * Math.PI * 1.5;
        const arc = (a) => `${cx + R * Math.cos(a)} ${cy + R * Math.sin(a)}`;
        svg.append(path(`M${arc(a0)} A${R} ${R} 0 1 1 ${arc(a0 + Math.PI * 1.5 - 0.001)}`, { stroke: '#f0dfe3', 'stroke-width': 9, 'stroke-linecap': 'round' }));
        if (f > 0.001) svg.append(path(`M${arc(a0)} A${R} ${R} 0 ${f * 1.5 > 1 ? 1 : 0} 1 ${arc(a1)}`, { stroke: [POWDER, WARN, GOOD][i], 'stroke-width': 9, 'stroke-linecap': 'round' }));
        svg.append(s('circle', { cx: cx + (R - 15) * Math.cos(a1), cy: cy + (R - 15) * Math.sin(a1), r: 4, fill: INK }));
        svg.append(text(cx, cy + 4, val, { 'text-anchor': 'middle', 'font-weight': 700, 'font-size': 13 }));
        svg.append(text(cx, cy + 50, name, { 'text-anchor': 'middle', fill: MUTED }));
        if (i < 2) svg.append(text(cx + 52, cy + 6, '×', { 'text-anchor': 'middle', 'font-size': 18, fill: MUTED }));
      });
      // шкала ROE
      const x0 = 20;
      const W = 280;
      const max = 100;
      const y = 150;
      const X = (q) => x0 + (Math.min(q, max) / max) * W;
      svg.append(rect(x0, y, W, 12, { fill: '#f4e6ea', rx: 6 }));
      svg.append(rect(x0, y, X(r.roe) - x0, 12, { fill: STATUS[r.status], rx: 6 }));
      svg.append(line(X(40), y - 8, X(40), y + 20, { stroke: BAD, 'stroke-width': 2 }));
      svg.append(text(X(40), y - 11, '🚩 40 %', { 'text-anchor': 'middle', 'font-size': 10 }));
      [0, 20, 60, 80, 100].forEach((q) => svg.append(text(X(q), y + 28, q === 100 ? '100+' : q, { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED })));
    },
    after(extra, v, r) {
      // три способа получить 40 %: по самой «выкрученной» ручке
      if (!extra.found) extra.found = new Set();
      if (r.near) {
        const f = { margin: v.margin / 30, turnover: v.turnover / 5, leverage: v.leverage / 5 };
        const top = Object.entries(f).sort((a, b) => b[1] - a[1])[0][0];
        if (!extra.found.has(top)) buzz(20);
        extra.found.add(top);
      }
      const ways = [
        ['margin', '💎 Как ювелир', 'высокая наценка'],
        ['turnover', '🛒 Как супермаркет', 'быстрый оборот'],
        ['leverage', '🏦 Как заёмщик', 'много долга'],
      ];
      extra.innerHTML = '';
      extra.append(
        h('div.ways', h('div.ways-h', `Способы получить 40 %: ${extra.found.size} из 3`), h('div.ways-row', ways.map(([k, n, d]) => h('div.way' + (extra.found.has(k) ? '.on' : ''), h('b', n), h('small', d))))),
      );
    },
  },

  cash_cycle: {
    calc(v) {
      const { op, fin } = F.cash_cycle(v);
      const status = fin <= 0 ? 'good' : fin <= 30 ? 'warn' : 'bad';
      return {
        big: `Финансовый цикл: ${fin} ${dn(fin)}`,
        cap: `Операционный цикл ${op} ${dn(op)}. ` + (fin <= 0 ? 'Цикл оплачивают деньги поставщика!' : fin <= 30 ? 'Терпимо: своих денег замораживается немного' : 'Долго ждём денег: нужен кредит на оборот'),
        status,
        op,
        fin,
      };
    },
    draw(svg, v, r) {
      const x0 = 20;
      const W = 280;
      const max = Math.max(60, Math.ceil(Math.max(r.op, v.payable_days) / 30) * 30);
      const X = (d) => x0 + (Math.min(d, max) / max) * W;
      const seg = (y, a, b, fill, label, short, light) => {
        if (b <= a) return;
        const w = X(b) - X(a);
        svg.append(rect(X(a), y, w - 1, 26, { fill, rx: 6 }));
        const t = w > label.length * 5.6 + 8 ? label : w > short.length * 5.6 + 6 ? short : '';
        if (t) svg.append(text((X(a) + X(b)) / 2, y + 17, t, { 'text-anchor': 'middle', 'font-size': 10, fill: light ? '#fff' : INK }));
      };
      svg.append(text(x0, 16, 'покупка муки', { 'font-size': 9, fill: MUTED }));
      seg(22, 0, v.inventory_days, POWDER, `склад ${v.inventory_days} дн`, `${v.inventory_days}`);
      seg(22, v.inventory_days, r.op, WARN, `ждём оплату ${v.receivable_days} дн`, `${v.receivable_days}`);
      seg(60, 0, v.payable_days, GOOD, `отсрочка поставщика ${v.payable_days} дн`, `${v.payable_days}`, true);
      if (r.fin > 0) seg(98, v.payable_days, r.op, BAD, `свои деньги ${r.fin} дн`, `${r.fin}`, true);
      else svg.append(text(x0, 115, 'Финансового цикла нет: поставщик кредитует нас', { 'font-size': 11, fill: GOOD, 'font-weight': 700 }));
      svg.append(line(x0, 140, x0 + W, 140, { stroke: MUTED }));
      for (let d = 0; d <= max; d += max > 120 ? 30 : 15) {
        svg.append(line(X(d), 137, X(d), 143, { stroke: MUTED }));
        svg.append(text(X(d), 156, d, { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED }));
      }
      svg.append(text(x0 + W, 172, 'дни →', { 'text-anchor': 'end', 'font-size': 9, fill: MUTED }));
      svg.append(line(X(r.op), 14, X(r.op), 140, { stroke: INK, 'stroke-dasharray': '3 3' }));
      svg.append(text(Math.min(X(r.op), 296), 190, `деньги пришли: ${r.op}-й день`, { 'text-anchor': X(r.op) > 230 ? 'end' : 'middle', 'font-size': 10 }));
    },
  },

  cash_gap: {
    calc(v) {
      const bal = F.cash_gap(v);
      const min = Math.min(...bal);
      const day = bal.indexOf(min) + 1;
      const status = min < 0 ? 'bad' : min < 50 ? 'warn' : 'good';
      return {
        big: min < 0 ? `Разрыв ${fmt(min)} тыс.` : `Минимум ${fmt(min)} тыс.`,
        cap: min < 0 ? `На ${day}-й день денег не хватает на зарплату. Это кассовый разрыв` : min < 50 ? 'Разрыва нет, но запас очень маленький' : 'Денег хватает весь месяц',
        status,
        bal,
      };
    },
    draw(svg, v, r) {
      const x0 = 34;
      const W = 272;
      const top = 14;
      const H = 150;
      const lo = Math.min(-300, ...r.bal);
      const hi = Math.max(600, ...r.bal);
      const X = (d) => x0 + ((d - 1) / 29) * W;
      const Y = (b) => top + ((hi - b) / (hi - lo)) * H;
      svg.append(rect(x0, Y(0), W, top + H - Y(0), { fill: BAD, opacity: 0.08, rx: 0 }));
      for (const q of [lo, 0, hi]) {
        svg.append(line(x0, Y(q), x0 + W, Y(q), { stroke: q === 0 ? INK : '#eadde0', 'stroke-width': q === 0 ? 1.2 : 1 }));
        svg.append(text(x0 - 4, Y(q) + 3, fmt(q), { 'text-anchor': 'end', 'font-size': 9, fill: MUTED }));
      }
      // ступенчатая линия остатка
      let d = `M${x0} ${Y(v.start_cash)}`;
      r.bal.forEach((b, i) => {
        d += ` H${X(i + 1)} V${Y(b)}`;
      });
      d += ` H${x0 + W}`;
      const clipId = 'cg' + Math.random().toString(36).slice(2, 7);
      svg.append(s('clipPath', { id: clipId }, rect(x0, Y(0), W, top + H - Y(0) + 2, { rx: 0 })));
      svg.append(path(d, { stroke: GOOD, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }));
      svg.append(path(d, { stroke: BAD, 'stroke-width': 3, 'clip-path': `url(#${clipId})` }));
      svg.append(path(d + ` V${Y(0)} H${x0} Z`, { fill: BAD, opacity: 0.35, 'clip-path': `url(#${clipId})` }));
      const mark = (day, label, col, up) => {
        svg.append(line(X(day), top, X(day), top + H, { stroke: col, 'stroke-dasharray': '3 3' }));
        svg.append(text(X(day), up ? top + 8 : top + H + 14, label, { 'text-anchor': day > 25 ? 'end' : day < 4 ? 'start' : 'middle', 'font-size': 10, fill: col, 'font-weight': 700 }));
      };
      mark(v.salary_day, '−300 зарплата', BAD, false);
      mark(v.client_day, '+400 клиент', GOOD, true);
      svg.append(text(x0 + W, 196, 'день месяца →', { 'text-anchor': 'end', 'font-size': 9, fill: MUTED }));
    },
  },

  breakeven: {
    calc(v) {
      const { bep, profit } = F.breakeven(v);
      const rev = v.volume * v.price;
      if (!isFinite(bep)) return { big: 'Безубыточности нет', cap: 'Цена не покрывает даже переменные затраты: каждый стакан в минус', status: 'bad', bep, profit };
      const status = profit < 0 ? 'bad' : profit < 0.1 * rev ? 'warn' : 'good';
      return {
        big: `${profit >= 0 ? 'Прибыль' : 'Убыток'} ${rub(Math.abs(profit))}`,
        cap: `Точка безубыточности: ${fmt(Math.ceil(bep))} стаканов. ` + (profit < 0 ? 'Продаём меньше, чем нужно' : profit < 0.1 * rev ? 'Чуть выше точки: запас прочности маленький' : 'Выше точки: зелёная зона'),
        status,
        bep,
        profit,
      };
    },
    draw(svg, v, r, params) {
      const x0 = 40;
      const W = 266;
      const top = 12;
      const H = 152;
      const maxQ = params.volume?.max || 1000;
      const maxY = Math.max(maxQ * v.price, v.fixed_cost + maxQ * v.var_cost, 1);
      const X = (q) => x0 + (q / maxQ) * W;
      const Y = (y) => top + H - (y / maxY) * H;
      const rev = (q) => q * v.price;
      const cost = (q) => v.fixed_cost + q * v.var_cost;
      const be = Math.min(r.bep, maxQ);
      // зоны
      if (isFinite(r.bep) && r.bep < maxQ) {
        svg.append(path(`M${X(be)} ${Y(rev(be))} L${X(maxQ)} ${Y(rev(maxQ))} L${X(maxQ)} ${Y(cost(maxQ))} Z`, { fill: GOOD, opacity: 0.25 }));
      }
      svg.append(path(`M${X(0)} ${Y(rev(0))} L${X(be)} ${Y(rev(be))} L${X(be)} ${Y(cost(be))} L${X(0)} ${Y(cost(0))} Z`, { fill: BAD, opacity: 0.18 }));
      svg.append(line(x0, top + H, x0 + W, top + H, { stroke: MUTED }));
      svg.append(line(x0, top, x0, top + H, { stroke: MUTED }));
      svg.append(line(X(0), Y(v.fixed_cost), X(maxQ), Y(v.fixed_cost), { stroke: MUTED, 'stroke-dasharray': '3 3' }));
      svg.append(line(X(0), Y(rev(0)), X(maxQ), Y(rev(maxQ)), { stroke: GOOD, 'stroke-width': 2.5 }));
      svg.append(line(X(0), Y(cost(0)), X(maxQ), Y(cost(maxQ)), { stroke: BAD, 'stroke-width': 2.5 }));
      svg.append(text(X(maxQ) - 2, Y(rev(maxQ)) + (rev(maxQ) > cost(maxQ) ? 12 : -5), 'выручка', { 'text-anchor': 'end', fill: GOOD, 'font-weight': 700, 'font-size': 10 }));
      svg.append(text(X(maxQ) - 2, Y(cost(maxQ)) + (rev(maxQ) > cost(maxQ) ? -5 : 12), 'затраты', { 'text-anchor': 'end', fill: BAD, 'font-weight': 700, 'font-size': 10 }));
      svg.append(text(x0 + 4, Y(v.fixed_cost) - 4, 'аренда', { 'font-size': 9, fill: MUTED }));
      if (isFinite(r.bep) && r.bep <= maxQ) {
        svg.append(s('circle', { cx: X(r.bep), cy: Y(rev(r.bep)), r: 6, fill: '#fff', stroke: INK, 'stroke-width': 2 }));
        svg.append(text(X(r.bep), Y(rev(r.bep)) - 10, `${fmt(Math.ceil(r.bep))} шт`, { 'text-anchor': X(r.bep) > 250 ? 'end' : 'middle', 'font-weight': 700, 'font-size': 10 }));
      }
      // текущий объём
      svg.append(line(X(v.volume), top, X(v.volume), top + H, { stroke: STATUS[r.status], 'stroke-width': 2 }));
      svg.append(path(`M${X(v.volume)} ${top + H + 2} l-6 9 h12 z`, { fill: STATUS[r.status] }));
      svg.append(text(X(v.volume), top + H + 24, `продано ${fmt(v.volume)}`, { 'text-anchor': X(v.volume) < 70 ? 'start' : X(v.volume) > 260 ? 'end' : 'middle', 'font-size': 10 }));
      svg.append(text(x0 - 4, top + 8, rub(maxY).replace(' ₽', ''), { 'text-anchor': 'end', 'font-size': 8, fill: MUTED }));
      svg.append(text(x0 - 4, top + H, '0', { 'text-anchor': 'end', 'font-size': 8, fill: MUTED }));
    },
  },

  div_tax: {
    calc(v) {
      const tax = F.div_tax(v);
      const rate = v.amount ? (tax / v.amount) * 100 : 0;
      const status = rate === 0 ? 'good' : rate <= 13 ? 'warn' : 'bad';
      return { big: `Налог ${rub(tax)}`, cap: `На руки ${rub(v.amount - tax)} · ставка в среднем ${pct(rate, rate % 1 ? 2 : 0)}`, status, tax, rate };
    },
    draw(svg, v, r) {
      const x0 = 20;
      const W = 280;
      const net = v.amount - r.tax;
      const f = v.amount ? net / v.amount : 1;
      svg.append(text(x0, 30, 'Дивиденды', { 'font-size': 12, fill: MUTED }));
      svg.append(text(x0 + W, 30, rub(v.amount), { 'text-anchor': 'end', 'font-size': 12, 'font-weight': 700 }));
      svg.append(rect(x0, 42, W, 46, { fill: '#f4e6ea', rx: 14 }));
      if (net > 0) svg.append(rect(x0, 42, W * f, 46, { fill: GOOD, rx: 14 }));
      if (r.tax > 0) svg.append(rect(x0 + W * f, 42, W * (1 - f), 46, { fill: BAD, rx: 14 }));
      if (f > 0.25) svg.append(text(x0 + 12, 70, 'на руки', { fill: '#fff', 'font-weight': 700 }));
      if (1 - f > 0.08) svg.append(text(x0 + W - 8, 70, 'налог', { fill: '#fff', 'font-weight': 700, 'text-anchor': 'end' }));
      if (v.who === 0) {
        const lim = 2.4e6;
        const max = Math.max(v.amount, 1);
        if (lim < max) {
          const xl = x0 + (lim / max) * W;
          svg.append(line(xl, 36, xl, 96, { stroke: INK, 'stroke-dasharray': '3 3' }));
          svg.append(text(xl, 112, 'порог 2,4 млн', { 'text-anchor': 'middle', 'font-size': 10 }));
          svg.append(text((x0 + xl) / 2, 132, '13 %', { 'text-anchor': 'middle', 'font-weight': 700, fill: WARN }));
          svg.append(text((xl + x0 + W) / 2, 132, '15 %', { 'text-anchor': 'middle', 'font-weight': 700, fill: BAD }));
        } else svg.append(text(x0, 120, 'Вся сумма в пределах 2,4 млн: ставка 13 %', { 'font-size': 11 }));
      }
      const notes = ['Резидент: 13 % до 2,4 млн и 15 % сверх', 'Крупная доля дольше года: 0 %', 'Другие компании: 13 %', 'Иностранцы: 15 %'];
      svg.append(text(x0, 175, notes[v.who], { 'font-size': 12, 'font-weight': 700, fill: STATUS[r.status] }));
    },
  },

  altman: {
    calc(v) {
      const z = F.altman(v);
      const status = z < 1.81 ? 'bad' : z <= 2.99 ? 'warn' : 'good';
      return { big: `Z = ${fmt(z, 2)}`, cap: status === 'bad' ? 'Красная зона: высокий риск банкротства' : status === 'warn' ? 'Серая зона: неопределённость, нужно наблюдать' : 'Зелёная зона: банкротство маловероятно', status, z };
    },
    draw(svg, v, r) {
      const cx = 160;
      const cy = 130;
      const R = 100;
      const lo = -1;
      const hi = 5;
      const A = (z) => Math.PI + ((Math.max(lo, Math.min(hi, z)) - lo) / (hi - lo)) * Math.PI;
      const P = (a, rr = R) => `${cx + rr * Math.cos(a)} ${cy + rr * Math.sin(a)}`;
      const band = (z1, z2, col) => svg.append(path(`M${P(A(z1))} A${R} ${R} 0 0 1 ${P(A(z2))}`, { stroke: col, 'stroke-width': 22 }));
      band(lo, 1.81, BAD);
      band(1.81, 2.99, WARN);
      band(2.99, hi, GOOD);
      for (const z of [1.81, 2.99]) {
        svg.append(text(cx + (R + 20) * Math.cos(A(z)), cy + (R + 20) * Math.sin(A(z)) + 3, fmt(z, 2), { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }));
      }
      svg.append(text(cx - R, cy + 18, fmt(lo), { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED }));
      svg.append(text(cx + R, cy + 18, `${hi}+`, { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED }));
      const a = A(r.z);
      svg.append(s('line', { x1: cx, y1: cy, x2: cx + (R - 18) * Math.cos(a), y2: cy + (R - 18) * Math.sin(a), stroke: INK, 'stroke-width': 4, 'stroke-linecap': 'round', class: 'needle' }));
      svg.append(s('circle', { cx, cy, r: 9, fill: INK }));
      svg.append(s('circle', { cx, cy, r: 3.5, fill: '#fff' }));
      svg.append(text(cx, cy + 34, r.status === 'bad' ? 'опасно' : r.status === 'warn' ? 'серая зона' : 'спокойно', { 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 700, fill: STATUS[r.status] }));
    },
    after(extra, v) {
      const parts = [
        ['Оборотный капитал', 1.2 * v.x1],
        ['Накопленная прибыль', 1.4 * v.x2],
        ['Операционная прибыль', 3.3 * v.x3],
        ['Акции к долгам', 0.6 * v.x4],
        ['Выручка к активам', 1.0 * v.x5],
      ];
      extra.innerHTML = '';
      extra.append(
        h('div.contrib', h('div.ways-h', 'Что сильнее всего тянет стрелку'), parts.map(([n, x]) => h('div.contrib-row', h('span', n), h('i', { style: { '--w': Math.min(100, Math.abs(x) * 40) + '%', '--c': x < 0 ? BAD : GOOD } }), h('b', (x > 0 ? '+' : '') + fmt(x, 2))))),
      );
    },
  },

  npv: {
    init(env) {
      const btn = h('button.btn.ghost', { type: 'button' }, '🔍 Найти IRR');
      const note = h('div.irr-note');
      btn.addEventListener('click', () => {
        const irr = F.irr(env.v);
        if (irr == null) {
          note.textContent = 'Поток денег никогда не окупает вложения: IRR нет.';
          return;
        }
        const p = { min: 0, max: 30 };
        if (irr < p.min || irr > p.max) {
          note.textContent = `IRR ≈ ${pct(irr)}: это за пределами ползунка (0–30 %).`;
          return;
        }
        env.sliders.rate.set(irr);
        env.sliders.rate.show(`${fmt(irr, 1)} %`);
        note.textContent = `IRR ≈ ${pct(irr)}: при такой ставке NPV = 0. Если деньги стоят дешевле, проект выгоден.`;
        buzz(20);
        env.update(true);
      });
      env.slot.append(h('div.irr', btn, note));
    },
    calc(v) {
      const npv = F.npv(v);
      const status = Math.abs(npv) < 0.5 ? 'warn' : npv > 0 ? 'good' : 'bad';
      return { big: `NPV ${npv > 0 ? '+' : ''}${fmt(npv, 1)} тыс.`, cap: status === 'warn' ? 'NPV ≈ 0: ставка равна IRR, проект на грани' : npv > 0 ? 'Кофемашина окупится с запасом: брать' : 'Не окупается при такой ставке', status, npv };
    },
    draw(svg, v, r) {
      const n = v.flows.length;
      const x0 = 30;
      const base = 100;
      const maxF = Math.max(...v.flows, 10);
      const k = 70 / maxF;
      const kd = Math.min(k, 70 / Math.max(v.invest, 1));
      const bw = Math.min(42, 200 / (n + 1));
      const gap = (250 - bw * (n + 1)) / (n + 1);
      svg.append(line(20, base, 300, base, { stroke: MUTED }));
      // вложения вниз
      const ih = Math.min(v.invest * kd, 80);
      svg.append(rect(x0, base, bw, ih, { fill: BAD, opacity: 0.85 }));
      svg.append(text(x0 + bw / 2, base + ih + 12, `−${fmt(v.invest)}`, { 'text-anchor': 'middle', 'font-size': 10, fill: BAD, 'font-weight': 700 }));
      svg.append(text(x0 + bw / 2, base - 6, 'сейчас', { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED }));
      v.flows.forEach((cf, i) => {
        const x = x0 + (i + 1) * (bw + gap);
        const disc = cf / Math.pow(1 + v.rate / 100, i + 1);
        svg.append(rect(x, base - cf * k, bw, cf * k, { fill: 'none', stroke: MUTED, 'stroke-dasharray': '3 3' }));
        svg.append(rect(x, base - disc * k, bw, disc * k, { fill: GOOD, class: 'shrink' }));
        svg.append(text(x + bw / 2, base - Math.max(cf, disc) * k - 4, fmt(disc, 1), { 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700 }));
        svg.append(text(x + bw / 2, base + 12, `${i + 1}-й год`, { 'text-anchor': 'middle', 'font-size': 9, fill: MUTED }));
      });
      // лампочка
      const lc = STATUS[r.status];
      const lx = 285;
      const ly = 160;
      if (r.npv > 0) svg.append(s('circle', { cx: lx, cy: ly, r: 22, fill: lc, opacity: 0.22, class: 'glow' }));
      svg.append(s('circle', { cx: lx, cy: ly, r: 13, fill: r.npv > 0 ? lc : '#efe2e5', stroke: lc, 'stroke-width': 2 }));
      svg.append(rect(lx - 6, ly + 12, 12, 8, { fill: MUTED, rx: 2 }));
      svg.append(text(lx - 22, ly + 4, 'NPV', { 'text-anchor': 'end', 'font-size': 11, 'font-weight': 700, fill: lc }));
      svg.append(text(30, 190, 'пунктир: деньги «на бумаге», заливка: сколько они стоят сегодня', { 'font-size': 8.5, fill: MUTED }));
    },
  },

  markowitz: {
    calc(v) {
      const { ret, risk } = F.markowitz(v);
      const status = risk <= 12 ? 'good' : risk <= 20 ? 'warn' : 'bad';
      return { big: `${pct(ret)} доходность`, cap: `Риск ${pct(risk)}. ` + (status === 'good' ? 'Диверсификация работает: риск ниже, чем у каждой акции' : status === 'warn' ? 'Умеренный риск' : 'Высокий риск'), status, ret, risk };
    },
    draw(svg, v, r) {
      const x0 = 40;
      const W = 262;
      const top = 14;
      const H = 150;
      const X = (risk) => x0 + (risk / 35) * W;
      const lo = Math.min(v.r1 ?? 10, v.r2 ?? 14) - 1;
      const hi = Math.max(v.r1 ?? 10, v.r2 ?? 14) + 1;
      const Y = (ret) => top + H - ((ret - lo) / (hi - lo)) * H;
      svg.append(line(x0, top + H, x0 + W, top + H, { stroke: MUTED }));
      svg.append(line(x0, top, x0, top + H, { stroke: MUTED }));
      let d = '';
      let minRisk = Infinity;
      let minPt = null;
      for (let w = 0; w <= 100; w += 1) {
        const p = F.markowitz({ ...v, w });
        d += (w ? ' L' : 'M') + X(p.risk).toFixed(1) + ' ' + Y(p.ret).toFixed(1);
        if (p.risk < minRisk) (minRisk = p.risk), (minPt = p);
      }
      svg.append(path(d, { stroke: POWDER, 'stroke-width': 4, 'stroke-linecap': 'round' }));
      const a = F.markowitz({ ...v, w: 100 });
      const b = F.markowitz({ ...v, w: 0 });
      svg.append(s('circle', { cx: X(a.risk), cy: Y(a.ret), r: 4, fill: MUTED }));
      svg.append(text(X(a.risk) + 6, Y(a.ret) + 12, 'спокойная', { 'font-size': 9, fill: MUTED }));
      svg.append(s('circle', { cx: X(b.risk), cy: Y(b.ret), r: 4, fill: MUTED }));
      svg.append(text(X(b.risk) - 4, Y(b.ret) - 8, 'рискованная', { 'font-size': 9, fill: MUTED, 'text-anchor': 'end' }));
      svg.append(s('circle', { cx: X(minPt.risk), cy: Y(minPt.ret), r: 3, fill: 'none', stroke: GOOD, 'stroke-width': 1.5 }));
      svg.append(s('circle', { cx: X(r.risk), cy: Y(r.ret), r: 9, fill: STATUS[r.status], stroke: '#fff', 'stroke-width': 3, class: 'runner' }));
      svg.append(text(x0 + W, top + H + 16, 'риск, % →', { 'text-anchor': 'end', 'font-size': 9, fill: MUTED }));
      svg.append(text(x0 + 6, top + 4, '↑ доходность, %', { 'font-size': 9, fill: MUTED }));
      [0, 10, 20, 30].forEach((q) => svg.append(text(X(q), top + H + 12, q, { 'text-anchor': 'middle', 'font-size': 8, fill: MUTED })));
      [Math.ceil(lo), Math.floor(hi)].forEach((q) => svg.append(text(x0 - 4, Y(q) + 3, q, { 'text-anchor': 'end', 'font-size': 8, fill: MUTED })));
    },
  },
};

function fixedLabel(p) {
  if (/\d/.test(p.label)) return p.label;
  const unit = p.unit || (/,\s*%$/.test(p.label) ? '%' : '');
  const label = p.label.replace(/,\s*%$/, '');
  return `${label}: ${fmt(p.value, decimals(p.value))}${unit ? ' ' + unit : ''}`;
}

function dn(n) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return 'дней';
  if (b === 1) return 'день';
  if (b > 1 && b < 5) return 'дня';
  return 'дней';
}
