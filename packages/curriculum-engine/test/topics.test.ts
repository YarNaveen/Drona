import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Topic, TopicChapter, TopicSection } from '../src/topicTypes.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const SUBJECTS = ['html', 'css', 'js'] as const;
const syllabus = JSON.parse(readFileSync(join(root, 'topics/syllabus.json'), 'utf8')) as Record<string, Record<string, string>>;

const chapters: { file: string; chapter: TopicChapter }[] = SUBJECTS.flatMap((s) =>
  readdirSync(join(root, 'topics', s))
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({ file: `${s}/${f}`, chapter: JSON.parse(readFileSync(join(root, 'topics', s, f), 'utf8')) as TopicChapter })),
);

const str = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
const LEVELS = ['beginner', 'intermediate', 'advanced'];
const TONES = ['tip', 'warn', 'fun'];

/** Returns a list of problems with one section (empty when it's fine). */
function sectionProblems(s: TopicSection, where: string): string[] {
  const p: string[] = [];
  const need = (ok: boolean, what: string) => ok || p.push(`${where}: ${what}`);
  switch (s.kind) {
    case 'text':
      need(str(s.heading) && str(s.body), 'text needs heading and body');
      break;
    case 'example':
      need(str(s.heading), 'example needs a heading');
      need(str(s.html) || str(s.css) || str(s.js), 'example needs html, css or js');
      for (const n of s.notes ?? []) need(Number.isInteger(n.line) && n.line > 0 && str(n.text), 'note needs a line number and text');
      break;
    case 'visual':
      need(str(s.heading) && str(s.html), 'visual needs heading and html');
      need(!/<script/i.test(s.html), 'visual must be pure HTML/CSS, no script');
      break;
    case 'table':
      need(str(s.heading) && Array.isArray(s.columns) && s.columns.length > 1, 'table needs heading and 2+ columns');
      need(Array.isArray(s.rows) && s.rows.length > 0 && s.rows.every((r) => Array.isArray(r) && r.length === s.columns.length), 'every table row needs one cell per column');
      break;
    case 'compare':
      need(str(s.heading) && str(s.left?.label) && str(s.left?.code) && str(s.right?.label) && str(s.right?.code), 'compare needs both sides');
      break;
    case 'steps':
      need(str(s.heading) && Array.isArray(s.items) && s.items.length > 1 && s.items.every((i) => str(i.label)), 'steps needs 2+ labelled items');
      break;
    case 'note':
      need(TONES.includes(s.tone) && str(s.text), 'note needs tone tip|warn|fun and text');
      break;
    default:
      p.push(`${where}: unknown section kind ${(s as { kind: string }).kind}`);
  }
  return p;
}

export function topicProblems(t: Topic): string[] {
  const p: string[] = [];
  const need = (ok: boolean, what: string) => ok || p.push(`${t.id ?? '?'}: ${what}`);
  need(/^(html|css|js)-[a-z0-9-]+$/.test(t.id ?? ''), 'id must look like html-something');
  need(str(t.title), 'needs a title');
  need(Array.isArray(t.covers), 'covers must be an array');
  need(LEVELS.includes(t.level), 'level must be beginner|intermediate|advanced');
  need(Number.isInteger(t.minutes) && t.minutes > 0, 'minutes must be a positive integer');
  need(t.day === undefined || (Number.isInteger(t.day) && t.day >= 1 && t.day <= 30), 'day must be 1..30');
  need(str(t.intro), 'needs an intro');
  need(str(t.analogy?.icon) && str(t.analogy?.title) && str(t.analogy?.text), 'needs an analogy with icon, title, text');
  need(Array.isArray(t.sections) && t.sections.length >= 4, 'needs at least 4 sections');
  const kinds = new Set((t.sections ?? []).map((s) => s.kind));
  need(kinds.has('example'), 'needs at least one live example');
  need(kinds.has('visual') || kinds.has('steps') || kinds.has('compare'), 'needs something visual (visual, steps or compare)');
  (t.sections ?? []).forEach((s, i) => p.push(...sectionProblems(s, `${t.id} section ${i + 1}`)));
  need(Array.isArray(t.mistakes) && t.mistakes.length > 0 && t.mistakes.every((m) => str(m.wrong) && str(m.right) && str(m.why)), 'needs mistakes with wrong, right, why');
  need(Array.isArray(t.quiz) && t.quiz.length >= 2, 'needs 2+ quiz questions');
  for (const q of t.quiz ?? [])
    need(str(q.question) && Array.isArray(q.options) && q.options.length >= 3 && q.options.length <= 4 && Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length && str(q.explain), `bad quiz question: ${q.question}`);
  need(str(t.tryIt?.task) && (str(t.tryIt?.html) || str(t.tryIt?.css) || str(t.tryIt?.js)), 'tryIt needs a task and starter code');
  need(str(t.remember), 'needs a remember line');
  return p;
}

test('topic chapters are well formed', () => {
  const problems: string[] = [];
  const ids = new Map<string, string>();
  for (const { file, chapter: c } of chapters) {
    if (!SUBJECTS.includes(c.subject) || !file.startsWith(c.subject + '/')) problems.push(`${file}: subject must match its folder`);
    if (!str(c.id) || !str(c.title) || !str(c.blurb) || !Number.isInteger(c.order)) problems.push(`${file}: chapter needs id, title, blurb, order`);
    if (!Array.isArray(c.topics) || c.topics.length === 0) problems.push(`${file}: chapter needs topics`);
    for (const t of c.topics ?? []) {
      if (ids.has(t.id)) problems.push(`${file}: duplicate topic id ${t.id} (also in ${ids.get(t.id)})`);
      ids.set(t.id, file);
      if (!t.id?.startsWith(c.subject + '-')) problems.push(`${file}: topic ${t.id} must start with ${c.subject}-`);
      problems.push(...topicProblems(t).map((x) => `${file}: ${x}`));
    }
  }
  for (const { file, chapter: c } of chapters)
    for (const t of c.topics ?? []) for (const r of t.related ?? []) if (!ids.has(r)) problems.push(`${file}: ${t.id} relates to unknown topic ${r}`);
  assert.deepEqual(problems, []);
});

for (const subject of SUBJECTS) {
  test(`every ${subject} syllabus topic is covered`, () => {
    const covered = new Set(chapters.filter((c) => c.chapter.subject === subject).flatMap((c) => c.chapter.topics.flatMap((t) => t.covers ?? [])));
    const missing = Object.values(syllabus[subject]!)
      .flatMap((v) => v.split(', '))
      .filter((name) => !covered.has(name));
    assert.deepEqual(missing, [], `${missing.length} ${subject} topics not covered yet`);
  });
}
