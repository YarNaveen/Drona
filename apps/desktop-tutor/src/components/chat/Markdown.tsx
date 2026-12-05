import { Fragment, memo, type ReactNode } from 'react';
import { CodeBlock } from '../topics/CodeBlock';

/**
 * A small, safe Markdown renderer for chat replies. It builds React elements
 * directly (never raw HTML), so nothing in a reply can run as code in the app.
 * Handles what assistants actually write: fenced code, headings, lists,
 * quotes, tables, rules, bold, italic, strikethrough, inline code and links.
 */
export const Markdown = memo(function Markdown({ text }: { text: string }) {
  return <>{blocks(text)}</>;
});

type ListItem = { text: string; checked?: boolean; sub: string[] };

function blocks(src: string): ReactNode[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: ReactNode[] = [];
  let i = 0;
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push(<p key={out.length}>{inline(para.join('\n'))}</p>);
    para = [];
  };

  while (i < lines.length) {
    const line = lines[i]!;

    // Fenced code (an unclosed fence while streaming still shows as code).
    const fence = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)/.exec(line);
    if (fence) {
      flush();
      const close = fence[1]!;
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i]!.trim().startsWith(close)) body.push(lines[i++]!);
      i++;
      out.push(<CodeBlock key={out.length} code={body.join('\n')} lang={fence[2] || 'text'} />);
      continue;
    }

    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      const level = Math.min(h[1]!.length + 1, 6);
      const Tag = `h${level}` as 'h2';
      out.push(<Tag key={out.length}>{inline(h[2]!.replace(/\s#+\s*$/, ''))}</Tag>);
      i++;
      continue;
    }

    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      out.push(<hr key={out.length} />);
      i++;
      continue;
    }

    if (/^\s*>/.test(line)) {
      flush();
      const q: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) q.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      out.push(<blockquote key={out.length}>{blocks(q.join('\n'))}</blockquote>);
      continue;
    }

    // Tables: a header row, then a |---|---| row.
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1]!)) {
      flush();
      const cells = (l: string) => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      const head = cells(line);
      const align = cells(lines[i + 1]!).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : undefined));
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i]!.includes('|') && lines[i]!.trim()) rows.push(cells(lines[i++]!));
      out.push(
        <div className="md-table" key={out.length}>
          <table>
            <thead>
              <tr>
                {head.map((c, k) => (
                  <th key={k} style={{ textAlign: align[k] }}>
                    {inline(c)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={n}>
                  {head.map((_, k) => (
                    <td key={k} style={{ textAlign: align[k] }}>
                      {inline(r[k] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]!);
      const start = ordered ? parseInt(li[2]!, 10) : 1;
      const base = li[1]!.length;
      const items: ListItem[] = [];
      while (i < lines.length) {
        const l = lines[i]!;
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
        if (m && m[1]!.length <= base + 1 && /\d/.test(m[2]!) === ordered) {
          const task = /^\[([ xX])\]\s+(.*)$/.exec(m[3]!);
          items.push({ text: task ? task[2]! : m[3]!, checked: task ? task[1] !== ' ' : undefined, sub: [] });
          i++;
        } else if (items.length && (/^\s{2,}\S/.test(l) || (m && m[1]!.length > base + 1))) {
          // Indented lines belong to the item above (nested lists, code, more text).
          items[items.length - 1]!.sub.push(l.slice(Math.min(base + 2, l.search(/\S/))));
          i++;
        } else if (!l.trim() && i + 1 < lines.length && (/^(\s*)([-*+]|\d+[.)])\s+/.test(lines[i + 1]!) || /^\s{2,}\S/.test(lines[i + 1]!))) {
          i++; // a blank line inside a loose list
        } else break;
      }
      const body = items.map((it, k) => (
        <li key={k} className={it.checked !== undefined ? 'task' : undefined}>
          {it.checked !== undefined && <input type="checkbox" checked={it.checked} readOnly />}
          {inline(it.text)}
          {it.sub.length > 0 && blocks(it.sub.join('\n'))}
        </li>
      ));
      out.push(
        ordered ? (
          <ol key={out.length} start={start}>
            {body}
          </ol>
        ) : (
          <ul key={out.length}>{body}</ul>
        ),
      );
      continue;
    }

    if (!line.trim()) {
      flush();
      i++;
      continue;
    }
    para.push(line);
    i++;
  }
  flush();
  return out;
}

const INLINE = /(`+)([\s\S]*?[^`])\1(?!`)|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([\s\S]+?)~~|\*(?!\s)([\s\S]+?)\*|(?<![\w])_(?!\s)([\s\S]+?)_(?![\w])|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|(https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])|\n/g;

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    last = at + m[0].length;
    const key = k++;
    if (m[1]) out.push(<code key={key}>{m[2]!.trim() ? m[2]!.replace(/^ (.*) $/, '$1') : m[2]}</code>);
    else if (m[3] || m[4]) out.push(<strong key={key}>{inline((m[3] ?? m[4])!)}</strong>);
    else if (m[5]) out.push(<del key={key}>{inline(m[5])}</del>);
    else if (m[6] || m[7]) out.push(<em key={key}>{inline((m[6] ?? m[7])!)}</em>);
    else if (m[8]) out.push(link(m[9]!, inline(m[8]), key));
    else if (m[10]) out.push(link(m[10], m[10], key));
    else out.push(<br key={key} />);
  }
  if (last < text.length) out.push(text.slice(last));
  return out.map((n, i) => (typeof n === 'string' ? <Fragment key={`t${i}`}>{n}</Fragment> : n));
}

function link(href: string, children: ReactNode, key: number) {
  // Only web and mail links; a javascript: link in a reply would be an attack.
  if (!/^(https?:|mailto:)/i.test(href)) return <span key={key}>{children}</span>;
  return (
    <a key={key} href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}
