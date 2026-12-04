import type { LookDirection } from '@mentor/mentor-bot';

/** Extension -> mentor panel. */
export type ToPanel =
  | {
      type: 'say';
      mode: 'tour' | 'lesson' | 'idle';
      title: string;
      text: string;
      code?: string;
      look: LookDirection;
      gesture?: 'wave' | 'celebrate';
      step?: { index: number; total: number };
    }
  | { type: 'celebrate'; text: string };

/** Mentor panel -> extension. */
export type FromPanel =
  | { type: 'ready' }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'endTour' }
  | { type: 'startTour' };
