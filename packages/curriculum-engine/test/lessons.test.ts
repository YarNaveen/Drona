import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { isUiCommand } from '@mentor/shared-protocol';
import type { Lesson } from '../src/types.ts';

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
  });
}
