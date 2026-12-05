import { useMemo, useState, type ReactNode } from 'react';
import { CaseSensitive, Check, ChevronDown, ChevronRight, GitCommitHorizontal, Play, Regex, Replace, WholeWord } from 'lucide-react';
import { FileIcon } from './vsIcons';

type Files = Record<string, string>;

/** The title row every side bar view has: "SEARCH", "SOURCE CONTROL", … */
export function ViewHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="ex-head">
      <span>{title}</span>
      <span className="ex-head-actions">{children}</span>
    </div>
  );
}

/** A collapsible section inside a view (OUTLINE, TIMELINE, CHANGES…). */
export function Section({ title, defaultOpen = true, count, children }: { title: string; defaultOpen?: boolean; count?: number; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`vs-section ${open ? 'open' : ''}`}>
      <button className="vs-section-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        <strong>{title}</strong>
        {count !== undefined && count > 0 && <span className="vs-badge">{count}</span>}
      </button>
      {open && <div className="vs-section-body">{children}</div>}
    </div>
  );
}

// ------------------------------------------------------------------ Search
export interface SearchHit {
  file: string;
  line: number;
  column: number;
  length: number;
}

export function SearchView({ files, onOpen, onReplaceAll }: { files: Files; onOpen: (hit: SearchHit) => void; onReplaceAll: (query: RegExp, replacement: string) => void }) {
  const [query, setQuery] = useState('');
  const [replace, setReplace] = useState('');
  const [showReplace, setShowReplace] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [whole, setWhole] = useState(false);
  const [regex, setRegex] = useState(false);

  const re = useMemo(() => {
    if (!query) return null;
    try {
      const src = regex ? query : query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(whole ? `\\b${src}\\b` : src, matchCase ? 'g' : 'gi');
    } catch {
      return null;
    }
  }, [query, matchCase, whole, regex]);

  const results = useMemo(() => {
    if (!re) return [];
    const out: { file: string; hits: (SearchHit & { text: string })[] }[] = [];
    for (const file of Object.keys(files).sort()) {
      const hits: (SearchHit & { text: string })[] = [];
      files[file]!.split('\n').forEach((text, i) => {
        re.lastIndex = 0;
        let m: RegExpExecArray | null;
        while ((m = re.exec(text)) && hits.length < 500) {
          if (!m[0].length) {
            re.lastIndex++;
            continue;
          }
          hits.push({ file, line: i + 1, column: m.index + 1, length: m[0].length, text });
        }
      });
      if (hits.length) out.push({ file, hits });
    }
    return out;
  }, [re, files]);
  const total = results.reduce((n, r) => n + r.hits.length, 0);

  return (
    <>
      <ViewHead title="Search" />
      <div className="vs-search">
        <div className="vs-search-row">
          <button className="vs-search-toggle" onClick={() => setShowReplace(!showReplace)} aria-label="Toggle Replace" aria-expanded={showReplace}>
            {showReplace ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
          </button>
          <div className="vs-search-inputs">
            <div className="vs-input">
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" aria-label="Search" autoFocus />
              <button className={matchCase ? 'on' : ''} onClick={() => setMatchCase(!matchCase)} title="Match Case" aria-pressed={matchCase}>
                <CaseSensitive size={16} />
              </button>
              <button className={whole ? 'on' : ''} onClick={() => setWhole(!whole)} title="Match Whole Word" aria-pressed={whole}>
                <WholeWord size={16} />
              </button>
              <button className={regex ? 'on' : ''} onClick={() => setRegex(!regex)} title="Use Regular Expression" aria-pressed={regex}>
                <Regex size={15} />
              </button>
            </div>
            {showReplace && (
              <div className="vs-input">
                <input value={replace} onChange={(e) => setReplace(e.target.value)} placeholder="Replace" aria-label="Replace" />
                <button onClick={() => re && onReplaceAll(re, replace)} title="Replace All" disabled={!total}>
                  <Replace size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
        {query && <p className="vs-search-summary">{re ? `${total} result${total === 1 ? '' : 's'} in ${results.length} file${results.length === 1 ? '' : 's'}` : 'Invalid regular expression'}</p>}
        {!query && <p className="vs-search-summary muted">Type a word to find it in every file of your project. Tip: Ctrl+Shift+F opens this view.</p>}
        <ul className="vs-results">
          {results.map((r) => (
            <li key={r.file}>
              <div className="vs-result-file">
                <ChevronDown size={14} />
                <FileIcon name={r.file} />
                <span>{r.file}</span>
                <span className="vs-badge">{r.hits.length}</span>
              </div>
              {r.hits.slice(0, 60).map((h) => {
                const start = Math.max(0, h.column - 1 - 18);
                const pre = h.text.slice(start, h.column - 1).trimStart();
                return (
                  <button key={`${h.line}:${h.column}`} className="vs-result-hit" onClick={() => onOpen(h)}>
                    {start > 0 && '…'}
                    {pre}
                    <mark>{h.text.substr(h.column - 1, h.length)}</mark>
                    {h.text.slice(h.column - 1 + h.length, h.column - 1 + h.length + 60)}
                  </button>
                );
              })}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Source Control
export interface Commit {
  id: string;
  message: string;
  at: number;
  files: number;
}

export function ScmView({ files, base, commits, onCommit, onOpen }: { files: Files; base: Files; commits: Commit[]; onCommit: (message: string) => void; onOpen: (file: string) => void }) {
  const [message, setMessage] = useState('');
  const last = commits[0];
  // Changes since the last commit (or since the class started).
  const changes = useMemo(() => {
    const out: { file: string; kind: 'M' | 'U' | 'D' }[] = [];
    for (const f of Object.keys(files).sort()) {
      if (!(f in base)) out.push({ file: f, kind: 'U' });
      else if (base[f] !== files[f]) out.push({ file: f, kind: 'M' });
    }
    for (const f of Object.keys(base)) if (!(f in files)) out.push({ file: f, kind: 'D' });
    return out;
  }, [files, base]);
  const commit = () => {
    if (!changes.length) return;
    onCommit(message.trim() || `Update ${changes.map((c) => c.file).join(', ')}`);
    setMessage('');
  };
  return (
    <>
      <ViewHead title="Source Control" />
      <div className="vs-scm">
        <textarea
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Message (Ctrl+Enter to commit on 'main')"
          rows={2}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey) commit();
          }}
          aria-label="Commit message"
        />
        <button className="vs-btn primary wide" onClick={commit} disabled={!changes.length}>
          <Check size={15} /> Commit
        </button>
        <p className="vs-hint">A commit is a saved checkpoint of your project with a note about what changed. Real Git arrives on Day 27; this works the same way.</p>
      </div>
      <Section title="Changes" count={changes.length}>
        {changes.length === 0 && <p className="vs-empty">No changes since {last ? 'your last commit' : 'the class started'}.</p>}
        <ul className="vs-changes">
          {changes.map((c) => (
            <li key={c.file}>
              <button onClick={() => c.kind !== 'D' && onOpen(c.file)}>
                <FileIcon name={c.file} />
                <span className={c.kind === 'D' ? 'strike' : ''}>{c.file}</span>
                <span className={`vs-scm-kind k-${c.kind}`}>{c.kind}</span>
              </button>
            </li>
          ))}
        </ul>
      </Section>
      <Section title="Graph" defaultOpen={commits.length > 0}>
        {commits.length === 0 && <p className="vs-empty">No commits yet.</p>}
        <ul className="vs-graph">
          {commits.map((c) => (
            <li key={c.id}>
              <GitCommitHorizontal size={15} />
              <span className="vs-graph-msg">{c.message}</span>
              <span className="vs-graph-time">{new Date(c.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Run and Debug
export function RunView({ previewOpen, onPreview, onDebugConsole, onCheck }: { previewOpen: boolean; onPreview: () => void; onDebugConsole: () => void; onCheck: () => void }) {
  return (
    <>
      <ViewHead title="Run and Debug" />
      <div className="vs-run">
        <button className="vs-btn primary wide" onClick={onPreview}>
          <Play size={15} /> {previewOpen ? 'Stop Live Preview' : 'Run with Live Preview'}
        </button>
        <p>Runs index.html in the built-in browser and reloads it every time you type.</p>
        <button className="vs-btn wide" onClick={onDebugConsole}>
          Open Debug Console
        </button>
        <p>
          Anything your JavaScript prints with <code>console.log()</code>, and every error, shows up in the Debug Console.
        </p>
        <button className="vs-btn wide" onClick={onCheck}>
          Show me today’s step
        </button>
      </div>
    </>
  );
}

// ------------------------------------------------------------------ Extensions
const EXTENSIONS = [
  { name: 'Drona Mentor', by: 'Drona', desc: 'Explains every line, catches mistakes, checks your steps.', icon: '🤖', on: true },
  { name: 'Live Preview', by: 'Microsoft', desc: 'Hosts a local server to preview your web pages.', icon: '🌐', on: true },
  { name: 'Emmet', by: 'Built-in', desc: 'Type ! then Tab for a full HTML page. ul>li*3 for a list.', icon: '⚡', on: true },
  { name: 'HTML CSS Support', by: 'ecmel', desc: 'Class and id suggestions in HTML from your CSS.', icon: '🎨', on: true },
  { name: 'Prettier - Code formatter', by: 'Prettier', desc: 'Formats your code the same way every time. Try Shift+Alt+F.', icon: '✨', on: true },
  { name: 'GitLens', by: 'GitKraken', desc: 'See who changed each line and why. Install it in your own VS Code later.', icon: '🔍', on: false },
];

export function ExtensionsView() {
  const [q, setQ] = useState('');
  const list = EXTENSIONS.filter((e) => (e.name + e.desc).toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <ViewHead title="Extensions" />
      <div className="vs-search">
        <div className="vs-input">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Extensions in Marketplace" aria-label="Search extensions" />
        </div>
      </div>
      <Section title="Installed" count={list.filter((e) => e.on).length}>
        <ul className="vs-exts">
          {list.map((e) => (
            <li key={e.name} className={e.on ? '' : 'off'}>
              <span className="vs-ext-icon" aria-hidden>
                {e.icon}
              </span>
              <span className="vs-ext-main">
                <strong>{e.name}</strong>
                <span>{e.desc}</span>
                <small>{e.by}</small>
              </span>
              {!e.on && <span className="vs-ext-tag">Recommended</span>}
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

// ------------------------------------------------------------------ Outline
export interface Symbol {
  name: string;
  kind: 'tag' | 'rule' | 'fn' | 'var' | 'media';
  line: number;
  depth: number;
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** A quick outline of a file: HTML elements, CSS rules, JS functions. Good enough for a beginner's files. */
export function outline(text: string, lang: string): Symbol[] {
  const out: Symbol[] = [];
  const lines = text.split('\n');
  if (lang === 'html') {
    let depth = 0;
    lines.forEach((l, i) => {
      for (const m of l.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>/g)) {
        const [, close, tag, attrs, self] = m;
        const t = tag!.toLowerCase();
        if (close) {
          depth = Math.max(0, depth - 1);
          continue;
        }
        if (['html', 'head', 'body', 'header', 'nav', 'main', 'section', 'footer', 'article', 'aside', 'form', 'ul', 'ol', 'div', 'h1', 'h2', 'h3', 'script', 'style', 'title', 'button', 'a', 'img', 'p', 'li', 'input', 'label'].includes(t)) {
          const id = /\bid=["']([^"']+)/.exec(attrs!)?.[1];
          const cls = /\bclass=["']([^"']+)/.exec(attrs!)?.[1];
          out.push({ name: `${t}${id ? '#' + id : ''}${cls ? '.' + cls.trim().split(/\s+/).join('.') : ''}`, kind: 'tag', line: i + 1, depth });
        }
        if (!self && !VOID.has(t)) depth++;
      }
    });
  } else if (lang === 'css') {
    let depth = 0;
    lines.forEach((l, i) => {
      const m = /^\s*([^{}]+?)\s*\{/.exec(l);
      if (m) out.push({ name: m[1]!, kind: m[1]!.startsWith('@') ? 'media' : 'rule', line: i + 1, depth });
      depth += (l.match(/\{/g)?.length ?? 0) - (l.match(/\}/g)?.length ?? 0);
      depth = Math.max(0, depth);
    });
  } else if (lang === 'javascript') {
    lines.forEach((l, i) => {
      const fn = /\bfunction\s+([\w$]+)/.exec(l) ?? /\b(?:const|let)\s+([\w$]+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|[\w$]+)\s*=>/.exec(l);
      if (fn) out.push({ name: `${fn[1]}()`, kind: 'fn', line: i + 1, depth: /^\s/.test(l) ? 1 : 0 });
      else {
        const v = /^(?:const|let|var)\s+([\w$]+)/.exec(l);
        if (v) out.push({ name: v[1]!, kind: 'var', line: i + 1, depth: 0 });
      }
    });
  }
  return out.slice(0, 200);
}

/** VS Code's breadcrumbs after the file name: the elements (or CSS rule) the cursor is inside. */
export function symbolPath(text: string, lang: string, line: number): string[] {
  const lines = text.split('\n').slice(0, line);
  if (lang === 'html') {
    const stack: string[] = [];
    for (const l of lines)
      for (const m of l.matchAll(/<(\/?)([a-zA-Z][\w-]*)[^>]*?(\/?)>/g)) {
        const t = m[2]!.toLowerCase();
        if (m[1]) {
          const at = stack.lastIndexOf(t);
          if (at >= 0) stack.length = at;
        } else if (!m[3] && !VOID.has(t)) stack.push(t);
      }
    return stack.slice(-4);
  }
  if (lang === 'css') {
    const stack: string[] = [];
    for (const l of lines) {
      const m = /^\s*([^{}]+?)\s*\{/.exec(l);
      if (m) stack.push(m[1]!);
      for (let n = l.match(/\}/g)?.length ?? 0; n > 0; n--) stack.pop();
    }
    return stack.slice(-2);
  }
  return [];
}

export function OutlineList({ symbols, onPick }: { symbols: Symbol[]; onPick: (line: number) => void }) {
  if (!symbols.length) return <p className="vs-empty">No symbols in this file yet.</p>;
  return (
    <ul className="vs-outline">
      {symbols.map((s, i) => (
        <li key={i}>
          <button onClick={() => onPick(s.line)} style={{ paddingLeft: 22 + Math.min(s.depth, 8) * 10 }}>
            <span className={`vs-sym k-${s.kind}`} aria-hidden>
              {s.kind === 'tag' ? '◇' : s.kind === 'rule' ? '#' : s.kind === 'media' ? '@' : s.kind === 'fn' ? 'ƒ' : 'x'}
            </span>
            {s.name}
          </button>
        </li>
      ))}
    </ul>
  );
}
