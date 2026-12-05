import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { setupMonaco, type monaco } from '../lab/monacoSetup';
import { LANG_LABEL, type CodeLang } from './CodeBlock';
import { LiveFrame } from './LiveFrame';

type Files = Partial<Record<CodeLang, string>>;
const MONACO_LANG: Record<CodeLang, string> = { html: 'html', css: 'css', js: 'javascript' };

/**
 * "Try it yourself": a real VS Code editor (Monaco) on the left, the page on the
 * right, updating as you type. Edits are kept per topic until Reset.
 */
export function Playground({ id, starter, task }: { id: string; starter: Files; task: string }) {
  const langs = (['html', 'css', 'js'] as CodeLang[]).filter((l) => starter[l] !== undefined);
  const storeKey = `mentor.topics.try.${id}`;
  const [files, setFiles] = useState<Files>(() => {
    try {
      return { ...starter, ...JSON.parse(localStorage.getItem(storeKey) ?? '{}') };
    } catch {
      return starter;
    }
  });
  const [shown, setShown] = useState<Files>(files);
  const [tab, setTab] = useState<CodeLang>(langs[0] ?? 'html');
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const models = useRef<Partial<Record<CodeLang, monaco.editor.ITextModel>>>({});
  const filesRef = useRef(files);
  filesRef.current = files;

  // One editor, one model per file.
  useEffect(() => {
    const m = setupMonaco();
    for (const l of langs) models.current[l] = m.editor.createModel(filesRef.current[l] ?? '', MONACO_LANG[l]);
    editor.current = m.editor.create(host.current!, {
      model: models.current[tab] ?? null,
      theme: 'mentor-dark',
      fontSize: 13.5,
      fontFamily: "'Cascadia Code', Consolas, 'Courier New', monospace",
      minimap: { enabled: false },
      lineNumbersMinChars: 3,
      scrollBeyondLastLine: false,
      automaticLayout: true,
      tabSize: 2,
      wordWrap: 'on',
      padding: { top: 10 },
      renderLineHighlight: 'line',
      scrollbar: { alwaysConsumeMouseWheel: false },
    });
    const subs = langs.map((l) =>
      models.current[l]!.onDidChangeContent(() => setFiles((f) => ({ ...f, [l]: models.current[l]!.getValue() }))),
    );
    return () => {
      subs.forEach((s) => s.dispose());
      editor.current?.dispose();
      Object.values(models.current).forEach((md) => md?.dispose());
      models.current = {};
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const model = models.current[tab];
    if (model && editor.current?.getModel() !== model) editor.current?.setModel(model);
  }, [tab]);

  // Live: re-render shortly after typing stops, and remember the edits.
  useEffect(() => {
    const t = setTimeout(() => {
      setShown(files);
      try {
        localStorage.setItem(storeKey, JSON.stringify(files));
      } catch {
        /* storage full or blocked: the playground still works */
      }
    }, 450);
    return () => clearTimeout(t);
  }, [files, storeKey]);

  const reset = () => {
    for (const l of langs) models.current[l]?.setValue(starter[l] ?? '');
    localStorage.removeItem(storeKey);
  };

  return (
    <div className="playground">
      <div className="pg-task">
        <Play size={16} />
        <span>
          <b>Your turn:</b> {task}
        </span>
      </div>
      <div className="pg-split">
        <div className="pg-editor">
          <div className="pg-tabs" role="tablist">
            {langs.map((l) => (
              <button key={l} role="tab" aria-selected={tab === l} className={tab === l ? 'on' : ''} onClick={() => setTab(l)}>
                <span className={`dot ${l}`} />
                {l === 'html' ? 'index.html' : l === 'css' ? 'style.css' : 'script.js'}
              </button>
            ))}
            <span className="spacer" />
            <button className="pg-reset" onClick={reset} title="Put the starter code back">
              <RotateCcw size={13} /> Reset
            </button>
          </div>
          <div ref={host} className="pg-monaco" aria-label={`${LANG_LABEL[tab]} editor`} />
        </div>
        <div className="pg-result">
          <div className="pg-result-head">
            <span className="live-dot" /> Result
          </div>
          <LiveFrame title="Your result" html={shown.html} css={shown.css} js={shown.js} min={260} max={520} showConsole={langs.includes('js')} />
        </div>
      </div>
    </div>
  );
}
