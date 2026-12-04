import type { Lesson } from '@mentor/curriculum-engine/types';
import day01 from '@mentor/curriculum-engine/tracks/web-fundamentals/lessons/day-01-navbar.json';

// Lesson files are validated against lesson.schema.json by the curriculum-engine tests.
export const lessons: Lesson[] = [day01 as unknown as Lesson];
