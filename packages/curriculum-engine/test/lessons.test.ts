import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { isUiCommand } from '@mentor/shared-protocol';
import type { Lesson } from '../src/types.ts';
import type { Check } from '@mentor/shared-protocol';
import { verify } from '../src/verify.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const schema = JSON.parse(readFileSync(join(root, 'schema/lesson.schema.json'), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(schema);

function lessonFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? lessonFiles(join(dir, e.name)) : e.name.endsWith('.json') ? [join(dir, e.name)] : [],
  );
}

const files = lessonFiles(join(root, 'tracks'));

test('there is at least one lesson', () => assert.ok(files.length > 0));

for (const file of files) {
  test(`lesson is valid: ${file.slice(root.length)}`, () => {
    const lesson = JSON.parse(readFileSync(file, 'utf8')) as Lesson;
    assert.ok(validate(lesson), JSON.stringify(validate.errors, null, 2));

    const ids = lesson.steps.map((s) => s.stepId);
    assert.equal(new Set(ids).size, ids.length, 'stepIds must be unique');

    for (const step of lesson.steps) {
      if (step.uiTarget && step.targetApp === 'vscode') {
        assert.ok(isUiCommand(step.uiTarget), `${step.stepId}: uiTarget ${step.uiTarget} is not in ALLOWED_UI_COMMANDS`);
      }
    }

    for (const slide of lesson.lecture ?? []) {
      const b = slide.board;
      if (b.kind === 'quiz') assert.ok(b.answer < b.options.length, `${slide.id}: quiz answer out of range`);
      if (b.kind === 'code' || b.kind === 'live') {
        const n = b.code.split(/\r?\n/).length;
        for (const note of b.notes ?? []) assert.ok(note.line <= n, `${slide.id}: note on line ${note.line}, code has ${n} lines`);
      }
    }

    const practice = lesson.practice ?? [];
    assert.equal(new Set(practice.map((q) => q.id)).size, practice.length, 'practice ids must be unique');
    for (const q of practice) {
      assert.ok(q.options.length >= 3 && q.options.length <= 4, `practice ${q.id}: needs 3–4 options`);
      assert.equal(new Set(q.options).size, q.options.length, `practice ${q.id}: options must be unique`);
      assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length, `practice ${q.id}: answer out of range`);
      if (q.code !== undefined) {
        const lines = q.code.split(/\r?\n/);
        assert.ok(lines.length <= 8, `practice ${q.id}: code has ${lines.length} lines (max 8)`);
        for (const l of lines) assert.ok(l.length <= 56, `practice ${q.id}: code line longer than 56 chars: ${l}`);
      }
    }
    if (lesson.track === 'web-fundamentals') {
      assert.ok(practice.length >= 8, `needs at least 8 practice questions, has ${practice.length}`);
      assert.ok(practice.filter((q) => q.ask === 'during').length >= 2, 'needs at least 2 practice questions with ask: during');
      assert.ok(practice.filter((q) => q.ask === 'recap').length >= 2, 'needs at least 2 practice questions with ask: recap');
    }

    const hw = lesson.homework?.tasks ?? [];
    assert.equal(new Set(hw.map((t) => t.id)).size, hw.length, 'homework ids must be unique');
    if (lesson.day > 1 || hw.length) assert.ok(lesson.solution, 'lessons need a solution so their checks can be tested');
  });

  test(`every check passes on the solution: ${file.slice(root.length)}`, () => {
    const lesson = JSON.parse(readFileSync(file, 'utf8')) as Lesson;
    if (!lesson.solution) return;
    const checks: [string, Check][] = [
      ...lesson.steps.map((s) => [`step ${s.stepId}`, s.check] as [string, Check]),
      ...(lesson.homework?.tasks ?? []).map((t) => [`homework ${t.id}`, t.check] as [string, Check]),
    ];
    for (const [name, check] of checks) {
      if (check.kind === 'manual') continue;
      const activeFile = check.kind === 'fileOpen' ? check.file : null;
      const result = verify(check, { files: lesson.solution, activeFile });
      assert.ok(result.passed, `${name} fails on the solution: ${result.failures.join(' | ')}`);
    }
  });

  test(`the starter doesn't already finish the lesson: ${file.slice(root.length)}`, () => {
    const lesson = JSON.parse(readFileSync(file, 'utf8')) as Lesson;
    if (!lesson.starter) return;
    const coded = lesson.steps.filter((s) => s.check.kind !== 'manual');
    const open = coded.filter((s) => !verify(s.check, { files: lesson.starter!, activeFile: null }).passed);
    assert.ok(open.length >= Math.ceil(coded.length / 2), `only ${open.length}/${coded.length} steps are left to do on the starter`);
  });
}
