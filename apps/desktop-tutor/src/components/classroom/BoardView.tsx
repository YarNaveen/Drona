import type { Board } from '@mentor/curriculum-engine/types';
import { Diagram } from './diagrams';

/** Board content, laid out on a fixed 1000×555 surface and scaled onto the 3D board. */
export const BOARD_W = 1000;
export const BOARD_H = 555;

export function BoardView({ board, sentence }: { board: Board; sentence: number }) {
  return (
    <div className={`board-surface b-${board.kind}`}>
      {board.kind === 'title' ? (
        <div className="b-title-wrap">
          <span className="b-kicker">Today's class</span>
          <h2 className="b-title chalk-write">{board.heading}</h2>
          {board.sub && <p className="b-sub">{board.sub}</p>}
          <svg className="b-underline" viewBox="0 0 400 20" aria-hidden>
            <path d="M4 14 C 100 4, 300 4, 396 12" />
          </svg>
        </div>
      ) : (
        <>
          <h2 className="b-heading chalk-write">{board.heading}</h2>
          <div className="b-body">
            <BoardBody board={board} sentence={sentence} />
          </div>
        </>
      )}
    </div>
  );
}

function BoardBody({ board, sentence }: { board: Exclude<Board, { kind: 'title' }>; sentence: number }) {
  switch (board.kind) {
    case 'bullets':
      return (
        <ul className="b-bullets">
          {board.items.map((item, i) => (
            <li key={item} style={{ animationDelay: `${0.4 + i * 0.55}s` }}>
              <span className="b-tick" aria-hidden>
                {i + 1}
              </span>
              {item}
            </li>
          ))}
        </ul>
      );
    case 'diagram':
      return (
        <div className="b-diagram">
          <Diagram name={board.diagram} />
          {board.caption && <p className="b-caption">{board.caption}</p>}
        </div>
      );
    case 'compare':
      return (
        <div className="b-compare">
          {([board.left, board.right] as const).map((side, i) => (
            <div key={side.label} className={`b-side ${i ? 'good' : ''}`} style={{ animationDelay: `${0.3 + i * 0.8}s` }}>
              <span className="b-side-label">{side.label}</span>
              <pre>{side.code}</pre>
              <p>{side.caption}</p>
            </div>
          ))}
          <span className="b-vs" aria-hidden>
            vs
          </span>
        </div>
      );
    case 'code': {
      const lines = board.code.split('\n');
      const notes = board.notes ?? [];
      const active = notes.length ? notes[Math.min(sentence, notes.length - 1)] : undefined;
      return (
        <div className="b-code">
          <pre aria-label={`${board.language} code`}>
            {lines.map((l, i) => (
              <span key={i} className={`b-line ${active?.line === i + 1 ? 'on' : ''}`}>
                <span className="b-ln">{i + 1}</span>
                {l || ' '}
              </span>
            ))}
          </pre>
          {notes.length > 0 && (
            <ol className="b-notes">
              {notes.map((n) => (
                <li key={n.line} className={n === active ? 'on' : ''}>
                  <span>L{n.line}</span> {n.text}
                </li>
              ))}
            </ol>
          )}
        </div>
      );
    }
  }
}
