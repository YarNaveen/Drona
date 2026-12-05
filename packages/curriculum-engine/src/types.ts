import type { Check } from '@mentor/shared-protocol';

export type TargetApp = 'vscode' | 'browser' | 'terminal' | 'os';

export interface LessonStep {
  stepId: string;
  title: string;
  /** What the student should do, in one or two plain sentences. */
  instruction: string;
  targetApp: TargetApp;
  /** VS Code command id or accessibility id of the UI element to spotlight. */
  uiTarget?: string;
  /** Workspace-relative file this step is about. */
  file?: string;
  /** Fallback line to highlight when the verifier can't locate a better one. */
  line?: number;
  expectedCode?: string;
  whyTitle: string;
  whyExplanation: string;
  check: Check;
}

export interface CourseModule {
  title: string;
  days: number;
  topics: string[];
}

export interface Course {
  id: string;
  title: string;
  tagline: string;
  category: 'Web' | 'Backend' | 'Mobile' | 'Data';
  level: 'Beginner' | 'Intermediate';
  durationDays: number;
  minutesPerDay: number;
  project: string;
  tools: string[];
  accent: string;
  /** Lesson ids in day order; days without a lesson yet are still in production. */
  lessonIds: string[];
  modules: CourseModule[];
}

/** Named animated visuals the classroom board knows how to draw. */
export type DiagramName = 'web-request' | 'html-css-js' | 'tag-anatomy' | 'flex-row' | 'justify-content';

export type Board =
  | { kind: 'title'; heading: string; sub?: string }
  | { kind: 'bullets'; heading: string; items: string[] }
  | { kind: 'code'; heading: string; language: 'html' | 'css' | 'js'; code: string; notes?: { line: number; text: string }[] }
  | { kind: 'diagram'; heading: string; diagram: DiagramName; caption?: string }
  | {
      kind: 'compare';
      heading: string;
      left: { label: string; code: string; caption: string };
      right: { label: string; code: string; caption: string };
    }
  /** Code on the left, what the browser shows on the right (rendered live). */
  | {
      kind: 'live';
      heading: string;
      language: 'html' | 'css' | 'js';
      code: string;
      /** A full HTML page or a body fragment, rendered in a sandboxed frame. */
      preview: string;
      notes?: { line: number; text: string }[];
    }
  /** Real-world comparisons, one emoji card each: the "spoon-feeding" board. */
  | { kind: 'analogy'; heading: string; items: { icon: string; title: string; text: string }[]; punchline?: string }
  /** A process, left to right, revealed one step per sentence. */
  | { kind: 'steps'; heading: string; items: { icon?: string; label: string; detail?: string }[] }
  /** A picture drawn in HTML/CSS (a diagram or an illustrated idea), shown full size. */
  | { kind: 'visual'; heading: string; html: string; css?: string; caption?: string; /** Drawn for this height (px) at 600px wide. */ height?: number }
  /** A small reference table; rows appear one by one as Drona reads them. */
  | { kind: 'table'; heading: string; columns: string[]; rows: string[][] }
  /** A quick question; the answer is revealed on the second sentence. */
  | { kind: 'quiz'; heading: string; question: string; options: string[]; answer: number; explain: string };

/** One "board" of the classroom lecture: what Drona says and what the board shows. */
export interface LectureSlide {
  id: string;
  say: string;
  board: Board;
  gesture?: 'point' | 'wave' | 'celebrate';
}

/** Practice after class, checked the same way as steps but with no code given away. */
export interface HomeworkTask {
  id: string;
  /** What to build, in plain words. */
  text: string;
  /** A nudge shown when the student asks for help (not the answer). */
  hint: string;
  file?: string;
  check: Check;
}

export interface Homework {
  title: string;
  brief: string;
  tasks: HomeworkTask[];
}

/**
 * One multiple-choice question for the question bank: Quiz and Exam pages, and
 * "Drona asks you a question" moments in class.
 */
export interface PracticeQuestion {
  /** kebab-case, unique within the lesson. */
  id: string;
  /** ≤ 140 chars, plain text; may reference code in backticks. */
  question: string;
  /** Optional short snippet shown under the question (≤ 8 lines, ≤ 56 chars per line). */
  code?: string;
  /** 3–4 options, each ≤ 70 chars, exactly one correct. */
  options: string[];
  /** Index of the correct option. */
  answer: number;
  /** ≤ 220 chars, spoken aloud: why the right answer is right (and the trap). No markdown. */
  explain: string;
  level: 'easy' | 'medium' | 'hard';
  /**
   * 'recap': good for "remember yesterday?" at the start of the NEXT class.
   * 'during': good to ask mid-lecture in THIS class.
   */
  ask?: 'recap' | 'during';
}

export interface Lesson {
  id: string;
  track: string;
  day: number;
  title: string;
  summary: string;
  durationMinutes: number;
  /** Classroom lecture shown before the hands-on lab. */
  lecture?: LectureSlide[];
  steps: LessonStep[];
  /** Files the Code Lab starts with (e.g. yesterday's project), path -> contents. */
  starter?: Record<string, string>;
  /** Finished files after every step and homework task. Tests check every check passes on it. */
  solution?: Record<string, string>;
  homework?: Homework;
  /** Question bank for quizzes, exams and in-class questions about this lesson. */
  practice?: PracticeQuestion[];
}
