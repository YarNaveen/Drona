import { useEffect, useState, type ReactNode } from 'react';
import type { DiagramName } from '@mentor/curriculum-engine/types';

/**
 * Animated "chalk" visuals for the classroom board. Each one loops gently so
 * the student can watch the idea happen while Drona explains it.
 */
export function Diagram({ name }: { name: DiagramName }) {
  switch (name) {
    case 'web-request':
      return <WebRequest />;
    case 'html-css-js':
      return <HtmlCssJs />;
    case 'tag-anatomy':
      return <TagAnatomy />;
    case 'flex-row':
      return <FlexRow />;
    case 'justify-content':
      return <JustifyContent />;
  }
}

function useCycle(length: number, ms: number): number {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % length), ms);
    return () => clearInterval(id);
  }, [length, ms]);
  return i;
}

/* ---------------------------------------------------------------- web request */

function WebRequest() {
  return (
    <svg className="dg dg-web" viewBox="0 0 900 360" role="img" aria-label="The browser asks a server for files, the server sends them back, and the browser paints the page.">
      <defs>
        <marker id="dg-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0 0 L10 5 L0 10 z" fill="#f5f3ff" />
        </marker>
      </defs>

      {/* Browser */}
      <g className="chalk">
        <rect x="40" y="70" width="250" height="180" rx="14" />
        <line x1="40" y1="102" x2="290" y2="102" />
        <circle cx="60" cy="86" r="5" />
        <circle cx="78" cy="86" r="5" />
        <circle cx="96" cy="86" r="5" />
        <rect x="114" y="78" width="160" height="16" rx="8" className="thin" />
      </g>
      <text x="165" y="290" className="dg-label">Your browser</text>
      <g className="dg-paint">
        <rect x="56" y="114" width="218" height="26" rx="6" fill="#a78bfa" />
        <rect x="66" y="122" width="40" height="10" rx="5" fill="#f5f3ff" />
        <rect x="178" y="122" width="26" height="10" rx="5" fill="#f5f3ff" />
        <rect x="212" y="122" width="26" height="10" rx="5" fill="#f5f3ff" />
        <rect x="244" y="122" width="22" height="10" rx="5" fill="#f5f3ff" />
        <rect x="56" y="152" width="150" height="14" rx="7" fill="#fde68a" />
        <rect x="56" y="176" width="200" height="10" rx="5" fill="#e9e5f8" opacity="0.7" />
        <rect x="56" y="194" width="180" height="10" rx="5" fill="#e9e5f8" opacity="0.7" />
        <rect x="56" y="212" width="120" height="10" rx="5" fill="#e9e5f8" opacity="0.7" />
      </g>

      {/* Internet */}
      <g className="chalk dashed">
        <path d="M330 160 Q450 110 570 160" markerEnd="url(#dg-arrow)" />
        <path d="M570 200 Q450 250 330 200" markerEnd="url(#dg-arrow)" />
      </g>
      <text x="450" y="110" className="dg-small">the internet</text>

      {/* Server */}
      <g className="chalk">
        <rect x="620" y="60" width="200" height="200" rx="14" />
        {[90, 140, 190].map((y) => (
          <g key={y}>
            <rect x="640" y={y} width="160" height="36" rx="8" className="thin" />
            <circle cx="780" cy={y + 18} r="5" className="led" />
          </g>
        ))}
      </g>
      <text x="720" y="290" className="dg-label">A server</text>

      {/* Request packet */}
      <g className="dg-packet dg-req">
        <rect x="-62" y="-17" width="124" height="34" rx="17" fill="#fde68a" />
        <text x="0" y="6" className="dg-chip" fill="#3b2b5e">GET /</text>
      </g>
      {/* Files coming back */}
      <g className="dg-packet dg-res">
        <rect x="-74" y="-17" width="148" height="34" rx="8" fill="#a7f3d0" />
        <text x="0" y="6" className="dg-chip" fill="#064e3b">index.html</text>
      </g>
      <g className="dg-packet dg-res2">
        <rect x="-74" y="-17" width="148" height="34" rx="8" fill="#bfdbfe" />
        <text x="0" y="6" className="dg-chip" fill="#1e3a8a">styles.css</text>
      </g>

      <g className="dg-steps">
        <text x="450" y="330" className="dg-step s1">1 · Browser asks</text>
        <text x="450" y="330" className="dg-step s2">2 · Server sends text files</text>
        <text x="450" y="330" className="dg-step s3">3 · Browser paints the page</text>
      </g>
    </svg>
  );
}

/* ---------------------------------------------------------------- html css js */

function House({ stage }: { stage: 'html' | 'css' | 'js' }) {
  return (
    <svg viewBox="0 0 200 170" className={`dg-house ${stage}`} aria-hidden>
      <path className="roof" d="M20 80 L100 18 L180 80 Z" />
      <rect className="walls" x="38" y="80" width="124" height="80" />
      <rect className="door" x="88" y="112" width="26" height="48" />
      <rect className="win w1" x="52" y="96" width="26" height="22" />
      <rect className="win w2" x="124" y="96" width="26" height="22" />
      {stage === 'js' && (
        <g className="bolt">
          <path d="M168 22 L156 46 L168 46 L158 70 L184 38 L171 38 L180 22 Z" />
        </g>
      )}
    </svg>
  );
}

