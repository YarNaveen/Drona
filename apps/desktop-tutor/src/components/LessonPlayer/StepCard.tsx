import type { LessonStep } from '@mentor/curriculum-engine/types';

interface Props {
  step: LessonStep;
  number: number;
  total: number;
  failures: string[];
  justPassed: boolean;
  vscodeConnected: boolean;
  onConfirm: () => void;
  onSkip: () => void;
  onBack?: () => void;
  onShowMe?: () => void;
}

const APP_LABEL: Record<LessonStep['targetApp'], string> = {
  vscode: 'VS Code',
  browser: 'Browser',
  terminal: 'Terminal',
  os: 'Your computer',
};

export function StepCard(props: Props) {
  const { step, number, total, failures, justPassed, vscodeConnected } = props;
  const manual = step.check.kind === 'manual';
  const auto = !manual;

  return (
    <article className={`card step-card ${justPassed ? 'is-passed' : ''}`}>
      <div className="step-meta">
        <span className="pill">{APP_LABEL[step.targetApp]}</span>
        {step.file && <span className="pill pill-file">{step.file}</span>}
        <span className="muted">
          Step {number} of {total}
        </span>
      </div>

      <h1 className="step-title">{step.title}</h1>
      <p className="instruction">{step.instruction}</p>

      {step.expectedCode && <pre className="code">{step.expectedCode}</pre>}

      <aside className="why">
        <div className="why-title">{step.whyTitle}</div>
        <p>{step.whyExplanation}</p>
      </aside>

      <div className="check-status" aria-live="polite">
        {justPassed ? (
          <span className="ok">✓ Nice, that's it. Moving on…</span>
        ) : auto && !vscodeConnected ? (
          <span className="muted">I'll check this automatically once VS Code is connected.</span>
        ) : auto && failures.length > 0 ? (
          <ul className="failures">
            {failures.map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        ) : auto ? (
          <span className="muted">
            <span className="pulse" aria-hidden /> Watching your editor. This step unlocks as soon as it's right.
          </span>
        ) : null}
      </div>

      <div className="actions">
        {manual && (
          <button className="btn" onClick={props.onConfirm} disabled={justPassed}>
            I did it
          </button>
        )}
        {props.onShowMe && (
          <button className="btn btn-ghost" onClick={props.onShowMe}>
            Show me in VS Code
          </button>
        )}
        <span className="spacer" />
        {props.onBack && (
          <button className="btn btn-quiet" onClick={props.onBack}>
            Back
          </button>
        )}
        <button className="btn btn-quiet" onClick={props.onSkip} disabled={justPassed}>
          Skip
        </button>
      </div>
    </article>
  );
}
