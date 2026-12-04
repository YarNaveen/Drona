import type { Lesson } from '@mentor/curriculum-engine/types';

interface Props {
  lesson: Lesson;
  index: number;
  passed: string[];
  completed: boolean;
  onSelect: (index: number) => void;
}

export function StepList({ lesson, index, passed, completed, onSelect }: Props) {
  const done = passed.length;
  return (
    <nav className="steps" aria-label="Lesson steps">
      <div className="steps-head">
        <span>Steps</span>
        <span className="muted">
          {done}/{lesson.steps.length}
        </span>
      </div>
      <div className="progress" aria-hidden>
        <div className="progress-fill" style={{ width: `${(done / lesson.steps.length) * 100}%` }} />
      </div>
      <ol>
        {lesson.steps.map((s, i) => {
          const status = passed.includes(s.stepId) ? 'passed' : i === index && !completed ? 'active' : 'pending';
          return (
            <li key={s.stepId}>
              <button
                className={`step-item ${status}`}
                aria-current={status === 'active' ? 'step' : undefined}
                onClick={() => onSelect(i)}
              >
                <span className="step-dot">{status === 'passed' ? '✓' : i + 1}</span>
                <span className="step-name">{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
