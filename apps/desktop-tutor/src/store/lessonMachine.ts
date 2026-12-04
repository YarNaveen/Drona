import type { Lesson } from '@mentor/curriculum-engine/types';
import { progressKey, readLessonProgress, type LessonProgress } from '../lib/courses';
import { writeStored } from '../lib/storage';

export interface LessonState {
  lessonId: string;
  stepIds: string[];
  index: number;
  passed: string[];
  /** Live reasons the current step isn't done yet, from the verifier. */
  failures: string[];
  /** The current step just passed; the UI celebrates, then advances. */
  justPassed: boolean;
  completed: boolean;
}

export type LessonAction =
  | { type: 'progress'; stepId: string; passed: boolean; failures: string[] }
  | { type: 'confirmManual' }
  | { type: 'advance' }
  | { type: 'goto'; index: number }
  | { type: 'restart' };

export function initLessonState(lesson: Lesson): LessonState {
  const stepIds = lesson.steps.map((s) => s.stepId);
  const saved = readLessonProgress(lesson.id);
  const index = saved && saved.index >= 0 && saved.index < stepIds.length ? saved.index : 0;
  return {
    lessonId: lesson.id,
    stepIds,
    index,
    passed: saved ? saved.passed.filter((id) => stepIds.includes(id)) : [],
    failures: [],
    justPassed: false,
    // The stored flag means "finished at least once" (course progress). The UI only
    // shows the finish card if they haven't restarted to practise since.
    completed: Boolean(saved?.completed && saved.passed.length >= stepIds.length),
  };
}

export function saveLessonState(state: LessonState): void {
  const prev = readLessonProgress(state.lessonId);
  const next: LessonProgress = {
    index: state.index,
    passed: state.passed,
    // Finishing a lesson once counts, even if the student goes back to practise.
    completed: state.completed || (prev?.completed ?? false),
  };
  if (prev && prev.index === next.index && prev.completed === next.completed && prev.passed.length === next.passed.length) {
    return;
  }
  writeStored(progressKey(state.lessonId), next);
}

function markPassed(state: LessonState): LessonState {
  if (state.justPassed || state.completed) return state;
  const id = state.stepIds[state.index]!;
  return {
    ...state,
    passed: state.passed.includes(id) ? state.passed : [...state.passed, id],
    failures: [],
    justPassed: true,
  };
}

export function lessonReducer(state: LessonState, action: LessonAction): LessonState {
  switch (action.type) {
    case 'progress':
      if (action.stepId !== state.stepIds[state.index] || state.justPassed) return state;
      return action.passed ? markPassed(state) : { ...state, failures: action.failures };
    case 'confirmManual':
      return markPassed(state);
    case 'advance': {
      const next = state.index + 1;
      if (next >= state.stepIds.length) return { ...state, justPassed: false, completed: true, failures: [] };
      return { ...state, index: next, justPassed: false, failures: [] };
    }
    case 'goto':
      if (action.index < 0 || action.index >= state.stepIds.length) return state;
      return { ...state, index: action.index, justPassed: false, completed: false, failures: [] };
    case 'restart':
      return { ...state, index: 0, passed: [], failures: [], justPassed: false, completed: false };
  }
}
