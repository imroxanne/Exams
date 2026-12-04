// Загрузка данных: content/index.json + файлы тем. Сайт ничего не придумывает, а только показывает их.
let index = null;
const cache = new Map();

export async function loadIndex() {
  if (index) return index;
  const r = await fetch('content/index.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('Не найден content/index.json. Запустите node tools/build-index.mjs');
  index = await r.json();
  index.byId = {};
  for (const sub of index.subjects) {
    for (const t of sub.topics) {
      t.subject = sub.id;
      index.byId[t.id] = t;
    }
  }
  return index;
}

export const idx = () => index;
export const subject = (id) => index.subjects.find((s) => s.id === id);
export const meta = (id) => index.byId[id];

export async function loadTopic(id) {
  if (cache.has(id)) return cache.get(id);
  const m = meta(id);
  if (!m) throw new Error('Тема не найдена: ' + id);
  const p = fetch('content/' + m.file)
    .then((r) => {
      if (!r.ok) throw new Error('Файл темы не загрузился: ' + m.file);
      return r.json();
    })
    .then((d) => {
      d._meta = m;
      d._base = 'content/' + m.file.replace(/[^/]+$/, '');
      return d;
    });
  cache.set(id, p);
  p.catch(() => cache.delete(id));
  return p;
}

export function loadSubjectTopics(subjectId) {
  return Promise.all(subject(subjectId).topics.map((t) => loadTopic(t.id)));
}
