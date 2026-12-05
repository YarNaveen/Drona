import { useEffect, useRef, useState, type ReactNode } from 'react';

type Files = Record<string, string>;

interface Props {
  files: Files;
  onOpen: (file: string) => void;
  onCreate: (file: string) => string | null;
  onDelete: (file: string) => void;
  onPreview: () => void;
  /** Bumped by "Terminal: Clear". */
  clearKey: number;
  active: boolean;
}

interface Line {
  id: number;
  node: ReactNode;
}

const PROMPT = 'PS C:\\Users\\you\\my-first-site>';
const HELP = [
  ['ls', 'list the files in this folder'],
  ['cat <file>', 'print a file'],
  ['code <file>', 'open a file in the editor'],
  ['ni <file>', 'make a new, empty file (New-Item)'],
  ['rm <file>', 'delete a file'],
  ['start index.html', 'open your page in Live Preview'],
  ['echo <text>', 'print some text'],
  ['pwd', 'where am I?'],
  ['clear', 'clear the terminal'],
  ['git status', 'what changed? (Git arrives on Day 27)'],
];

let nextId = 1;

/**
 * A small PowerShell-flavoured terminal for the project folder: enough to learn
 * that a terminal is just typing commands, with the same commands that work in
 * the real VS Code terminal on Windows.
 */
