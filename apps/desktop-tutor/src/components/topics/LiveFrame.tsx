import { useEffect, useMemo, useRef, useState } from 'react';
import { CONSOLE_SHIM } from '../lab/preview';

export interface LogLine {
  level: string;
  text: string;
}

/** Reports the page's height so an example frame can fit its content. */
const SIZE_SHIM = `<script>(function(){function s(){try{parent.postMessage({frameHeight:Math.ceil(document.documentElement.scrollHeight)},'*')}catch(e){}}addEventListener('load',s);try{new ResizeObserver(s).observe(document.documentElement)}catch(e){}setTimeout(s,60);setTimeout(s,600)})();</script>`;

const BASE_CSS = `html{color-scheme:light}body{margin:12px;font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d1b2c;background:#fff}`;

/** One HTML document from separate html, css and js parts (a full document in html is respected). */
export function buildDoc(parts: { html?: string; css?: string; js?: string }, opts: { autoSize?: boolean; base?: boolean } = {}): string {
  const head = `<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${opts.base === false ? '' : `<style>${BASE_CSS}</style>`}${CONSOLE_SHIM}${opts.autoSize ? SIZE_SHIM : ''}${parts.css ? `<style>\n${parts.css}\n</style>` : ''}`;
  const script = parts.js ? `<script>\n${parts.js.replace(/<\/script>/gi, '<\\/script>')}\n</script>` : '';
  const html = parts.html ?? '';
  if (/<html[\s>]/i.test(html)) {
    let doc = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : html.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`);
    doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `${script}</body>`) : doc + script;
    return doc;
  }
  return `<!DOCTYPE html><html><head>${head}</head><body>${html}${script}</body></html>`;
}

interface Props {
  html?: string;
  css?: string;
  js?: string;
  /** Fixed height; without it the frame grows to fit (between min and max). */
  height?: number;
  min?: number;
  max?: number;
  title: string;
  /** Show the console panel even when nothing was printed yet. */
  showConsole?: boolean;
  className?: string;
  /** Visuals: no default page styling, just the drawing. */
  bare?: boolean;
}

/** A sandboxed, live rendering of some HTML/CSS/JS, with whatever it logs. */
export function LiveFrame({ html, css, js, height, min = 70, max = 560, title, showConsole, className = '', bare }: Props) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [fit, setFit] = useState<number | null>(null);
  const doc = useMemo(() => buildDoc({ html, css, js }, { autoSize: !height, base: !bare }), [html, css, js, height, bare]);

  useEffect(() => {
    setLogs([]);
    const onMessage = (e: MessageEvent) => {
      if (e.source !== ref.current?.contentWindow) return;
      const d = e.data as { labConsole?: LogLine; frameHeight?: number } | null;
      if (d?.labConsole) setLogs((l) => (l.length > 200 ? l : [...l, d.labConsole!]));
      if (typeof d?.frameHeight === 'number') setFit(d.frameHeight);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [doc]);

  const h = height ?? Math.min(max, Math.max(min, fit ?? min));
  const consoleOn = showConsole || logs.length > 0 || Boolean(js && !html);
  return (
    <div className={`live-frame ${className}`}>
      <iframe ref={ref} title={title} sandbox="allow-scripts allow-forms allow-pointer-lock" srcDoc={doc} style={{ height: h }} loading="lazy" />
      {consoleOn && (
        <div className="live-console" aria-label="Console output">
          <div className="lc-head">Console</div>
          {logs.length === 0 ? (
            <div className="lc-line muted">Nothing printed yet.</div>
          ) : (
            logs.map((l, i) => (
              <div key={i} className={`lc-line ${l.level}`}>
                <span className="lc-arrow">›</span>
                {l.text}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
