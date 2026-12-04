import type { Course, CourseModule, Lesson } from '@mentor/curriculum-engine/types';
import { planSessions, type ScheduleConfig, type Session } from '@mentor/curriculum-engine/schedule';
import catalog from '@mentor/curriculum-engine/catalog/courses.json';
import { lessons } from '../lessons';
import { readStored } from './storage';

/** The catalog, with each course's lessons taken from the lesson files that exist, in day order. */
export const courses = (catalog as unknown as Course[]).map((c) => ({
  ...c,
  lessonIds: lessons.filter((l) => l.track === c.id).map((l) => l.id),
}));

export const courseById = (id: string) => courses.find((c) => c.id === id);
export const lessonById = (id: string) => lessons.find((l) => l.id === id);
export const courseForLesson = (lessonId: string) => courses.find((c) => c.lessonIds.includes(lessonId));

export function lessonForDay(course: Course, day: number): Lesson | undefined {
  return lessons.find((l) => l.track === course.id && l.day === day);
}

export function moduleForDay(course: Course, day: number): CourseModule | undefined {
  let end = 0;
  for (const m of course.modules) {
    end += m.days;
    if (day <= end) return m;
  }
  return undefined;
}

/** A short name for what a day covers: its lesson title, else that day's module topic. */
export function dayTopic(course: Course, day: number): string {
  const lesson = lessonForDay(course, day);
  if (lesson) return lesson.title;
  let start = 1;
  for (const m of course.modules) {
    if (day < start + m.days) {
      const i = Math.floor(((day - start) * m.topics.length) / m.days);
      return m.topics[i] ?? m.title;
    }
    start += m.days;
  }
  return `Day ${day}`;
}

/** The latest lesson that exists on or before this day. */
export function latestLesson(course: Course, day: number): Lesson | undefined {
  for (let d = day; d >= 1; d--) {
    const l = lessonForDay(course, d);
    if (l) return l;
  }
  return undefined;
}

// ---------- progress ----------

export interface LessonProgress {
  index: number;
  passed: string[];
  completed: boolean;
}

export const progressKey = (lessonId: string) => `mentor.progress.${lessonId}`;

export function readLessonProgress(lessonId: string): LessonProgress | null {
  return readStored<LessonProgress | null>(progressKey(lessonId), null);
}

// ---------- schedules ----------

export const SCHEDULES_KEY = 'mentor.schedules';
export type Schedules = Record<string, ScheduleConfig>;

export type CourseStatus = 'Not started' | 'Scheduled' | 'In progress' | 'Completed';

export interface CourseState {
  completedDays: number;
  status: CourseStatus;
  schedule?: ScheduleConfig;
  plan: Session[];
  next?: Session;
  /** Day the student should do next. */
  currentDay: number;
}

export function courseState(course: Course, now: Date): CourseState {
  let completedDays = 0;
  let started = false;
  for (const id of course.lessonIds) {
    const p = readLessonProgress(id);
    if (p && (p.passed.length > 0 || p.index > 0)) started = true;
    if (p?.completed) completedDays++;
    else break;
  }
  const schedule = readStored<Schedules>(SCHEDULES_KEY, {})[course.id];
  const plan = schedule ? planSessions(schedule, { completedDays, now }) : [];
  const status: CourseStatus =
    completedDays >= course.durationDays
      ? 'Completed'
      : started || completedDays > 0
        ? 'In progress'
        : schedule
          ? 'Scheduled'
          : 'Not started';
  return { completedDays, status, schedule, plan, next: plan[0], currentDay: completedDays + 1 };
}
