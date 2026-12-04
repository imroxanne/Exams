#!/usr/bin/env node
// Собирает content/index.json из всех файлов content/<предмет>/NN-slug.json.
// Запуск: node tools/build-index.mjs
// Новая тема или новый предмет подхватываются автоматически: код сайта править не нужно.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'content');

// Названия и порядок известных предметов. Неизвестный предмет получит имя из папки.
const SUBJECT_META = {
  finance: { title: 'Финансовый менеджмент', short: 'Финансы', emoji: '💰', order: 1 },
  ethics: { title: 'Этика бизнеса и стейкхолдеры', short: 'Этика', emoji: '🤝', order: 2 },
  strategy: { title: 'Стратегический менеджмент', short: 'Стратегия', emoji: '♟️', order: 3 },
  innovation: { title: 'Инновации', short: 'Инновации', emoji: '💡', order: 4 },
};

const subjects = [];
let taskTotal = 0;
const problems = [];

for (const dir of readdirSync(root).sort()) {
  const full = join(root, dir);
  if (!statSync(full).isDirectory()) continue;
  const files = readdirSync(full).filter((f) => /^\d+.*\.json$/.test(f)).sort();
  if (!files.length) continue;
  const topics = [];
  for (const file of files) {
    let d;
    try {
      d = JSON.parse(readFileSync(join(full, file), 'utf8'));
    } catch (e) {
      problems.push(`${dir}/${file}: не читается как JSON (${e.message})`);
      continue;
    }
    const num = parseInt(file, 10);
    const interactive = Array.isArray(d.interactive) ? d.interactive : [];
    taskTotal += interactive.length;
    topics.push({
      id: d.id || `${dir}-${num}`,
      num,
      file: `${dir}/${file}`,
      section: d.section || 'Без раздела',
      title: d.title || file,
      tasks: interactive.map((t) => ({ type: t.type, title: t.title || '' })),
      quiz: Array.isArray(d.quiz) ? d.quiz.length : 0,
      cards: Array.isArray(d.flashcards) ? d.flashcards.length : 0,
    });
  }
  topics.sort((a, b) => a.num - b.num);
  const sections = [];
  for (const t of topics) {
    let s = sections.find((x) => x.title === t.section);
    if (!s) sections.push((s = { title: t.section, topics: [] }));
    s.topics.push(t.id);
  }
  const meta = SUBJECT_META[dir] || { title: dir, short: dir, emoji: '🌱', order: 99 };
  subjects.push({ id: dir, ...meta, sections, topics });
}
subjects.sort((a, b) => a.order - b.order);

const out = { generated: new Date().toISOString(), subjects };
writeFileSync(join(root, 'index.json'), JSON.stringify(out));
const nTopics = subjects.reduce((n, s) => n + s.topics.length, 0);
console.log(`index.json: ${subjects.length} предмета, ${nTopics} тем, ${taskTotal} заданий`);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
}
