import { useLayoutEffect, useRef } from 'react';
import type { Board } from '@mentor/curriculum-engine/types';
import { Diagram } from './diagrams';

/** Board content, laid out on a fixed 1000×555 surface and scaled onto the 3D board. */
export const BOARD_W = 1000;
export const BOARD_H = 555;

/** For question boards: the student's pick, and how to make one. */
interface Interactive {
  code?: string;
  picked?: number;
  onPick?: (i: number) => void;
  waiting?: boolean;
}

export function BoardView({ board, sentence, ...ask }: { board: Board; sentence: number } & Interactive) {
  return (
    <div className={`board-surface kind-${board.kind}`}>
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
          <FitBody>
            <BoardBody board={board} sentence={sentence} ask={ask} />
          </FitBody>
        </>
      )}
    </div>
  );
}

/**
 * The board never scrolls and never clips: if a slide has more on it than fits,
 * it is shrunk (never below 60%) until it does.
 */
function FitBody({ children }: { children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const o = outer.current;
    const i = inner.current;
    if (!o || !i) return;
    const fit = () => {
      i.style.setProperty('zoom', '1');
      const need = Math.max(i.scrollHeight / o.clientHeight, i.scrollWidth / o.clientWidth);
      if (need > 1.01) i.style.setProperty('zoom', String(Math.max(0.6, 1 / need)));
    };
    fit();
    void document.fonts?.ready.then(fit);
  });
  return (
    <div className="b-body" ref={outer}>
      <div className="b-fit" ref={inner}>
        {children}
      </div>
    </div>
  );
}

/** A small page for the board's browser frame: fragments get a plain, readable default style. */
function previewDoc(src: string): string {
  if (/<html[\s>]/i.test(src)) return src;
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{margin:0;padding:14px;font:16px/1.5 system-ui,sans-serif;color:#1c1830;background:#fff}</style></head><body>${src}</body></html>`;
}

function BoardBody({ board, sentence, ask = {} }: { board: Exclude<Board, { kind: 'title' }>; sentence: number; ask?: Interactive }) {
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
    case 'live': {
      const lines = board.code.split('\n');
      const notes = board.notes ?? [];
      const active = notes.length ? notes[Math.min(sentence, notes.length - 1)] : undefined;
      return (
        <div className="b-live">
          <div className="b-live-code">
            <pre aria-label={`${board.language} code`}>
              {lines.map((l, i) => (
                <span key={i} className={`b-line ${active?.line === i + 1 ? 'on' : ''}`}>
                  <span className="b-ln">{i + 1}</span>
                  {l || ' '}
                </span>
              ))}
            </pre>
            {active && (
              <p className="b-live-note" key={active.line}>
                <span>L{active.line}</span> {active.text}
              </p>
            )}
          </div>
          <span className="b-live-arrow" aria-hidden>
            →
          </span>
          <div className="b-browser">
            <div className="b-browser-bar" aria-hidden>
              <i />
              <i />
              <i />
              <span>what you see</span>
            </div>
            <iframe title="Result in the browser" sandbox="allow-scripts" srcDoc={previewDoc(board.preview)} />
          </div>
        </div>
      );
    }
    case 'analogy':
      return (
        <div className="b-analogy">
          <div className={`b-cards n${board.items.length}`}>
            {board.items.map((it, i) => (
              <div key={it.title} className={`b-card ${i === Math.min(sentence, board.items.length) - 1 ? 'on' : ''}`} style={{ animationDelay: `${0.3 + i * 0.45}s` }}>
                <span className="b-emoji" aria-hidden>
                  {it.icon}
                </span>
                <strong>{it.title}</strong>
                <p>{it.text}</p>
              </div>
            ))}
          </div>
          {board.punchline && (
            <p className="b-punch" style={{ animationDelay: `${0.5 + board.items.length * 0.45}s` }}>
              {board.punchline}
            </p>
          )}
        </div>
      );
    case 'steps': {
      const at = Math.min(sentence, board.items.length - 1);
      return (
        <ol className="b-steps">
          {board.items.map((it, i) => (
            <li key={it.label} className={i < at ? 'done' : i === at ? 'on' : 'later'}>
              <span className="b-step-icon" aria-hidden>
                {it.icon ?? i + 1}
              </span>
              <strong>{it.label}</strong>
              {it.detail && <small>{it.detail}</small>}
            </li>
          ))}
        </ol>
      );
    }
    case 'visual': {
      // Magnify the drawing as much as the board allows (it was drawn ~600px wide).
      const h = board.height ?? 220;
      const zoom = Math.min(1.5, 350 / h);
      return (
        <div className="b-visual">
          {/* Pictures are drawn for a ~600px frame; show them magnified so the class can read them. */}
          <div className="b-visual-frame" style={{ width: 600 * zoom, height: h * zoom }}>
            <iframe style={{ width: 600, height: h, transform: `scale(${zoom})` }} title={board.heading} sandbox="" srcDoc={`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;font-family:system-ui,sans-serif;background:#fff}</style>${board.css ? `<style>${board.css}</style>` : ''}</head><body>${board.html}</body></html>`} />
          </div>
          {board.caption && <p className="b-caption">{board.caption}</p>}
        </div>
      );
    }
    case 'table': {
      // The row Drona is reading lights up (sentence 0 is the introduction).
      const on = sentence - 1;
      return (
        <table className="b-table">
          <thead>
            <tr>
              {board.columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {board.rows.map((r, i) => (
              <tr key={i} className={i === on ? 'on' : ''} style={{ animationDelay: `${0.3 + i * 0.2}s` }}>
                {r.map((cell, j) => (
                  <td key={j}>{j === 0 ? <code>{cell}</code> : cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    }
    case 'quiz': {
      const answered = ask.picked !== undefined;
      // Interactive boards reveal when the student answers; others when Drona says so.
      const reveal = ask.onPick ? answered : sentence >= 1;
      const canPick = !!ask.onPick && !answered;
      return (
        <div className={`b-quiz ${reveal ? 'revealed' : ''} ${canPick ? 'pickable' : ''} ${ask.waiting ? 'waiting' : ''}`}>
          <p className="b-q">{board.question}</p>
          {ask.code && <pre className="b-q-code">{ask.code}</pre>}
          <ol className="b-options">
            {board.options.map((o, i) => {
              const state = reveal ? (i === board.answer ? 'right' : i === ask.picked ? 'picked-wrong' : 'wrong') : '';
              return (
                <li key={o} className={state} style={{ animationDelay: `${0.3 + i * 0.25}s` }}>
                  {canPick ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        ask.onPick!(i);
                      }}
                    >
                      <span>{String.fromCharCode(65 + i)}</span>
                      <code>{o}</code>
                    </button>
                  ) : (
                    <>
                      <span>{String.fromCharCode(65 + i)}</span>
                      <code>{o}</code>
                      {reveal && i === board.answer && <b aria-label="correct"> ✓</b>}
                      {reveal && i === ask.picked && i !== board.answer && <b aria-label="your answer"> ✗</b>}
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="b-explain">{reveal ? board.explain : canPick ? (ask.waiting ? 'Your turn! Tap an answer. 👆' : 'Listen to the question… 🤔') : 'Think about it… 🤔'}</p>
        </div>
      );
    }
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
