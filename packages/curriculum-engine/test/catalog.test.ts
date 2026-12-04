import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Course, Lesson } from '../src/types.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const courses = JSON.parse(readFileSync(join(root, 'catalog/courses.json'), 'utf8')) as Course[];

function lessonIds(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? lessonIds(join(dir, e.name))
      : e.name.endsWith('.json')
        ? [(JSON.parse(readFileSync(join(dir, e.name), 'utf8')) as Lesson).id]
        : [],
  );
}
const existing = new Set(lessonIds(join(root, 'tracks')));

test('course ids are unique', () => {
  assert.equal(new Set(courses.map((c) => c.id)).size, courses.length);
});

for (const c of courses) {
  test(`course ${c.id}: modules add up and every lesson exists`, () => {
    assert.equal(c.modules.reduce((n, m) => n + m.days, 0), c.durationDays);
    for (const id of c.lessonIds) assert.ok(existing.has(id), `lesson ${id} not found under tracks/`);
  });
}