function HtmlCssJs() {
  const cols: { stage: 'html' | 'css' | 'js'; lang: string; job: string; like: string; code: string }[] = [
    { stage: 'html', lang: 'HTML', job: 'Structure', like: 'walls and rooms', code: '<nav> … </nav>' },
    { stage: 'css', lang: 'CSS', job: 'Design', like: 'paint and furniture', code: 'nav { display: flex }' },
    { stage: 'js', lang: 'JavaScript', job: 'Behaviour', like: 'the electricity', code: "button.onclick = …" },
  ];
  return (
    <div className="dg dg-trio" role="img" aria-label="HTML is the structure, CSS is the design, JavaScript is the behaviour.">
      {cols.map((c, i) => (
        <div key={c.stage} className={`trio-col ${c.stage}`} style={{ animationDelay: `${i * 0.9}s` }}>
          <House stage={c.stage} />
          <strong>{c.lang}</strong>
          <span className="trio-job">{c.job}</span>
          <small>like {c.like}</small>
          <code>{c.code}</code>
        </div>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- tag anatomy */

function TagAnatomy() {
  const parts: { text: ReactNode; label: string; cls: string }[] = [
    { text: '<a', label: 'opening tag', cls: 'p-open' },
    { text: ' href="about.html"', label: 'attribute: where it goes', cls: 'p-attr' },
    { text: '>', label: '', cls: 'p-open' },
    { text: 'About', label: 'what people click', cls: 'p-text' },
    { text: '</a>', label: 'closing tag (note the /)', cls: 'p-close' },
  ];
  const active = useCycle(5, 2200);
  const focus = [0, 1, 3, 4][active % 4]!;
  return (
    <div className="dg dg-anatomy" role="img" aria-label='An anchor tag: opening tag a, attribute href equals about.html, the text About, and the closing tag.'>
      <div className="anat-code">
        {parts.map((p, i) => (
          <span key={i} className={`anat-part ${p.cls} ${i === focus || (i === 2 && focus === 0) ? 'on' : ''}`}>
            {p.text}
            {p.label && (
              <span className={`anat-label ${i % 2 ? 'below' : 'above'}`} style={{ animationDelay: `${i * 0.45}s` }}>
                {p.label}
              </span>
            )}
          </span>
        ))}
      </div>
      <div className="anat-result">
        <span>In the browser:</span> <a href="#" onClick={(e) => e.preventDefault()}>About</a>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- flexbox */

const LINKS = ['Home', 'About', 'Contact'];

function FlexRow() {
  const mode = useCycle(2, 2600);
  const flex = mode === 1;
  return (
    <div className="dg dg-flex" role="img" aria-label="Without flex the links stack in a column; with display flex they sit in a row.">
      <code className={`flex-code ${flex ? 'on' : ''}`}>
        nav {'{'} display: <b>{flex ? 'flex' : 'block'}</b>; {'}'}
      </code>
      <div className="flex-stage">
        <span className="flex-tag">&lt;nav&gt;</span>
        {LINKS.map((l, i) => (
          <span key={l} className="flex-item" style={{ transform: flex ? `translate(${24 + i * 170}px, 30px)` : `translate(24px, ${30 + i * 58}px)` }}>
            {l}
          </span>
        ))}
      </div>
      <p className="dg-caption">{flex ? 'display: flex → children line up in a row' : 'By default → links stack like a list'}</p>
    </div>
  );
}

const JUSTIFY = ['flex-start', 'center', 'space-between'] as const;

function JustifyContent() {
  const i = useCycle(JUSTIFY.length, 2600);
  const mode = JUSTIFY[i]!;
  const W = 720;
  const item = 140;
  const free = W - item * 3;
  const xs =
    mode === 'flex-start'
      ? [0, item, item * 2]
      : mode === 'center'
        ? [free / 2, free / 2 + item, free / 2 + item * 2]
        : [0, item + free / 2, W - item];
  return (
    <div className="dg dg-justify" role="img" aria-label="justify-content flex-start packs links left, center puts them in the middle, space-between spreads them to the edges.">
      <div className="justify-tabs">
        {JUSTIFY.map((m) => (
          <span key={m} className={m === mode ? 'on' : ''}>
            {m}
          </span>
        ))}
      </div>
      <div className="justify-stage" style={{ width: W + 24 }}>
        {LINKS.map((l, k) => (
          <span key={l} className="flex-item" style={{ transform: `translateX(${xs[k]! + 12}px)`, width: item - 12 }}>
            {l}
          </span>
        ))}
        {mode === 'space-between' && <span className="free-space" aria-hidden />}
      </div>
      <code className="flex-code on">
        justify-content: <b>{mode}</b>;
      </code>
    </div>
  );
}
