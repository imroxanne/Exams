// Перетаскивание пальцем (Pointer Events): карточка поднимается, тянется за пальцем,
// примагничивается к ближайшей подходящей зоне и мягко отскакивает назад при ошибке.
import { reducedMotion, buzz } from './ui.js';

const MAGNET = 28; // px: насколько заранее зона «чувствует» карточку

export function draggable(node, opts) {
  // opts: targets() -> Element[], onDrop(target, node) -> bool|Promise<bool>, onTap(node)
  let start = null;
  let ghost = null;
  let over = null;
  let offX = 0;
  let offY = 0;

  node.addEventListener('pointerdown', (e) => {
    if (e.button > 0 || node.classList.contains('locked')) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
    node.setPointerCapture(e.pointerId);
  });

  node.addEventListener('pointermove', (e) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (!ghost && Math.hypot(dx, dy) > 6) lift(e);
    if (ghost) move(e.clientX, e.clientY);
  });

  const end = async (e) => {
    if (!start || e.pointerId !== start.id) return;
    start = null;
    if (!ghost) {
      if (e.type === 'pointerup') opts.onTap?.(node);
      return;
    }
    const target = over;
    setOver(null);
    const g = ghost;
    ghost = null;
    if (!target) return fly(g, node, () => node.classList.remove('lifted-src'));
    const ok = await opts.onDrop(target, node, g);
    if (ok === 'handled') return;
    if (ok) {
      fly(g, ok instanceof Element ? ok : target, () => node.classList.remove('lifted-src'), true);
    } else {
      fly(g, node, () => node.classList.remove('lifted-src'), false, true);
    }
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', end);

  function lift(e) {
    const r = node.getBoundingClientRect();
    offX = e.clientX - r.left;
    offY = e.clientY - r.top;
    ghost = node.cloneNode(true);
    ghost.classList.add('ghost');
    ghost.style.width = r.width + 'px';
    ghost.style.height = r.height + 'px';
    ghost.style.left = r.left + 'px';
    ghost.style.top = r.top + 'px';
    document.body.append(ghost);
    node.classList.add('lifted-src');
    buzz(8);
  }

  function move(x, y) {
    const targets = opts.targets();
    let best = null;
    let bestD = Infinity;
    for (const t of targets) {
      const r = t.getBoundingClientRect();
      if (x < r.left - MAGNET || x > r.right + MAGNET || y < r.top - MAGNET || y > r.bottom + MAGNET) continue;
      const d = Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2));
      if (d < bestD) (best = t), (bestD = d);
    }
    setOver(best);
    let gx = x - offX;
    let gy = y - offY;
    if (best && !reducedMotion()) {
      // магнит: немного тянем карточку к центру зоны
      const r = best.getBoundingClientRect();
      const gw = ghost.offsetWidth;
      const gh = ghost.offsetHeight;
      gx += (r.left + r.width / 2 - gw / 2 - gx) * 0.22;
      gy += (r.top + r.height / 2 - gh / 2 - gy) * 0.22;
    }
    ghost.style.left = gx + 'px';
    ghost.style.top = gy + 'px';
    autoScroll(y);
  }

  function setOver(t) {
    if (over === t) return;
    over?.classList.remove('drop-over');
    over = t;
    if (t) {
      t.classList.add('drop-over');
      buzz(4);
    }
  }
}

function autoScroll(y) {
  const edge = 70;
  if (y < edge) window.scrollBy(0, -10);
  else if (y > innerHeight - edge) window.scrollBy(0, 10);
}

// Плавно отправить «призрак» к элементу и убрать его
export function fly(g, to, done, accept = false, reject = false) {
  if (reducedMotion() || !to.isConnected) {
    g.remove();
    done?.();
    return;
  }
  const r = to.getBoundingClientRect();
  const gr = g.getBoundingClientRect();
  g.classList.add(accept ? 'fly-in' : 'fly-back');
  if (reject) g.classList.add('rejected');
  const tx = accept ? r.left + r.width / 2 - gr.width / 2 : r.left;
  const ty = accept ? r.top + r.height / 2 - gr.height / 2 : r.top;
  requestAnimationFrame(() => {
    g.style.left = tx + 'px';
    g.style.top = ty + 'px';
    if (accept) g.style.transform = 'scale(.5)';
    if (accept) g.style.opacity = '0';
  });
  setTimeout(() => {
    g.remove();
    done?.();
  }, accept ? 260 : 380);
}

// Сортируемый список (для «расставь по порядку»)
export function sortable(list, onChange) {
  let drag = null;
  list.addEventListener('pointerdown', (e) => {
    const item = e.target.closest('.ord-item');
    if (!item || item.classList.contains('locked') || e.button > 0) return;
    drag = { item, id: e.pointerId, y0: e.clientY, x0: e.clientX, started: false };
    item.setPointerCapture(e.pointerId);
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { item } = drag;
    if (!drag.started) {
      if (Math.abs(e.clientY - drag.y0) < 6) return;
      drag.started = true;
      const r = item.getBoundingClientRect();
      drag.off = e.clientY - r.top;
      drag.ghost = item.cloneNode(true);
      drag.ghost.classList.add('ghost');
      Object.assign(drag.ghost.style, { width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });
      document.body.append(drag.ghost);
      item.classList.add('lifted-src');
      list.querySelectorAll('.ord-item').forEach((n) => n.classList.remove('ok', 'no'));
      buzz(8);
    }
    drag.ghost.style.top = e.clientY - drag.off + 'px';
    autoScroll(e.clientY);
    // куда вставить
    const items = [...list.querySelectorAll('.ord-item')];
    const before = items.find((n) => {
      if (n === item) return false;
      const r = n.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    const next = before || null;
    if (item.nextElementSibling !== next || (!next && list.lastElementChild !== item)) {
      flip(list, () => list.insertBefore(item, next));
      buzz(3);
    }
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (!d.started) return;
    fly(d.ghost, d.item, () => d.item.classList.remove('lifted-src'));
    onChange?.();
  };
  list.addEventListener('pointerup', end);
  list.addEventListener('pointercancel', end);
}

// FLIP-анимация перестановки
function flip(list, mutate) {
  const items = [...list.children];
  const first = new Map(items.map((n) => [n, n.getBoundingClientRect().top]));
  mutate();
  if (reducedMotion()) return;
  for (const n of items) {
    if (n.classList.contains('lifted-src')) continue;
    const dy = first.get(n) - n.getBoundingClientRect().top;
    if (!dy) continue;
    n.style.transition = 'none';
    n.style.transform = `translateY(${dy}px)`;
    requestAnimationFrame(() => {
      n.style.transition = 'transform .18s ease';
      n.style.transform = '';
    });
  }
}