export function Terminal({ files, onOpen, onCreate, onDelete, onPreview, clearKey, active }: Props) {
  const [lines, setLines] = useState<Line[]>(() => [
    { id: nextId++, node: <span className="t-dim">Windows PowerShell · Drona's practice terminal. Type help to see what you can do.</span> },
  ]);
  const [value, setValue] = useState('');
  const history = useRef<string[]>([]);
  const hIndex = useRef(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (clearKey) setLines([]);
  }, [clearKey]);
  useEffect(() => {
    if (active) inputRef.current?.focus();
  }, [active]);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [lines]);

  const print = (...nodes: ReactNode[]) => setLines((l) => [...l, ...nodes.map((node) => ({ id: nextId++, node }))]);

  const run = (raw: string) => {
    const cmdLine = raw.trim();
    print(
      <>
        <span className="t-prompt">{PROMPT}</span> {raw}
      </>,
    );
    if (!cmdLine) return;
    history.current.unshift(cmdLine);
    hIndex.current = -1;
    const [cmd = '', ...rest] = cmdLine.split(/\s+/);
    const arg = rest.join(' ').replace(/^\.[\\/]/, '');
    const names = Object.keys(files).sort();
    const need = () => {
      print(<span className="t-err">{cmd}: tell me which file, e.g. {cmd} index.html</span>);
    };
    switch (cmd.toLowerCase()) {
      case 'help':
        print(...HELP.map(([c, d]) => <><span className="t-cmd">{c!.padEnd(18)}</span><span className="t-dim">{d}</span></>));
        break;
      case 'ls':
      case 'dir':
      case 'get-childitem':
        if (!names.length) print(<span className="t-dim">(empty folder)</span>);
        else {
          print(<span className="t-dim">    Directory: C:\Users\you\my-first-site</span>, '', <span className="t-dim">Mode    Length Name</span>, <span className="t-dim">----    ------ ----</span>);
          print(...names.map((n) => <>-a---  {String(files[n]!.length).padStart(7)} <span className={n.endsWith('.html') ? 't-html' : n.endsWith('.css') ? 't-css' : n.endsWith('.js') ? 't-js' : ''}>{n}</span></>));
        }
        break;
      case 'cat':
      case 'type':
      case 'get-content':
        if (!arg) need();
        else if (files[arg] === undefined) print(<span className="t-err">cat: Cannot find path '{arg}' because it does not exist.</span>);
        else print(...files[arg]!.split('\n').map((l) => l || ' '));
        break;
      case 'code':
        if (!arg) need();
        else if (files[arg] === undefined) {
          const err = onCreate(arg);
          if (err) print(<span className="t-err">{err}</span>);
          else print(<span className="t-dim">Created and opened {arg}</span>);
        } else onOpen(arg);
        break;
      case 'ni':
      case 'touch':
      case 'new-item': {
        const name = arg.replace(/^-(?:name|path)\s+/i, '');
        if (!name) need();
        else {
          const err = onCreate(name);
          print(err ? <span className="t-err">{err}</span> : <span className="t-dim">Created {name}</span>);
        }
        break;
      }
      case 'rm':
      case 'del':
      case 'remove-item':
        if (!arg) need();
        else if (files[arg] === undefined) print(<span className="t-err">rm: Cannot find path '{arg}'.</span>);
        else {
          onDelete(arg);
          print(<span className="t-dim">Deleted {arg}</span>);
        }
        break;
      case 'start':
      case 'open':
      case 'invoke-item':
        onPreview();
        print(<span className="t-dim">Opening {arg || 'index.html'} in Live Preview…</span>);
        break;
      case 'echo':
      case 'write-output':
        print(rest.join(' ').replace(/^["']|["']$/g, ''));
        break;
      case 'pwd':
      case 'get-location':
        print('C:\\Users\\you\\my-first-site');
        break;
      case 'cd':
        print(<span className="t-dim">You are already in your project folder. (In a real terminal, cd changes folder.)</span>);
        break;
      case 'clear':
      case 'cls':
        setLines([]);
        break;
      case 'date':
      case 'get-date':
        print(new Date().toString());
        break;
      case 'whoami':
        print('a future web developer 😎');
        break;
      case 'node':
        print(rest[0] === '-v' || rest[0] === '--version' ? 'v22.11.0' : <span className="t-dim">Node.js runs JavaScript outside the browser. We use it later in the course.</span>);
        break;
      case 'npm':
        print(rest[0] === '-v' ? '10.9.0' : <span className="t-dim">npm installs packages. We use it later in the course.</span>);
        break;
      case 'git':
        if (rest[0] === 'status') print('On branch main', <span className="t-dim">Open Source Control (Ctrl+Shift+G) to see your changes. Real Git arrives on Day 27.</span>);
        else print(<span className="t-dim">Git arrives on Day 27. For now, try the Source Control view on the left.</span>);
        break;
      default:
        print(
          <span className="t-err">
            {cmd} : The term '{cmd}' is not recognized as the name of a cmdlet, function, script file, or operable program.
          </span>,
          <span className="t-dim">Type help to see the commands you can use here.</span>,
        );
    }
  };

  const complete = () => {
    const parts = value.split(/\s+/);
    const last = parts.at(-1) ?? '';
    if (parts.length < 2) return;
    const match = Object.keys(files).filter((f) => f.startsWith(last));
    if (match.length === 1) setValue([...parts.slice(0, -1), match[0]].join(' '));
    else if (match.length > 1) print(match.join('   '));
  };

  return (
    <div className="vs-terminal" ref={bodyRef} onClick={() => window.getSelection()?.isCollapsed && inputRef.current?.focus()}>
      {lines.map((l) => (
        <div key={l.id} className="t-line">
          {l.node}
        </div>
      ))}
      <form
        className="t-line t-input"
        onSubmit={(e) => {
          e.preventDefault();
          run(value);
          setValue('');
        }}
      >
        <span className="t-prompt">{PROMPT}</span>
        <input
          ref={inputRef}
          value={value}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              hIndex.current = Math.min(history.current.length - 1, hIndex.current + 1);
              setValue(history.current[hIndex.current] ?? value);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              hIndex.current = Math.max(-1, hIndex.current - 1);
              setValue(hIndex.current < 0 ? '' : (history.current[hIndex.current] ?? ''));
            } else if (e.key === 'Tab') {
              e.preventDefault();
              complete();
            } else if (e.key === 'l' && e.ctrlKey) {
              e.preventDefault();
              setLines([]);
            }
          }}
          aria-label="Terminal input"
        />
      </form>
    </div>
  );
}
