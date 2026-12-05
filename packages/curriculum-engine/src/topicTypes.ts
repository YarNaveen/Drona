/**
 * The Topics library: every HTML, CSS and JavaScript topic, explained the way a
 * patient teacher would, with an analogy, pictures, live examples, the classic
 * mistakes and a quick check. Lessons (the 30 days) teach by building a project;
 * topics are the complete reference a student can learn any single idea from.
 *
 * Files live in tracks-independent folders: topics/<subject>/<NN>-<chapter>.json,
 * one chapter per file (see TopicChapter). The tests check every file against
 * this shape and check that the chapters together cover the whole syllabus.
 */

export type TopicSubject = 'html' | 'css' | 'js';

/** One chapter of a subject, e.g. "HTML Tables" or "JS Asynchronous". */
export interface TopicChapter {
  subject: TopicSubject;
  /** Unique across all subjects, e.g. "html-tables". */
  id: string;
  title: string;
  /** Position within its subject (chapters are listed by this). */
  order: number;
  /** One friendly line under the chapter title. */
  blurb: string;
  topics: Topic[];
}

export interface Topic {
  /** Unique across everything, e.g. "html-table-borders". Used in the URL. */
  id: string;
  title: string;
  /** Syllabus entries this topic fully explains (exact names, used by the coverage test). */
  covers: string[];
  level: 'beginner' | 'intermediate' | 'advanced';
  minutes: number;
  /** Which day of the 30-day course teaches it in class, if one does. */
  day?: number;
  /** Two or three sentences: what it is and why you'd want it. Spoken by Drona first. */
  intro: string;
  /** The everyday picture that makes it click. */
  analogy: { icon: string; title: string; text: string };
  sections: TopicSection[];
  /** Classic beginner mistakes, each with the fix. At least one. */
  mistakes: { wrong: string; right: string; why: string }[];
  /** A quick check at the end: 2 or 3 questions. */
  quiz: TopicQuestion[];
  /** Hands-on: starter code the student edits live, and what to try. */
  tryIt: { task: string; html?: string; css?: string; js?: string };
  /** One line to remember it by. */
  remember: string;
  /** Other topic ids worth reading next. */
  related?: string[];
}

export type TopicSection =
  /** Plain explanation. Short paragraphs separated by blank lines. `code` in backticks is allowed. */
  | { kind: 'text'; heading: string; body: string }
  /** Code and the real result side by side (rendered live). js examples show console output too. */
  | { kind: 'example'; heading: string; html?: string; css?: string; js?: string; explain?: string; notes?: { line: number; text: string }[]; height?: number }
  /**
   * A picture drawn with HTML and CSS: a diagram, an illustrated idea, labelled
   * boxes and arrows. Only the picture is shown, never its code.
   */
  | { kind: 'visual'; heading: string; html: string; css?: string; caption?: string; height?: number }
  /** A small reference table: properties, values, methods, what each does. */
  | { kind: 'table'; heading: string; columns: string[]; rows: string[][] }
  /** Two ways side by side: before/after, wrong/right, old/new. */
  | { kind: 'compare'; heading: string; left: { label: string; code: string; note: string }; right: { label: string; code: string; note: string } }
  /** A process in order. */
  | { kind: 'steps'; heading: string; items: { label: string; detail?: string }[] }
  /** A callout. tip: pro advice, warn: a trap, fun: a joke or fun fact that keeps it light. */
  | { kind: 'note'; tone: 'tip' | 'warn' | 'fun'; text: string };

export interface TopicQuestion {
  question: string;
  code?: string;
  options: string[];
  answer: number;
  explain: string;
}
