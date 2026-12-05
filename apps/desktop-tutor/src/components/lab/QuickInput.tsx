import { useEffect, useMemo, useRef, useState } from 'react';
import type { Command } from './MenuBar';
import { FileIcon } from './vsIcons';

/** "files" = Go to File (Ctrl+P), "commands" = Command Palette (Ctrl+Shift+P, starts with ">"). */
export type QuickMode = 'files' | 'commands';

interface Props {
  mode: QuickMode;
  files: string[];
  commands: Command[];
  onOpenFile: (name: string) => void;
  onGoToLine: (line: number) => void;
  onClose: () => void;
}

/** Fuzzy-ish match: every typed character appears in order. */
function score(text: string, q: string): number {
  if (!q) return 1;
  const t = text.toLowerCase();
  const s = q.toLowerCase();
  const at = t.indexOf(s);
  if (at >= 0) return 100 - at;
  let i = 0;
  for (const ch of t) if (ch === s[i]) i++;
  return i === s.length ? 10 : 0;
}

/** VS Code's quick input: the box that drops from the command center. */
export function QuickInput({ mode, files, commands, onOpenFile, onGoToLine, onClose }: Props) {
  const [value, setValue] = useState(mode === 'commands' ? '>' : '');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => inputRef.current?.focus(), []);

  const isCmd = value.startsWith('>');
  const isLine = value.startsWith(':');
  const q = isCmd ? value.slice(1).trim() : value.trim();

  const items = useMemo(() => {
    if (isLine) {
      const n = parseInt(value.slice(1), 10);
      return [{ key: 'line', label: Number.isFinite(n) ? `Go to line ${n}` : 'Type a line number to go to', run: () => Number.isFinite(n) && onGoToLine(n) }];
    }
    if (isCmd)
      return commands
        .filter((c) => !c.disabled)
        .map((c) => ({ c, s: score(`${c.category ? c.category + ': ' : ''}${c.label}`, q) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .map(({ c }) => ({ key: c.id, label: `${c.category ? c.category + ': ' : ''}${c.label}`, keys: c.keys, run: c.run }));
    return files
      .map((f) => ({ f, s: score(f, q) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map(({ f }) => ({ key: f, label: f, file: f, run: () => onOpenFile(f) }));
  }, [isCmd, isLine, q, value, commands, files, onOpenFile, onGoToLine]);

  useEffect(() => setSel(0), [value]);
  useEffect(() => {
    listRef.current?.children[sel]?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const pick = (i: number) => {
    const it = items[i];
    if (!it) return;
    onClose();
    // Let the palette close before the command moves focus.
    setTimeout(it.run, 0);
  };

  return (
    <div className="vs-quick-backdrop" onPointerDown={onClose}>
      <div className="vs-quick" onPointerDown={(e) => e.stopPropagation()} role="dialog" aria-label={isCmd ? 'Command Palette' : 'Go to File'}>
        <input
          ref={inputRef}
          value={value}
          placeholder={isCmd ? 'Type the name of a command to run.' : 'Search files by name (append : to go to a line or > to run a command)'}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            else if (e.key === 'ArrowDown') {
              e.preventDefault();
              setSel((s) => Math.min(items.length - 1, s + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setSel((s) => Math.max(0, s - 1));
            } else if (e.key === 'Enter') pick(sel);
          }}
          aria-label="Quick input"
        />
        <div className="vs-quick-list" ref={listRef} role="listbox">
          {items.length === 0 && <div className="vs-quick-empty">{isCmd ? 'No matching commands' : 'No matching files'}</div>}
          {items.map((it, i) => (
            <button key={it.key} role="option" aria-selected={i === sel} className={`vs-quick-item ${i === sel ? 'on' : ''}`} onMouseMove={() => setSel(i)} onClick={() => pick(i)}>
              {'file' in it && it.file ? <FileIcon name={it.file} /> : null}
              <span className="vs-quick-label">{it.label}</span>
              {'file' in it && it.file ? <span className="vs-quick-desc">my-first-site</span> : null}
              {'keys' in it && it.keys ? <span className="vs-menu-keys">{it.keys}</span> : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
