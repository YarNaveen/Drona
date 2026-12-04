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
    };

/** One "board" of the classroom lecture: what Drona says and what the board shows. */
export interface LectureSlide {
  id: string;
  say: string;
  board: Board;
  gesture?: 'point' | 'wave' | 'celebrate';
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
}
