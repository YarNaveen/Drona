import type { Lesson } from '@mentor/curriculum-engine/types';

// Every lesson file in every track. Lesson files are validated against
// lesson.schema.json (and their checks run against their solutions) by the curriculum-engine tests.
const modules = import.meta.glob<{ default: Lesson }>('../../../packages/curriculum-engine/tracks/*/lessons/*.json', { eager: true });

export const lessons: Lesson[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.track.localeCompare(b.track) || a.day - b.day);
