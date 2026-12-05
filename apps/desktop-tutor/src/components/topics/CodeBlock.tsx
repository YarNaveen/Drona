import { useEffect, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import '../../styles/codeblock.css';

export type CodeLang = 'html' | 'css' | 'js';
/** Fence names people write, mapped to Monaco's language ids. */
const MONACO_LANG: Record<string, string> = {
  html: 'html', xml: 'xml', svg: 'xml', css: 'css', scss: 'scss', less: 'less', js: 'javascript', javascript: 'javascript', jsx: 'javascript', mjs: 'javascript',
  ts: 'typescript', typescript: 'typescript', tsx: 'typescript', json: 'json', py: 'python', python: 'python', java: 'java', kotlin: 'kotlin', kt: 'kotlin',
  c: 'c', cpp: 'cpp', 'c++': 'cpp', cs: 'csharp', csharp: 'csharp', go: 'go', rust: 'rust', rs: 'rust', php: 'php', rb: 'ruby', ruby: 'ruby', swift: 'swift',
  dart: 'dart', sql: 'sql', sh: 'shell', bash: 'shell', shell: 'shell', zsh: 'shell', powershell: 'powershell', ps1: 'powershell', yaml: 'yaml', yml: 'yaml',
  md: 'markdown', markdown: 'markdown', dockerfile: 'dockerfile', graphql: 'graphql', r: 'r', lua: 'lua', scala: 'scala',
};
const LABELS: Record<string, string> = { html: 'HTML', css: 'CSS', js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript', typescript: 'TypeScript', py: 'Python', python: 'Python', json: 'JSON', sql: 'SQL', sh: 'Shell', bash: 'Bash', jsx: 'JSX', tsx: 'TSX', cpp: 'C++', cs: 'C#', csharp: 'C#' };
export const LANG_LABEL = new Proxy(LABELS, { get: (t, k: string) => t[k.toLowerCase()] ?? (k ? k.charAt(0).toUpperCase() + k.slice(1) : 'Code') }) as Record<string, string>;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cache = new Map<string, string[]>();

/** Colour code exactly like VS Code (Monaco's own tokenizer), one HTML string per line. */
async function colorize(code: string, lang: string): Promise<string[]> {
  const key = lang + '\n' + code;
  const hit = cache.get(key);
  if (hit) return hit;
  // Monaco is big: fetch it only when the first block needs colour (text shows plain until then).
  const { setupMonaco } = await import('../lab/monacoSetup');
  const monaco = setupMonaco();
  monaco.editor.setTheme('mentor-dark');
  const html = await monaco.editor.colorize(code, MONACO_LANG[lang.toLowerCase()] ?? 'plaintext', { tabSize: 2 });
  const lines = html.replace(/<br\/?>\s*$/, '').split(/<br\/?>/);
  cache.set(key, lines);
  return lines;
}

interface Props {
  code: string;
  /** Any fence language: html, css, js, python, java… */
  lang: CodeLang | string;
  notes?: { line: number; text: string }[];
  /** Highlight a line (e.g. the one Drona is talking about). */
  title?: string;
  tone?: 'plain' | 'wrong' | 'right';
}

/** Read-only code, VS Code colours, line numbers, and teacher notes pinned to lines. */
export function CodeBlock({ code, lang, notes = [], title, tone = 'plain' }: Props) {
  const [lines, setLines] = useState<string[]>(() => code.split('\n').map(escape));
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let alive = true;
    setLines(code.split('\n').map(escape));
    colorize(code, lang).then((l) => alive && setLines(l)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [code, lang]);

  const noteAt = new Map(notes.map((n, i) => [n.line, { ...n, n: i + 1 }]));
  const copy = () => {
    navigator.clipboard?.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  };

  return (
    <div className={`code-block tone-${tone}`}>
      <div className="cb-head">
        <span className={`cb-lang ${lang.toLowerCase()}`}>{title ?? LANG_LABEL[lang]}</span>
        <button className="cb-copy" onClick={copy} aria-label="Copy code">
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="cb-body" aria-label={`${LANG_LABEL[lang]} code`}>
        {lines.map((l, i) => {
          const note = noteAt.get(i + 1);
          return (
            <div key={i} className={`cb-line ${note ? 'noted' : ''}`}>
              <span className="cb-num">{i + 1}</span>
              <span className="cb-code" dangerouslySetInnerHTML={{ __html: l || ' ' }} />
              {note && <span className="cb-pin">{note.n}</span>}
            </div>
          );
        })}
      </pre>
      {notes.length > 0 && (
        <ol className="cb-notes">
          {notes.map((n, i) => (
            <li key={i}>
              <span className="cb-pin">{i + 1}</span>
              <span>
                <b>Line {n.line}:</b> {n.text}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
