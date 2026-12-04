import type { MessageMap } from '@mentor/shared-protocol';

interface Props {
  error: MessageMap['terminal.error'];
  onDismiss: () => void;
}

export function TerminalHelp({ error, onDismiss }: Props) {
  return (
    <article className="card terminal-help">
      <div className="step-meta">
        <span className="pill pill-warn">Terminal</span>
        <code className="muted">{error.commandLine}</code>
      </div>
      <h2>{error.title}</h2>
      <p>{error.fix}</p>
      {error.outputTail && (
        <details>
          <summary>Show the original error</summary>
          <pre className="code">{error.outputTail.split('\n').slice(-12).join('\n')}</pre>
        </details>
      )}
      <div className="actions">
        <span className="spacer" />
        <button className="btn btn-quiet" onClick={onDismiss}>
          Got it
        </button>
      </div>
    </article>
  );
}
