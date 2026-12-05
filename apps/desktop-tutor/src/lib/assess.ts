/**
 * Quizzes and exams: where questions come from, how exams are put together, and
 * where scores are kept (localStorage, like the rest of the student's progress).
 */
import type { Lesson } from '@mentor/curriculum-engine/types';
import { lessons } from '../lessons';
import { readStored, writeStored } from './storage';

export interface Question {
  id: string;
  question: string;
  code?: string;
  options: string[];
  answer: number;
  explain: string;
  level?: 'easy' | 'medium' | 'hard';
  /** Which day it comes from (exams mix days). */
  day: number;
  lessonId: string;
  topic: string;
}


/** Every question for a lesson: its practice bank, plus the quiz boards from the lecture. */
export function questionsFor(lesson: Lesson): Question[] {
  const base = { day: lesson.day, lessonId: lesson.id, topic: lesson.title };
  const practice = (lesson.practice ?? []).map((q) => ({ ...q, ...base, id: `${lesson.id}:${q.id}` }));
  const boards = (lesson.lecture ?? []).flatMap((s) =>
    s.board.kind === 'quiz'
      ? [{ id: `${lesson.id}:board-${s.id}`, question: s.board.question, options: s.board.options, answer: s.board.answer, explain: s.board.explain, level: 'easy' as const, ...base }]
      : [],
  );
  // Don't ask the same question twice when a practice question repeats a board.
  const seen = new Set(practice.map((q) => q.question.trim().toLowerCase()));
  return [...practice, ...boards.filter((q) => !seen.has(q.question.trim().toLowerCase()))];
}

export function trackLessons(trackId: string): Lesson[] {
  return lessons.filter((l) => l.track === trackId).sort((a, b) => a.day - b.day);
}

// ---------------------------------------------------------------- exams

export interface Exam {
  id: string;
  track: string;
  title: string;
  subtitle: string;
  days: [number, number];
  questions: number;
  minutes: number;
  passPercent: number;
  icon: string;
}

export const EXAMS: Exam[] = [
  { id: 'wf-week-1', track: 'web-fundamentals', title: 'Week 1 exam', subtitle: 'HTML and your first CSS', days: [1, 7], questions: 15, minutes: 15, passPercent: 70, icon: '🧱' },
  { id: 'wf-week-2', track: 'web-fundamentals', title: 'Week 2 exam', subtitle: 'Layout, colour and responsive design', days: [8, 14], questions: 15, minutes: 15, passPercent: 70, icon: '📐' },
  { id: 'wf-week-3', track: 'web-fundamentals', title: 'Week 3 exam', subtitle: 'JavaScript basics', days: [15, 21], questions: 15, minutes: 15, passPercent: 70, icon: '⚡' },
  { id: 'wf-week-4', track: 'web-fundamentals', title: 'Week 4 exam', subtitle: 'The DOM, events, storage and shipping', days: [22, 30], questions: 15, minutes: 15, passPercent: 70, icon: '🚀' },
  { id: 'wf-final', track: 'web-fundamentals', title: 'Final exam', subtitle: 'Everything from Zero to Web Developer', days: [1, 30], questions: 30, minutes: 35, passPercent: 75, icon: '🎓' },
];

export const examById = (id: string) => EXAMS.find((e) => e.id === id);

/** A small seeded shuffle so a retake isn't the same order, but one attempt stays stable. */
function shuffle<T>(items: T[], seed: number): T[] {
  const a = [...items];
  let s = seed || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** An exam paper: questions spread evenly over its days, harder ones favoured, shuffled. */
export function examPaper(exam: Exam, seed: number): Question[] {
  const days = trackLessons(exam.track).filter((l) => l.day >= exam.days[0] && l.day <= exam.days[1]);
  const pools = days.map((l) => shuffle(questionsFor(l), seed + l.day).sort((a, b) => weight(b) - weight(a)));
  const out: Question[] = [];
  for (let round = 0; out.length < exam.questions && pools.some((p) => p.length); round++)
    for (const p of pools) if (out.length < exam.questions && p[round]) out.push(p[round]!);
  return shuffle(out, seed);
}
const weight = (q: Question) => (q.level === 'hard' ? 2 : q.level === 'medium' ? 1 : 0);

// ---------------------------------------------------------------- results

export interface Result {
  best: number; // percent
  last: number;
  attempts: number;
  passed?: boolean;
  at: number;
}

export const resultKey = (kind: 'quiz' | 'exam', id: string) => `mentor.${kind}.${id}`;
export const readResult = (kind: 'quiz' | 'exam', id: string) => readStored<Result | null>(resultKey(kind, id), null);

export function saveResult(kind: 'quiz' | 'exam', id: string, percent: number, passed?: boolean): Result {
  const prev = readResult(kind, id);
  const next: Result = { best: Math.max(prev?.best ?? 0, percent), last: percent, attempts: (prev?.attempts ?? 0) + 1, passed: passed || prev?.passed, at: Date.now() };
  writeStored(resultKey(kind, id), next);
  return next;
}
