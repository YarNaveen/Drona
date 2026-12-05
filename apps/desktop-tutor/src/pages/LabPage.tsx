import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  BellDot,
  Blocks,
  Bot,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleUserRound,
  CircleX,
  Ellipsis,
  Eye,
  FileCode2,
  FilePlus2,
  Files,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  Hand,
  Info,
  Lightbulb,
  ListChecks,
  MessageSquareText,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Presentation,
  Radio,
  RotateCcw,
  RotateCw,
  Search,
  SendHorizontal,
  Settings,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { Lesson, LessonStep } from '@mentor/curriculum-engine/types';
import { locate, verify } from '@mentor/curriculum-engine/verify';
import { describeLine, lint, type Mistake } from '@mentor/curriculum-engine/teacher';
import { courseById, courseForLesson, lessonForDay } from '../lib/courses';
import { playChime } from '../lib/chime';
import { goBack, navigate, trackPath } from '../lib/router';
import { speak, type SpeakHandle } from '../lib/speech';
import { readStored, writeStored } from '../lib/storage';
import { initLessonState, lessonReducer, saveLessonState } from '../store/lessonMachine';
import '../styles/lab.css';
import { languageFor, setupMonaco, type monaco } from '../components/lab/monacoSetup';
import { askMentor } from '../lib/localAi';
import { MenuBar, type Command, type Menu } from '../components/lab/MenuBar';
import { QuickInput, type QuickMode } from '../components/lab/QuickInput';
import { ExtensionsView, OutlineList, RunView, ScmView, SearchView, Section, ViewHead, outline, symbolPath, type Commit, type SearchHit } from '../components/lab/SideViews';
import { Terminal } from '../components/lab/Terminal';
import { FileIcon } from '../components/lab/vsIcons';
import '../styles/vscode.css';
import { buildPreview } from '../components/lab/preview';
import { WORKBENCH_TOUR } from '../components/lab/tour';
import { DronaGuide, type GuideMessage, type GuideTarget, type Rect } from '../components/lab/DronaGuide';

const ADVANCE_DELAY_MS = 1400;
const filesKey = (lessonId: string) => `mentor.lab.${lessonId}.files`;
const TOUR_SEEN_KEY = 'mentor.lab.tourSeen';
const VOICE_KEY = 'mentor.lab.voice';
const EXPLAIN_KEY = 'mentor.lab.explainAsType';
const MINIMAP_KEY = 'mentor.lab.minimap';

type Files = Record<string, string>;
type PanelTab = 'problems' | 'output' | 'debug' | 'terminal' | 'ports' | 'line' | 'file';
type SideView = 'explorer' | 'search' | 'scm' | 'run' | 'extensions';
const PANEL_TABS: [PanelTab, string][] = [
  ['problems', 'Problems'],
  ['output', 'Output'],
  ['debug', 'Debug Console'],
  ['terminal', 'Terminal'],
  ['ports', 'Ports'],
  ['line', 'Drona: This Line'],
  ['file', 'Drona: Whole File'],
];
const LANG_NAME: Record<string, string> = { html: 'HTML', css: 'CSS', javascript: 'JavaScript', json: 'JSON', markdown: 'Markdown', plaintext: 'Plain Text' };
/** What Drona is doing right now, from most to least important. */
type GuideKind = 'tour' | 'show' | 'mistake' | 'praise' | 'step' | 'explain' | 'fixed';
interface Guide {
  kind: GuideKind;
  msg: GuideMessage;
  mistakeId?: string;
  /** The line a mistake was on, so Drona can explain it once it's fixed. */
  line?: number;
}
interface FileMistake extends Mistake {
  file: string;
  id: string;
}

/** Tablets and phones, where side panels slide over the editor. */
const isNarrow = () => window.matchMedia('(max-width: 1180px)').matches;

const PRIORITY: Record<GuideKind, number> = { tour: 6, show: 5, mistake: 4, praise: 3, fixed: 2, step: 2, explain: 1 };
const PRAISE = ['Nice! That’s exactly right.', 'Perfect, well done!', 'Yes! You got it.', 'Great work, that’s how a pro does it.', 'Spot on!'];
const mistakeId = (file: string, m: Mistake) => `${file}|${m.title}`;

const SeverityIcon = ({ s, size = 14 }: { s: Mistake['severity']; size?: number }) =>
  s === 'error' ? <CircleX size={size} className="sev-error" /> : s === 'warning' ? <AlertTriangle size={size} className="sev-warning" /> : <Info size={size} className="sev-info" />;

export default function LabPage({ lesson }: { lesson: Lesson }) {
  const course = courseForLesson(lesson.id);
  const [state, dispatch] = useReducer(lessonReducer, lesson, initLessonState);
  const step = lesson.steps[state.index]!;

  // ---- project files (Monaco models are the source of truth; this is a snapshot) ----
  const [files, setFiles] = useState<Files>(() => readStored<Files>(filesKey(lesson.id), lesson.starter ?? {}));
  const [tabs, setTabs] = useState<string[]>(() => Object.keys(files).slice(0, 3));
  const [active, setActive] = useState<string | null>(() => Object.keys(files)[0] ?? null);
  // Tablets and phones: the Explorer slides over the editor instead of taking its width.
  // The primary side bar shows one view at a time (Explorer, Search, Source Control, Run, Extensions).
  const [sideView, setSideView] = useState<SideView | null>(() =>
    step.uiTarget !== 'workbench.view.explorer' && !(isNarrow() && Object.keys(files).length > 0) ? 'explorer' : null,
  );
  const explorerOpen = sideView === 'explorer';
  const setExplorerOpen = useCallback(
    (v: boolean | ((open: boolean) => boolean)) =>
      setSideView((cur) => {
        const open = typeof v === 'function' ? v(cur === 'explorer') : v;
        return open ? 'explorer' : cur === 'explorer' ? null : cur;
      }),
    [],
  );
  // Desktop: Drona's side bar can be hidden like VS Code's secondary side bar.
  const [chatHidden, setChatHidden] = useState(false);
  // Phones: the mentor panel is a bottom sheet, and the explain panel can fold away.
  const [mentorOpen, setMentorOpen] = useState(false);
  const [panelCollapsed, setPanelCollapsed] = useState(() => window.innerWidth < 600);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [panelTab, setPanelTab] = useState<PanelTab>('line');
  const [cursor, setCursor] = useState({ line: 1, col: 1 });
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newError, setNewError] = useState('');
  const [tour, setTour] = useState<number | null>(() => (readStored(TOUR_SEEN_KEY, false) ? null : 0));
  const [revealCode, setRevealCode] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [voice, setVoiceState] = useState(() => readStored(VOICE_KEY, true));
  const [explainAsType, setExplainState] = useState(() => readStored(EXPLAIN_KEY, true));
  const [guide, setGuide] = useState<Guide | null>(null);
  const [talking, setTalking] = useState(false);
  const [celebrate, setCelebrate] = useState(0);

  const hostRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof monaco | null>(null);
  const modelsRef = useRef(new Map<string, monaco.editor.ITextModel>());
  const viewStates = useRef(new Map<string, monaco.editor.ICodeEditorViewState | null>());
  const decoRef = useRef<monaco.editor.IEditorDecorationsCollection | null>(null);
  const syncTimer = useRef(0);
  const speechRef = useRef<SpeakHandle | null>(null);
  const guideRef = useRef<Guide | null>(null);
  guideRef.current = guide;
  const lastTypedAt = useRef(0);
  const editedLines = useRef(new Set<number>());
  const explained = useRef(new Map<string, string>());
  const announced = useRef(new Set<string>());

  // ---------------------------------------------------------------- Drona
  const setVoice = (v: boolean) => {
    setVoiceState(v);
    writeStored(VOICE_KEY, v);
    if (!v) speechSynthesis?.cancel?.();
  };
  const setExplainAsType = (v: boolean) => {
    setExplainState(v);
    writeStored(EXPLAIN_KEY, v);
  };

  /** Drona flies to the target and explains. A lower-priority message never interrupts a higher one. */
  const say = useCallback(
    (kind: GuideKind, msg: GuideMessage, speech: string, opts: { force?: boolean; mistakeId?: string; line?: number } = {}) => {
      const current = guideRef.current;
      if (!opts.force && current && PRIORITY[current.kind] > PRIORITY[kind]) return false;
      const next: Guide = { kind, msg, mistakeId: opts.mistakeId, line: opts.line };
      guideRef.current = next;
      setGuide(next);
      speechRef.current?.cancel();
      setTalking(true);
      speechRef.current = speak(speech, { muted: !readStored(VOICE_KEY, true), rate: 1.02, onEnd: () => setTalking(false) });
      return true;
    },
    [],
  );

  const hush = useCallback(() => {
    speechRef.current?.cancel();
    setTalking(false);
    guideRef.current = null;
    setGuide(null);
  }, []);

  useEffect(() => () => speechRef.current?.cancel(), []);

  // The Output panel's "Drona" channel: what Drona checked, and when.
  const [output, setOutput] = useState<{ at: number; text: string }[]>([]);
  const log = useCallback((text: string) => setOutput((o) => [...o.slice(-199), { at: Date.now(), text }]), []);

  // Phones: when Drona has something to show, the step sheet gets out of the way.
  useEffect(() => {
    if (guide && window.innerWidth <= 900) setMentorOpen(false);
  }, [guide]);
  const previewOpenRef = useRef(false);

  /** Measures a line of code on screen, so Drona can stand right next to it. */
  const lineTarget = useCallback((line: number): GuideTarget => {
    return (): Rect | null => {
      const ed = editorRef.current;
      const model = ed?.getModel();
      const dom = ed?.getDomNode();
      if (!ed || !model || !dom) return null;
      const l = Math.min(Math.max(1, line), model.getLineCount());
      const start = ed.getScrolledVisiblePosition({ lineNumber: l, column: model.getLineFirstNonWhitespaceColumn(l) || 1 });
      const end = ed.getScrolledVisiblePosition({ lineNumber: l, column: model.getLineMaxColumn(l) });
      if (!start) return null;
      const box = dom.getBoundingClientRect();
      if (start.top < -4 || start.top > box.height - 8) return null;
      const width = Math.min(Math.max(48, (end?.left ?? start.left) - start.left + 8), 360);
      // Drona stands clear of the code on the lines around this one too.
      let reach = 0;
      for (let n = Math.max(1, l - 3); n <= Math.min(model.getLineCount(), l + 3); n++) {
        const e = ed.getScrolledVisiblePosition({ lineNumber: n, column: model.getLineMaxColumn(n) });
        if (e) reach = Math.max(reach, box.left + e.left);
      }
      return { left: box.left + start.left - 4, top: box.top + start.top, width, height: start.height, reach: Math.min(reach, box.right - 130) };
    };
  }, []);

  const revealLine = (line: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.revealLineInCenterIfOutsideViewport(line, 1);
  };

  // ---------------------------------------------------------------- files & editor
  const snapshot = useCallback(() => {
    const out: Files = {};
    for (const [name, model] of modelsRef.current) out[name] = model.getValue();
    return out;
  }, []);

  const scheduleSync = useCallback(() => {
    clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      const snap = snapshot();
      setFiles(snap);
      writeStored(filesKey(lesson.id), snap);
    }, 180);
  }, [snapshot, lesson.id]);

  const ensureModel = useCallback(
    (name: string, value = '') => {
      const m = monacoRef.current!;
      let model = modelsRef.current.get(name);
      if (model) return model;
      const uri = m.Uri.parse(`file:///project/${name}`);
      m.editor.getModel(uri)?.dispose();
      model = m.editor.createModel(value, languageFor(name), uri);
      model.updateOptions({ tabSize: 2, insertSpaces: true });
      model.onDidChangeContent(scheduleSync);
      modelsRef.current.set(name, model);
      return model;
    },
    [scheduleSync],
  );

  // Explain a line the student just finished (cursor left it, or they paused).
  const explainLineRef = useRef<(line: number, afterFix?: boolean) => void>(() => {});

  useEffect(() => {
    const m = setupMonaco();
    monacoRef.current = m;
    // Drona's own checks replace Monaco's built-in ones, which are written for experts.
    m.languages.css.cssDefaults.setOptions({ ...m.languages.css.cssDefaults.options, validate: false });
    for (const [name, text] of Object.entries(readStored<Files>(filesKey(lesson.id), lesson.starter ?? {}))) ensureModel(name, text);
    const editor = m.editor.create(hostRef.current!, {
      model: null,
      theme: 'mentor-dark',
      automaticLayout: true,
      fontSize: 15,
      lineHeight: 23,
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace",
      fontLigatures: false, // beginners must see the exact characters they type
      minimap: { enabled: false },
      glyphMargin: true,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      bracketPairColorization: { enabled: true },
      guides: { bracketPairs: true, indentation: true },
      padding: { top: 12 },
      fixedOverflowWidgets: true,
      renderLineHighlight: 'all',
      tabSize: 2,
      wordWrap: 'on',
    });
    editorRef.current = editor;
    decoRef.current = editor.createDecorationsCollection();
    // Smaller screens: slightly smaller text, narrower gutter, no folding arrows.
    const fit = () => {
      const small = window.innerWidth < 600;
      editor.updateOptions({ fontSize: small ? 14 : 15, lineHeight: small ? 21 : 23, lineNumbersMinChars: small ? 2 : 4, folding: !small, lineDecorationsWidth: small ? 4 : 10 });
    };
    fit();
    window.addEventListener('resize', fit);

    let idleTimer = 0;
    const updateCursor = () => {
      const pos = editor.getPosition();
      if (pos) setCursor({ line: pos.lineNumber, col: pos.column });
    };
    editor.onDidChangeCursorPosition((e) => setCursor({ line: e.position.lineNumber, col: e.position.column }));
    let lastLine = 1;
    editor.onDidChangeCursorSelection((e) => {
      const line = e.selection.positionLineNumber;
      if (line !== lastLine) {
        const left = lastLine;
        lastLine = line;
        if (editedLines.current.has(left)) {
          editedLines.current.delete(left);
          window.setTimeout(() => explainLineRef.current(left), 350);
        }
      }
    });
    editor.onDidChangeModel(() => {
      editedLines.current.clear();
      lastLine = editor.getPosition()?.lineNumber ?? 1;
      updateCursor();
    });
    editor.onDidChangeModelContent((e) => {
      lastTypedAt.current = Date.now();
      for (const c of e.changes) {
        const added = c.text.split('\n').length - 1;
        for (let l = c.range.startLineNumber; l <= c.range.startLineNumber + added; l++) editedLines.current.add(l);
      }
      updateCursor();
      clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        const line = editor.getPosition()?.lineNumber;
        if (line && editedLines.current.has(line)) explainLineRef.current(line);
      }, 2600);
    });
    editor.addCommand(m.KeyMod.CtrlCmd | m.KeyCode.KeyS, () => {
      scheduleSync();
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1200);
    });
    // Ctrl+P and Ctrl+Shift+P open the workbench's quick input, not Monaco's own palette.
    editor.addCommand(m.KeyCode.F1, () => {});
    const models = modelsRef.current;
    return () => {
      window.removeEventListener('resize', fit);
      clearTimeout(syncTimer.current);
      clearTimeout(idleTimer);
      editor.dispose();
      for (const model of models.values()) model.dispose();
      models.clear();
      editorRef.current = null;
    };
  }, [lesson.id, ensureModel, scheduleSync]);

  // ---- switch the editor to the active tab ----
  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const current = editor.getModel();
    const currentName = [...modelsRef.current.entries()].find(([, mm]) => mm === current)?.[0];
    if (currentName) viewStates.current.set(currentName, editor.saveViewState());
    if (!active) {
      editor.setModel(null);
      return;
    }
    const model = ensureModel(active, files[active] ?? '');
    if (model !== current) {
      editor.setModel(model);
      const vs = viewStates.current.get(active);
      if (vs) editor.restoreViewState(vs);
    }
    editor.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, ensureModel]);

  // ---------------------------------------------------------------- mistakes
  const mistakes = useMemo<FileMistake[]>(() => {
    const out: FileMistake[] = [];
    for (const [file, text] of Object.entries(files)) {
      if (!text.trim()) continue;
      for (const m of lint(text, languageFor(file))) out.push({ ...m, file, id: mistakeId(file, m) });
    }
    return out;
  }, [files]);
  const activeMistakes = useMemo(() => mistakes.filter((m) => m.file === active), [mistakes, active]);

  // Squiggly underlines in the editor, with Drona's plain-English hover.
  useEffect(() => {
    const m = monacoRef.current;
    if (!m) return;
    const sev = { error: m.MarkerSeverity.Error, warning: m.MarkerSeverity.Warning, info: m.MarkerSeverity.Info };
    for (const [name, model] of modelsRef.current) {
      const max = model.getLineCount();
      m.editor.setModelMarkers(
        model,
        'drona',
        mistakes
          .filter((x) => x.file === name)
          .map((x) => {
            const line = Math.min(Math.max(1, x.line), max);
            const endCol = Math.max(x.endColumn, x.column + 1);
            return {
              startLineNumber: line,
              endLineNumber: line,
              startColumn: x.column,
              endColumn: Math.min(endCol, model.getLineMaxColumn(line) + 1),
              severity: sev[x.severity],
              message: `${x.title}\n\n${x.explain}\n\nHow to fix it: ${x.fix}`,
              source: 'Drona',
            };
          }),
      );
    }
  }, [mistakes]);

  const showMistake = useCallback(
    (x: FileMistake, force = false) => {
      announced.current.add(x.id);
      if (x.file === active) revealLine(x.line);
      const label = x.severity === 'error' ? 'Mistake' : x.severity === 'warning' ? 'Careful' : 'Tip';
      log(`${label} in ${x.file}, line ${x.line}: ${x.title}`);
      say(
        'mistake',
        {
          key: `m-${x.id}-${x.line}`,
          target: x.file === active ? lineTarget(x.line) : `file:${x.file}`,
          tone: x.severity === 'error' ? 'error' : x.severity === 'warning' ? 'warning' : 'info',
          ring: true,
          title: `${label} on line ${x.line}: ${x.title}`,
          body: <p>{x.explain}</p>,
          fix: x.fix,
        },
        `${label} on line ${x.line}. ${x.title} ${x.explain} How to fix it: ${x.fix}`,
        { force, mistakeId: x.id, line: x.file === active ? x.line : undefined },
      );
    },
    [active, lineTarget, say, log],
  );

  // After the student pauses, fly to the newest mistake and explain it.
  // Mistakes on the line being typed wait longer: half-typed code is not a mistake yet.
  useEffect(() => {
    if (tour !== null || !active) return;
    const pick = (includeCursorLine: boolean) => {
      if (Date.now() - lastTypedAt.current < 1200) return;
      // Phones: the preview covers the code, so wait until the student is back in it.
      if (previewOpenRef.current && window.innerWidth <= 900) return;
      const cur = editorRef.current?.getPosition()?.lineNumber;
      const next = activeMistakes.find(
        (x) => x.severity !== 'info' && !announced.current.has(x.id) && (includeCursorLine || x.line !== cur),
      );
      if (next) showMistake(next);
    };
    const a = setTimeout(() => pick(false), 1500);
    const b = setTimeout(() => pick(true), 4000);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [activeMistakes, active, tour, showMistake]);

  // When the mistake Drona is explaining gets fixed, say so.
  useEffect(() => {
    const g = guideRef.current;
    if (!g?.mistakeId || g.kind !== 'mistake') return;
    if (mistakes.some((x) => x.id === g.mistakeId)) return;
    announced.current.delete(g.mistakeId);
    say('fixed', { key: `fixed-${g.mistakeId}`, target: g.msg.target, tone: 'success', title: 'Fixed! 🎉', body: <p>That’s exactly how to correct it. Keep going.</p> }, 'Fixed! That is exactly how to correct it.', { force: true });
    const t = setTimeout(() => {
      if (guideRef.current?.kind !== 'fixed') return;
      hush();
      // Now that it's right, explain what the corrected line does.
      if (g.line) window.setTimeout(() => explainLineRef.current(g.line!, true), 200);
    }, 2400);
    return () => clearTimeout(t);
  }, [mistakes, say, hush]);

  // Forget mistakes that are gone, so the same mistake made again is explained again.
  useEffect(() => {
    const live = new Set(mistakes.map((m) => m.id));
    for (const id of announced.current) if (!live.has(id)) announced.current.delete(id);
  }, [mistakes]);

  // ---------------------------------------------------------------- explain as you type
  explainLineRef.current = (line: number, afterFix = false) => {
    if ((!explainAsType && !afterFix) || tour !== null) return;
    const ed = editorRef.current;
    const model = ed?.getModel();
    if (!ed || !model || line > model.getLineCount()) return;
    const name = [...modelsRef.current.entries()].find(([, mm]) => mm === model)?.[0];
    if (!name) return;
    const lines = model.getLinesContent();
    const text = lines[line - 1] ?? '';
    if (!text.trim()) return;
    const key = `${name}:${line}`;
    if (!afterFix && explained.current.get(key) === text) return;
    // A mistake on this line is more useful than a description of it.
    const mistake = mistakes.find((x) => x.file === name && x.line === line && x.severity !== 'info');
    if (mistake) return;
    const d = describeLine(lines, line - 1, languageFor(name));
    if (!d.summary) return;
    const shown = say(
      'explain',
      {
        key: `ex-${key}-${text}`,
        target: lineTarget(line),
        tone: 'info',
        title: `Line ${line}`,
        body: (
          <>
            <p className="pg-summary">{d.summary}</p>
            {d.pieces.slice(0, 2).map((p) => (
              <p key={p.kind + p.term} className="pg-piece">
                <code>{p.term}</code> {p.what}
              </p>
            ))}
          </>
        ),
      },
      d.summary,
    );
    // Only count it as explained if Drona actually got to say it.
    if (shown) explained.current.set(key, text);
  };

  // ---------------------------------------------------------------- steps
  useEffect(() => {
    if (state.completed || step.check.kind === 'manual') {
      decoRef.current?.clear();
      return;
    }
    const input = { files, activeFile: active };
    const result = verify(step.check, input);
    dispatch({ type: 'progress', stepId: step.stepId, passed: result.passed, failures: result.failures });

    const m = monacoRef.current;
    const editor = editorRef.current;
    if (!m || !editor) return;
    if (step.file && step.file === active && !result.passed) {
      const line = locate(step.check, input) ?? step.line ?? 1;
      const max = editor.getModel()?.getLineCount() ?? 1;
      const l = Math.min(Math.max(1, line), max);
      decoRef.current?.set([
        {
          range: new m.Range(l, 1, l, 1),
          options: {
            isWholeLine: true,
            className: 'mentor-line',
            glyphMarginClassName: 'mentor-glyph',
            glyphMarginHoverMessage: { value: `**Step ${state.index + 1}: ${step.title}**\n\n${step.instruction}` },
          },
        },
      ]);
    } else {
      decoRef.current?.clear();
    }
  }, [files, active, step, state.completed, state.index]);

  /** Where a step happens on screen, and what to tell the student there. */
  const stepGuide = useCallback(
    (s: LessonStep, fromShowMe: boolean): GuideMessage => {
      const base = { key: `step-${s.stepId}-${fromShowMe}`, tone: 'step' as const, ring: fromShowMe };
      if (s.uiTarget === 'workbench.view.explorer')
        return { ...base, target: 'act-explorer', title: s.title, body: <p>{s.instruction} This icon opens the Explorer: the list of files in your project.</p> };
      if (s.uiTarget === 'explorer.newFile') {
        if (!explorerOpen) return { ...base, target: 'act-explorer', title: 'First, open the Explorer', body: <p>Click this icon to show your files. Then I’ll show you the New File button.</p> };
        return { ...base, target: 'new-file', title: s.title, body: <p>{s.instruction} Click this button, type <code>{s.file ?? 'the file name'}</code> and press Enter.</p> };
      }
      if (s.uiTarget === 'livePreview') return { ...base, target: 'preview', title: s.title, body: <p>{s.instruction}</p> };
      if (s.file && files[s.file] === undefined)
        return { ...base, target: explorerOpen ? 'new-file' : 'act-explorer', title: `Create ${s.file} first`, body: <p>This step happens in <code>{s.file}</code>, which doesn’t exist yet. {explorerOpen ? 'Click New File and name it.' : 'Open the Explorer first.'}</p> };
      if (s.file && s.file !== active)
        return { ...base, target: `file:${s.file}`, title: `Open ${s.file}`, body: <p>This step happens in <code>{s.file}</code>. Click it to open it in the editor.</p> };
      const line = s.file ? (locate(s.check, { files, activeFile: active }) ?? s.line ?? 1) : 1;
      const body: ReactNode = (
        <>
          <p>{s.instruction}</p>
          {s.expectedCode && <pre className="pg-code">{s.expectedCode}</pre>}
          <p className="pg-why">
            <b>Why?</b> {s.whyExplanation}
          </p>
        </>
      );
      const fileText = s.file ? (files[s.file] ?? '') : '';
      return { ...base, target: fileText.trim() ? lineTarget(line) : 'editor', title: s.title, body };
    },
    [explorerOpen, files, active, lineTarget],
  );

  const stepSpeech = (s: LessonStep) => `${s.title}. ${s.instruction} ${s.whyTitle}. ${s.whyExplanation}`;

  // Introduce each new step: fly to where it happens and explain it.
  useEffect(() => {
    if (state.completed || tour !== null) return;
    const t = setTimeout(() => {
      if (guideRef.current && PRIORITY[guideRef.current.kind] > PRIORITY.step) return;
      revealLine(1);
      say('step', stepGuide(step, false), stepSpeech(step), { force: true });
    }, 450);
    return () => clearTimeout(t);
    // Only when the step itself changes, or the tour closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step.stepId, state.completed, tour === null]);

  // If the step is waiting on a file or button that moves, keep Drona pointing at the right place.
  useEffect(() => {
    const g = guideRef.current;
    if (g?.kind !== 'step' || state.justPassed) return;
    const next = stepGuide(step, Boolean(g.msg.ring));
    if (typeof next.target === 'string' && next.target !== g.msg.target) say('step', next, next.title, { force: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [explorerOpen, active, Object.keys(files).join('|')]);

  // pass → chime → praise → next step
  useEffect(() => {
    if (!state.justPassed) return;
    playChime();
    setCelebrate((c) => c + 1);
    log(`✓ Step ${state.index + 1} passed: ${step.title}`);
    const words = PRAISE[state.index % PRAISE.length]!;
    say('praise', { key: `praise-${step.stepId}`, target: null, tone: 'success', title: words, body: <p>{step.whyTitle}. Remember why: {step.whyExplanation}</p> }, words, { force: true });
    const t = setTimeout(() => {
      if (guideRef.current?.kind === 'praise') guideRef.current = null;
      dispatch({ type: 'advance' });
    }, ADVANCE_DELAY_MS);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.justPassed]);

  useEffect(() => saveLessonState(state), [state]);
  useEffect(() => setRevealCode(false), [step.stepId]);
  useEffect(() => {
    if (!state.completed) return;
    setPreviewOpen(true);
    setCelebrate((c) => c + 1);
    const next = lesson.homework ? ' Now try your homework: no code given this time, but I’ll check every task as you type.' : '';
    say(
      'praise',
      { key: 'done', target: null, tone: 'success', title: `Day ${lesson.day} complete!`, body: <p>You wrote every line yourself, and you know why each one is there.{next}</p> },
      `Day ${lesson.day} complete! You wrote every line yourself, and you know why each one is there.${next}`,
      { force: true },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.completed]);

  // ---------------------------------------------------------------- homework
  // Checked live like the steps, but no code is given: just the goal and a hint on request.
  const homework = lesson.homework;
  const hwResults = useMemo(
    () => (state.completed && homework ? homework.tasks.map((t) => verify(t.check, { files, activeFile: active })) : []),
    [state.completed, homework, files, active],
  );
  const hwDone = hwResults.filter((r) => r.passed).length;
  const hwAllDone = !!homework && hwResults.length > 0 && hwDone === homework.tasks.length;
  const [hwChecked, setHwChecked] = useState(false);
  const hwPrev = useRef<boolean[] | null>(null);
  useEffect(() => {
    if (!homework || !hwResults.length) return;
    const now = hwResults.map((r) => r.passed);
    const before = hwPrev.current;
    hwPrev.current = now;
    if (!before) return; // the first look isn't an achievement
    const newly = homework.tasks.find((_, i) => now[i] && !before[i]);
    if (!newly) return;
    playChime();
    setCelebrate((c) => c + 1);
    if (now.every(Boolean)) {
      writeStored(`mentor.homework.${lesson.id}`, true);
      say('praise', { key: 'hw-done', target: null, tone: 'success', title: 'Homework done! 🏆', body: <p>Every task passed, with no code given. That’s exactly how professionals learn: try, check, fix.</p> }, 'Homework done! Every task passed, with no code given. That is exactly how professionals learn.', { force: true });
    } else {
      const left = now.filter((x) => !x).length;
      say('praise', { key: `hw-${newly.id}`, target: null, tone: 'success', title: 'Task done!', body: <p>“{newly.text}” passed. {left} to go.</p> }, `Task done! ${left} to go.`, { force: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hwResults]);

  const hwTarget = (file?: string): GuideTarget | null => (!file || files[file] === undefined ? null : file === active ? 'editor' : `file:${file}`);
  const showHint = (i: number) => {
    const t = homework!.tasks[i]!;
    say('show', { key: `hint-${t.id}`, target: hwTarget(t.file), tone: 'info', title: 'A hint, not the answer 😉', body: <><p>{t.hint}</p>{t.file && <p className="pg-why">This happens in <code>{t.file}</code>.</p>}</> }, t.hint, { force: true });
  };
  const checkHomework = () => {
    setHwChecked(true);
    const i = hwResults.findIndex((r) => !r.passed);
    if (i < 0) return;
    const t = homework!.tasks[i]!;
    const why = hwResults[i]!.failures;
    say(
      'mistake',
      { key: `hwcheck-${t.id}-${why.join('|')}`, target: hwTarget(t.file), tone: 'warning', title: 'Almost! One thing is missing', body: <><p><b>{t.text}</b></p><ul className="pg-list">{why.slice(0, 2).map((f) => <li key={f}>{f}</li>)}</ul><p className="pg-why"><b>Hint:</b> {t.hint}</p></> },
      `Almost! ${why[0] ?? ''} Hint: ${t.hint}`,
      { force: true },
    );
  };

  // ---------------------------------------------------------------- tour
  useEffect(() => {
    if (tour === null) return;
    const stop = WORKBENCH_TOUR[tour]!;
    say(
      'tour',
      {
        key: `tour-${tour}`,
        target: stop.target,
        tone: 'tour',
        dim: true,
        title: stop.title,
        body: <p>{stop.body}</p>,
        nav: {
          index: tour,
          total: WORKBENCH_TOUR.length,
          onPrev: () => setTour((t) => Math.max(0, (t ?? 0) - 1)),
          onNext: () => setTour((t) => Math.min(WORKBENCH_TOUR.length - 1, (t ?? 0) + 1)),
        },
      },
      `${stop.title}. ${stop.body}`,
      { force: true },
    );
  }, [tour, say]);

  const closeGuide = () => {
    if (guideRef.current?.kind === 'tour') {
      setTour(null);
      writeStored(TOUR_SEEN_KEY, true);
    }
    hush();
  };

  // ---------------------------------------------------------------- actions
  const openFile = (name: string) => {
    setTabs((t) => (t.includes(name) ? t : [...t, name]));
    setActive(name);
    if (isNarrow()) setExplorerOpen(false);
  };

  const closeTab = (name: string) => {
    setTabs((t) => {
      const next = t.filter((x) => x !== name);
      if (active === name) setActive(next.at(-1) ?? null);
      return next;
    });
  };

  const toggleExplorer = () => {
    setExplorerOpen((o) => !o);
    if (!explorerOpen && step.uiTarget === 'workbench.view.explorer') dispatch({ type: 'confirmManual' });
  };

  const togglePreview = () => {
    if (!previewOpen && window.innerWidth <= 900 && guideRef.current?.kind !== 'tour') hush();
    setPreviewOpen((o) => !o);
    if (!previewOpen && step.uiTarget === 'livePreview') dispatch({ type: 'confirmManual' });
    log(previewOpen ? 'Live Preview stopped' : 'Live Preview started on http://127.0.0.1:5500/index.html');
  };

  /** Make an empty file and open it. Returns what's wrong with the name, if anything. */
  const createNamedFile = (raw: string): string | null => {
    const name = raw.trim();
    if (!/^(\.[\w-]+|[\w-]+(\.[\w-]+)*\.[a-z0-9]+)$/i.test(name)) return 'Use a name with an ending, like index.html or styles.css';
    if (modelsRef.current.has(name)) return `${name} already exists`;
    ensureModel(name, '');
    const snap = snapshot();
    setFiles(snap);
    writeStored(filesKey(lesson.id), snap);
    openFile(name);
    log(`Created ${name}`);
    return null;
  };

  const createFile = (e: FormEvent) => {
    e.preventDefault();
    const err = createNamedFile(newName);
    if (err) {
      setNewError(err);
      return;
    }
    setCreating(false);
    setNewName('');
    setNewError('');
  };

  const deleteFile = (name: string) => {
    if (!window.confirm(`Delete ${name}? Its code will be gone.`)) return;
    removeFile(name);
  };

  const removeFile = (name: string) => {
    log(`Deleted ${name}`);
    modelsRef.current.get(name)?.dispose();
    modelsRef.current.delete(name);
    closeTab(name);
    const snap = snapshot();
    setFiles(snap);
    writeStored(filesKey(lesson.id), snap);
  };

  const resetProject = () => {
    if (!window.confirm('Start this lab over? Your changes in this class are undone and the steps restart.')) return;
    for (const model of modelsRef.current.values()) model.dispose();
    modelsRef.current.clear();
    explained.current.clear();
    announced.current.clear();
    // Back to how the class started: the starter project (or an empty folder on Day 1).
    const start = lesson.starter ?? {};
    for (const [name, text] of Object.entries(start)) ensureModel(name, text);
    setTabs(Object.keys(start).slice(0, 3));
    setActive(Object.keys(start)[0] ?? null);
    setFiles(start);
    writeStored(filesKey(lesson.id), start);
    dispatch({ type: 'restart' });
    setExplorerOpen(lesson.steps[0]?.uiTarget !== 'workbench.view.explorer');
  };

  const goToMistake = (x: FileMistake) => {
    if (x.file !== active) openFile(x.file);
    setTimeout(() => {
      const ed = editorRef.current;
      ed?.setPosition({ lineNumber: x.line, column: x.column });
      ed?.focus();
      revealLine(x.line);
      setTimeout(() => showMistake(x, true), 120);
    }, 60);
  };

  const showMe = () => {
    setMentorOpen(false);
    revealLine(1);
    say('show', stepGuide(step, true), stepSpeech(step), { force: true });
  };

  // ---------------------------------------------------------------- derived
  const fileNames = Object.keys(files).sort();
  const exitPath = course ? trackPath(course.category, course.id) : '/';
  previewOpenRef.current = previewOpen;
  // What the preview page saved in localStorage (e.g. the task list), kept between reloads.
  const storageKey = `mentor.lab.${lesson.id}.storage`;
  const previewStorage = useRef<Record<string, string>>(readStored(storageKey, {}));
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = (e.data as { labStorage?: Record<string, string> } | null)?.labStorage;
      if (!data || typeof data !== 'object') return;
      previewStorage.current = data;
      writeStored(storageKey, data);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [storageKey]);
  const preview = useMemo(() => (previewOpen ? buildPreview(files, 'index.html', previewStorage.current) : null), [previewOpen, files]);
  const lang = active ? languageFor(active) : 'plaintext';
  const activeLines = useMemo(() => (active ? (files[active] ?? '').split('\n') : []), [files, active]);
  const lineInfo = useMemo(() => {
    const text = activeLines[cursor.line - 1] ?? '';
    return { text, d: text.trim() ? describeLine(activeLines, cursor.line - 1, lang) : null };
  }, [activeLines, cursor.line, lang]);
  const lineMistakes = activeMistakes.filter((x) => x.line === cursor.line);
  const stepIsManual = step.check.kind === 'manual';
  const autoManual = step.uiTarget === 'workbench.view.explorer' || step.uiTarget === 'livePreview';
  const errorCount = mistakes.filter((x) => x.severity === 'error').length;
  const warnCount = mistakes.filter((x) => x.severity === 'warning').length;
  const problemCount = mistakes.length + state.failures.length;

  // ---------------------------------------------------------------- VS Code workbench
  const toggleView = (v: SideView) => {
    if (v === 'explorer') return toggleExplorer();
    setSideView((cur) => (cur === v ? null : v));
  };
  /** Like VS Code's Ctrl+Shift+E/F/G…: opens (never closes) a view. */
  const openView = (v: SideView) => {
    if (v === 'explorer' && !explorerOpen) return toggleExplorer();
    setSideView(v);
  };
  const showPanel = (id: PanelTab) => {
    setPanelTab(id);
    setPanelCollapsed(false);
  };
  const goToLine = (line: number) => {
    const ed = editorRef.current;
    if (!ed) return;
    ed.setPosition({ lineNumber: line, column: 1 });
    revealLine(line);
    ed.focus();
  };
  const openHit = (h: SearchHit) => {
    openFile(h.file);
    setTimeout(() => {
      const ed = editorRef.current;
      ed?.setSelection({ startLineNumber: h.line, startColumn: h.column, endLineNumber: h.line, endColumn: h.column + h.length });
      revealLine(h.line);
      ed?.focus();
    }, 60);
  };
  const replaceAll = (re: RegExp, replacement: string) => {
    let n = 0;
    for (const model of modelsRef.current.values()) {
      const text = model.getValue();
      n += text.match(new RegExp(re.source, re.flags))?.length ?? 0;
      const next = text.replace(new RegExp(re.source, re.flags), replacement);
      if (next !== text) model.pushEditOperations([], [{ range: model.getFullModelRange(), text: next }], () => null);
    }
    log(`Replaced ${n} match${n === 1 ? '' : 'es'} of "${re.source}" with "${replacement}"`);
  };

  // Source Control: commits are named checkpoints, kept with the lab.
  const commitsKey = `mentor.lab.${lesson.id}.commits`;
  const [commits, setCommits] = useState<Commit[]>(() => readStored<Commit[]>(commitsKey, []));
  const [commitBase, setCommitBase] = useState<Files>(() => readStored<Files>(`${commitsKey}.base`, lesson.starter ?? {}));
  const commit = (message: string) => {
    const c: Commit = { id: Date.now().toString(36), message, at: Date.now(), files: Object.keys(files).length };
    const next = [c, ...commits].slice(0, 50);
    setCommits(next);
    writeStored(commitsKey, next);
    setCommitBase(files);
    writeStored(`${commitsKey}.base`, files);
    log(`Committed on main: ${message}`);
  };
  const changeCount = useMemo(() => {
    let n = 0;
    for (const f of Object.keys(files)) if (commitBase[f] !== files[f]) n++;
    for (const f of Object.keys(commitBase)) if (!(f in files)) n++;
    return n;
  }, [files, commitBase]);

  // Debug Console: what the preview page prints. A fresh page load starts a fresh console.
  const [consoleLines, setConsoleLines] = useState<{ id: number; level: string; text: string }[]>([]);
  const conId = useRef(0);
  const [previewKey, setPreviewKey] = useState(0);
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const con = (e.data as { labConsole?: { level: string; text: string } } | null)?.labConsole;
      if (!con || typeof con !== 'object') return;
      setConsoleLines((l) => [...l.slice(-299), { id: ++conId.current, level: String(con.level), text: String(con.text).slice(0, 2000) }]);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);
  // Every reload of the page (each edit, or Reload) starts a fresh console, like a browser does.
  useEffect(() => setConsoleLines([]), [preview, previewKey]);
  const consoleErrors = consoleLines.filter((c) => c.level === 'error').length;

  // Minimap and word wrap, like View → Minimap / Word Wrap.
  const [minimap, setMinimapState] = useState(() => readStored(MINIMAP_KEY, true));
  const [wordWrap, setWordWrap] = useState(true);
  useEffect(() => {
    const apply = () => editorRef.current?.updateOptions({ minimap: { enabled: minimap && window.innerWidth > 1180, scale: 1, showSlider: 'mouseover' }, wordWrap: wordWrap ? 'on' : 'off' });
    apply();
    window.addEventListener('resize', apply);
    return () => window.removeEventListener('resize', apply);
  }, [minimap, wordWrap]);
  const setMinimap = (v: boolean) => {
    setMinimapState(v);
    writeStored(MINIMAP_KEY, v);
  };

  const [quick, setQuick] = useState<QuickMode | null>(null);
  const [termClear, setTermClear] = useState(0);
  const [panelMax, setPanelMax] = useState(false);
  const toggleTerminal = () => (panelTab === 'terminal' && !panelCollapsed ? setPanelCollapsed(true) : showPanel('terminal'));
  const save = () => {
    scheduleSync();
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 1200);
    if (active) log(`Saved ${active}`);
  };

  // Ask Drona: the chat box at the bottom of the side bar.
  const [chat, setChat] = useState<{ id: number; role: 'you' | 'drona'; text: string }[]>([]);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const askDrona = async (e?: FormEvent) => {
    e?.preventDefault();
    const q = question.trim();
    if (!q || asking) return;
    setQuestion('');
    setChat((c) => [...c, { id: Date.now(), role: 'you', text: q }]);
    setAsking(true);
    const code = active ? `\nThe student's ${active}:\n${(files[active] ?? '').slice(0, 1500)}` : '';
    const a = await askMentor(q, { lessonTitle: lesson.title, boardText: `Code Lab step ${state.index + 1}: ${step.title}. ${step.instruction}${code}` });
    setAsking(false);
    setChat((c) => [...c, { id: Date.now() + 1, role: 'drona', text: a.text }]);
    if (readStored(VOICE_KEY, true)) {
      speechRef.current?.cancel();
      setTalking(true);
      speechRef.current = speak(a.text, { muted: false, onEnd: () => setTalking(false) });
    }
  };

  // ---- menus and the Command Palette: one list of commands ----
  const ed = (id: string) => () => {
    const e = editorRef.current;
    if (!e) return;
    e.focus();
    e.trigger('menu', id, null);
  };
  const noFile = !active;
  const cmd = (id: string, label: string, run: () => void, extra: Partial<Command> = {}): Command => ({ id, label, run, ...extra });
  const menus: Menu[] = [
    {
      label: 'File',
      items: [
        cmd('file.new', 'New File…', () => { openView('explorer'); setCreating(true); }, { keys: 'Ctrl+Alt+N' }),
        cmd('file.goto', 'Go to File…', () => setQuick('files'), { keys: 'Ctrl+P', category: 'Go' }),
        'sep',
        cmd('file.save', 'Save', save, { keys: 'Ctrl+S', disabled: noFile }),
        cmd('file.autosave', 'Auto Save', () => {}, { checked: true }),
        'sep',
        cmd('file.revert', 'Start This Lab Over…', resetProject),
        cmd('file.vscode', 'Do This Lesson in My Own VS Code', () => navigate(`/learn/${lesson.id}`)),
        'sep',
        cmd('file.class', 'Back to the Classroom', () => navigate(`/class/${lesson.id}`)),
        cmd('file.exit', 'Exit to the Course', () => navigate(exitPath)),
      ],
    },
    {
      label: 'Edit',
      items: [
        cmd('edit.undo', 'Undo', ed('undo'), { keys: 'Ctrl+Z', disabled: noFile }),
        cmd('edit.redo', 'Redo', ed('redo'), { keys: 'Ctrl+Y', disabled: noFile }),
        'sep',
        cmd('edit.cut', 'Cut', ed('editor.action.clipboardCutAction'), { keys: 'Ctrl+X', disabled: noFile }),
        cmd('edit.copy', 'Copy', ed('editor.action.clipboardCopyAction'), { keys: 'Ctrl+C', disabled: noFile }),
        'sep',
        cmd('edit.find', 'Find', ed('actions.find'), { keys: 'Ctrl+F', disabled: noFile }),
        cmd('edit.replace', 'Replace', ed('editor.action.startFindReplaceAction'), { keys: 'Ctrl+H', disabled: noFile }),
        'sep',
        cmd('edit.findInFiles', 'Find in Files', () => openView('search'), { keys: 'Ctrl+Shift+F' }),
        'sep',
        cmd('edit.comment', 'Toggle Line Comment', ed('editor.action.commentLine'), { keys: 'Ctrl+/', disabled: noFile }),
        cmd('edit.blockComment', 'Toggle Block Comment', ed('editor.action.blockComment'), { keys: 'Shift+Alt+A', disabled: noFile }),
        cmd('edit.format', 'Format Document', ed('editor.action.formatDocument'), { keys: 'Shift+Alt+F', disabled: noFile }),
      ],
    },
    {
      label: 'Selection',
      items: [
        cmd('sel.all', 'Select All', ed('editor.action.selectAll'), { keys: 'Ctrl+A', disabled: noFile }),
        cmd('sel.expand', 'Expand Selection', ed('editor.action.smartSelect.expand'), { keys: 'Shift+Alt+→', disabled: noFile }),
        cmd('sel.shrink', 'Shrink Selection', ed('editor.action.smartSelect.shrink'), { keys: 'Shift+Alt+←', disabled: noFile }),
        'sep',
        cmd('sel.copyUp', 'Copy Line Up', ed('editor.action.copyLinesUpAction'), { keys: 'Shift+Alt+↑', disabled: noFile }),
        cmd('sel.copyDown', 'Copy Line Down', ed('editor.action.copyLinesDownAction'), { keys: 'Shift+Alt+↓', disabled: noFile }),
        cmd('sel.moveUp', 'Move Line Up', ed('editor.action.moveLinesUpAction'), { keys: 'Alt+↑', disabled: noFile }),
        cmd('sel.moveDown', 'Move Line Down', ed('editor.action.moveLinesDownAction'), { keys: 'Alt+↓', disabled: noFile }),
        'sep',
        cmd('sel.cursorAbove', 'Add Cursor Above', ed('editor.action.insertCursorAbove'), { keys: 'Ctrl+Alt+↑', disabled: noFile }),
        cmd('sel.cursorBelow', 'Add Cursor Below', ed('editor.action.insertCursorBelow'), { keys: 'Ctrl+Alt+↓', disabled: noFile }),
        cmd('sel.next', 'Add Next Occurrence', ed('editor.action.addSelectionToNextFindMatch'), { keys: 'Ctrl+D', disabled: noFile }),
      ],
    },
    {
      label: 'View',
      items: [
        cmd('view.palette', 'Command Palette…', () => setQuick('commands'), { keys: 'Ctrl+Shift+P' }),
        'sep',
        cmd('view.explorer', 'Explorer', () => openView('explorer'), { keys: 'Ctrl+Shift+E', checked: sideView === 'explorer' }),
        cmd('view.search', 'Search', () => openView('search'), { keys: 'Ctrl+Shift+F', checked: sideView === 'search' }),
        cmd('view.scm', 'Source Control', () => openView('scm'), { keys: 'Ctrl+Shift+G', checked: sideView === 'scm' }),
        cmd('view.run', 'Run', () => openView('run'), { keys: 'Ctrl+Shift+D', checked: sideView === 'run' }),
        cmd('view.extensions', 'Extensions', () => openView('extensions'), { keys: 'Ctrl+Shift+X', checked: sideView === 'extensions' }),
        'sep',
        cmd('view.problems', 'Problems', () => showPanel('problems'), { keys: 'Ctrl+Shift+M' }),
        cmd('view.output', 'Output', () => showPanel('output'), { keys: 'Ctrl+Shift+U' }),
        cmd('view.debug', 'Debug Console', () => showPanel('debug'), { keys: 'Ctrl+Shift+Y' }),
        cmd('view.terminal', 'Terminal', toggleTerminal, { keys: 'Ctrl+`' }),
        'sep',
        cmd('view.sidebar', 'Primary Side Bar', () => setSideView(sideView ? null : 'explorer'), { keys: 'Ctrl+B', checked: !!sideView }),
        cmd('view.panel', 'Panel', () => setPanelCollapsed((c) => !c), { keys: 'Ctrl+J', checked: !panelCollapsed }),
        cmd('view.drona', 'Drona (Secondary Side Bar)', () => setChatHidden((h) => !h), { keys: 'Ctrl+Alt+B', checked: !chatHidden }),
        'sep',
        cmd('view.minimap', 'Minimap', () => setMinimap(!minimap), { checked: minimap }),
        cmd('view.wrap', 'Word Wrap', () => setWordWrap((w) => !w), { keys: 'Alt+Z', checked: wordWrap }),
        'sep',
        cmd('view.zoomIn', 'Zoom In', ed('editor.action.fontZoomIn'), { keys: 'Ctrl+=' }),
        cmd('view.zoomOut', 'Zoom Out', ed('editor.action.fontZoomOut'), { keys: 'Ctrl+-' }),
        cmd('view.zoomReset', 'Reset Zoom', ed('editor.action.fontZoomReset'), { keys: 'Ctrl+NumPad0' }),
      ],
    },
    {
      label: 'Go',
      items: [
        cmd('go.file', 'Go to File…', () => setQuick('files'), { keys: 'Ctrl+P' }),
        cmd('go.line', 'Go to Line/Column…', ed('editor.action.gotoLine'), { keys: 'Ctrl+G', disabled: noFile }),
        cmd('go.symbol', 'Go to Symbol in Editor…', ed('editor.action.quickOutline'), { keys: 'Ctrl+Shift+O', disabled: noFile }),
        'sep',
        cmd('go.nextProblem', 'Next Problem', ed('editor.action.marker.nextInFiles'), { keys: 'F8', disabled: noFile }),
        cmd('go.prevProblem', 'Previous Problem', ed('editor.action.marker.prevInFiles'), { keys: 'Shift+F8', disabled: noFile }),
        'sep',
        cmd('go.bracket', 'Go to Bracket', ed('editor.action.jumpToBracket'), { keys: 'Ctrl+Shift+\\', disabled: noFile }),
      ],
    },
    {
      label: 'Run',
      items: [
        cmd('run.preview', previewOpen ? 'Stop Live Preview' : 'Start Live Preview', togglePreview, { keys: 'F5' }),
        cmd('run.reload', 'Reload Preview', () => setPreviewKey((k) => k + 1), { disabled: !previewOpen }),
        cmd('run.console', 'Open Debug Console', () => showPanel('debug'), { keys: 'Ctrl+Shift+Y' }),
        'sep',
        cmd('run.showMe', 'Show Me This Step', showMe),
      ],
    },
    {
      label: 'Terminal',
      items: [
        cmd('term.new', 'New Terminal', () => showPanel('terminal'), { keys: 'Ctrl+Shift+`' }),
        cmd('term.clear', 'Clear Terminal', () => { showPanel('terminal'); setTermClear((k) => k + 1); }),
      ],
    },
    {
      label: 'Help',
      items: [
        cmd('help.tour', 'Welcome Tour', () => setTour(0)),
        cmd('help.commands', 'Show All Commands', () => setQuick('commands'), { keys: 'Ctrl+Shift+P' }),
        'sep',
        cmd('help.step', 'Show Me This Step', showMe),
        cmd('help.line', 'Explain This Line', () => showPanel('line')),
        cmd('help.file', 'Explain the Whole File', () => showPanel('file')),
        cmd('help.voice', voice ? 'Turn Drona’s Voice Off' : 'Turn Drona’s Voice On', () => setVoice(!voice)),
        cmd('help.explain', 'Explain as I Type', () => setExplainAsType(!explainAsType), { checked: explainAsType }),
      ],
    },
  ];
  const allCommands = useMemo(() => {
    const seen = new Set<string>();
    return menus.flatMap((m) =>
      m.items.flatMap((i) => (i === 'sep' || seen.has(i.label) || !seen.add(i.label) ? [] : [{ ...i, category: i.category ?? m.label }])),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quick]);

  // VS Code's keyboard shortcuts for the workbench (the editor's own ones still work).
  const keyRef = useRef<(e: KeyboardEvent) => boolean>(() => false);
  keyRef.current = (e) => {
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;
    const back = e.code === 'Backquote';
    if (e.key === 'F1' || (ctrl && e.shiftKey && k === 'p')) setQuick('commands');
    else if (ctrl && !e.shiftKey && !e.altKey && k === 'p') setQuick('files');
    else if (ctrl && e.shiftKey && k === 'e') openView('explorer');
    else if (ctrl && e.shiftKey && k === 'f') openView('search');
    else if (ctrl && e.shiftKey && k === 'g') openView('scm');
    else if (ctrl && e.shiftKey && k === 'd') openView('run');
    else if (ctrl && e.shiftKey && k === 'x') openView('extensions');
    else if (ctrl && e.shiftKey && k === 'm') showPanel('problems');
    else if (ctrl && e.shiftKey && k === 'u') showPanel('output');
    else if (ctrl && e.shiftKey && k === 'y') showPanel('debug');
    else if (ctrl && e.altKey && k === 'b') setChatHidden((h) => !h);
    else if (ctrl && !e.shiftKey && k === 'b') setSideView((v) => (v ? null : 'explorer'));
    else if (ctrl && !e.shiftKey && k === 'j') setPanelCollapsed((c) => !c);
    else if (ctrl && back) (e.shiftKey ? showPanel('terminal') : toggleTerminal());
    else if (e.altKey && !ctrl && k === 'z') setWordWrap((w) => !w);
    else if (e.key === 'F5') togglePreview();
    else if (ctrl && !e.shiftKey && k === 's') save();
    else return false;
    return true;
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (keyRef.current(e)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const symbols = useMemo(() => (active ? outline(files[active] ?? '', lang) : []), [files, active, lang]);

  const mentorCard = state.completed ? (
            homework ? (
              <div className={`lm-card hw ${hwAllDone ? 'passed' : ''}`}>
                <div className="lm-progress">
                  <span>
                    Homework · {hwDone}/{homework.tasks.length}
                  </span>
                  <span className="lm-bar">
                    <span style={{ width: `${(hwDone / homework.tasks.length) * 100}%` }} />
                  </span>
                </div>
                <h3>{hwAllDone ? <>🏆 Homework done!</> : <>📝 {homework.title}</>}</h3>
                <p>{homework.brief}</p>
                <ol className="hw-tasks">
                  {homework.tasks.map((t, i) => {
                    const ok = hwResults[i]?.passed;
                    return (
                      <li key={t.id} className={ok ? 'ok' : ''}>
                        <span className="hw-mark" aria-label={ok ? 'Done' : 'Not done yet'}>
                          {ok ? <Check size={13} /> : i + 1}
                        </span>
                        <div>
                          <p>{t.text}</p>
                          {!ok && hwChecked && hwResults[i]?.failures[0] && <p className="hw-miss">{hwResults[i]!.failures[0]}</p>}
                          {!ok && (
                            <button className="link-btn" onClick={() => showHint(i)}>
                              <Lightbulb size={13} /> Hint
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
                <div className="lm-actions">
                  {hwAllDone ? (
                    <NextClassButton lessonDay={lesson.day} courseId={course?.id} />
                  ) : (
                    <button className="btn" onClick={checkHomework}>
                      <Check size={15} /> Check my homework
                    </button>
                  )}
                  <button className="btn btn-quiet" onClick={() => dispatch({ type: 'restart' })}>
                    Redo the steps
                  </button>
                </div>
              </div>
            ) : (
              <div className="lm-card done">
                <span className="done-mark" aria-hidden>
                  ✓
                </span>
                <h3>Day {lesson.day} complete!</h3>
                <p>You wrote every line yourself, and you know why each one is there. Look at it live in the preview.</p>
                <NextClassButton lessonDay={lesson.day} courseId={course?.id} />
                <button className="btn btn-quiet" onClick={() => dispatch({ type: 'restart' })}>
                  Practice again
                </button>
              </div>
            )
          ) : (
            <div className={`lm-card ${state.justPassed ? 'passed' : ''}`}>
              <div className="lm-progress">
                <span>
                  Step {state.index + 1} of {lesson.steps.length}
                </span>
                <span className="lm-bar">
                  <span style={{ width: `${(state.passed.length / lesson.steps.length) * 100}%` }} />
                </span>
              </div>
              <h3>
                {state.justPassed ? (
                  <>
                    <Check size={18} /> Done!
                  </>
                ) : (
                  step.title
                )}
              </h3>
              <p className="lm-instr">{step.instruction}</p>
              {step.expectedCode &&
                (revealCode ? (
                  <pre className="lm-code">{step.expectedCode}</pre>
                ) : (
                  <button className="link-btn" onClick={() => setRevealCode(true)}>
                    Show me the code to type
                  </button>
                ))}
              <div className="lm-why">
                <Lightbulb size={15} /> <strong>{step.whyTitle}</strong>
              </div>
              <p className="lm-why-body">{step.whyExplanation}</p>
              {!state.justPassed && state.failures.length > 0 && (
                <ul className="lm-fail">
                  {state.failures.slice(0, 2).map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
              <div className="lm-actions">
                <button className="btn btn-quiet" onClick={() => dispatch({ type: 'goto', index: state.index - 1 })} disabled={state.index === 0}>
                  Back
                </button>
                <button className="btn btn-quiet" onClick={showMe}>
                  <Hand size={15} /> Show me
                </button>
                {stepIsManual && !autoManual ? (
                  <button className="btn" onClick={() => dispatch({ type: 'confirmManual' })}>
                    I did it
                  </button>
                ) : (
                  <button className="btn btn-quiet" onClick={() => dispatch({ type: 'advance' })} title="Skip this step">
                    Skip
                  </button>
                )}
              </div>
              <p className="lm-live">
                {stepIsManual ? (autoManual ? 'I notice when you do it.' : 'Tell me when you have done it.') : 'I check your code live as you type.'}
              </p>
            </div>
          );

  const sideBar = (() => {
    switch (sideView) {
      case 'explorer':
        return (
          <aside className="lab-explorer" data-tour="explorer" aria-label="Explorer">
            <ViewHead title="Explorer">
              <button className="ex-icon" onClick={resetProject} title="Start the lab over">
                <RotateCcw size={14} />
              </button>
            </ViewHead>
            <div className="vs-section open grow">
              <div className="ex-folder">
                <ChevronDown size={15} />
                <strong>MY-FIRST-SITE</strong>
                <button className="ex-icon" data-tour="new-file" onClick={() => setCreating(true)} title="New File…">
                  <FilePlus2 size={15} />
                </button>
                <button className="ex-icon" onClick={() => setQuick('files')} title="Go to File… (Ctrl+P)">
                  <Search size={14} />
                </button>
              </div>
              <ul className="ex-files">
                {fileNames.map((name) => {
                  const n = mistakes.filter((x) => x.file === name && x.severity !== 'info');
                  return (
                    <li key={name}>
                      <button className={`ex-file ${name === active ? 'on' : ''}`} onClick={() => openFile(name)} data-tour={`file:${name}`}>
                        <FileIcon name={name} />
                        <span className={n.some((x) => x.severity === 'error') ? 'has-error' : n.length ? 'has-warning' : ''}>{name}</span>
                        {n.length > 0 && <span className="ex-count">{n.length}</span>}
                      </button>
                      <button className="ex-del" onClick={() => deleteFile(name)} aria-label={`Delete ${name}`}>
                        <Trash2 size={13} />
                      </button>
                    </li>
                  );
                })}
                {creating && (
                  <li>
                    <form onSubmit={createFile} className="ex-new">
                      <input
                        autoFocus
                        value={newName}
                        placeholder="file name, e.g. index.html"
                        onChange={(e) => {
                          setNewName(e.target.value);
                          setNewError('');
                        }}
                        onBlur={() => !newName && setCreating(false)}
                        onKeyDown={(e) => e.key === 'Escape' && setCreating(false)}
                        aria-label="New file name"
                      />
                      {newError && <span className="ex-err">{newError}</span>}
                    </form>
                  </li>
                )}
                {fileNames.length === 0 && !creating && <li className="ex-empty">Empty folder. Click the New File icon above to make your first file.</li>}
              </ul>
            </div>
            <Section title="Outline" defaultOpen={false}>
              <OutlineList symbols={symbols} onPick={goToLine} />
            </Section>
            <Section title="Timeline" defaultOpen={false}>
              {commits.length ? (
                <ul className="vs-graph">
                  {commits.slice(0, 8).map((c) => (
                    <li key={c.id}>
                      <GitCommitHorizontal size={15} />
                      <span className="vs-graph-msg">{c.message}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="vs-empty">Saved automatically as you type. Commit in Source Control to add a checkpoint here.</p>
              )}
            </Section>
          </aside>
        );
      case 'search':
        return (
          <aside className="lab-explorer" aria-label="Search">
            <SearchView files={files} onOpen={openHit} onReplaceAll={replaceAll} />
          </aside>
        );
      case 'scm':
        return (
          <aside className="lab-explorer" aria-label="Source Control">
            <ScmView files={files} base={commitBase} commits={commits} onCommit={commit} onOpen={openFile} />
          </aside>
        );
      case 'run':
        return (
          <aside className="lab-explorer" aria-label="Run and Debug">
            <RunView previewOpen={previewOpen} onPreview={togglePreview} onDebugConsole={() => showPanel('debug')} onCheck={showMe} />
          </aside>
        );
      case 'extensions':
        return (
          <aside className="lab-explorer" aria-label="Extensions">
            <ExtensionsView />
          </aside>
        );
      default:
        return null;
    }
  })();

  const crumbs = active ? symbolPath(files[active] ?? '', lang, cursor.line) : [];

  return (
    <div className={`codelab ${chatHidden ? 'no-chat' : ''} ${panelMax ? 'panel-max' : ''}`}>
      {/* ---------- title bar ---------- */}
      <header className="lab-title">
        <button className="vs-app-icon" onClick={() => goBack(`/class/${lesson.id}`)} title="Go back">
          <ArrowLeft size={15} />
        </button>
        <MenuBar menus={menus} />
        <div className="vs-command-center">
          <button className="vs-nav-arrow" onClick={() => goBack(`/class/${lesson.id}`)} title="Go back">
            <ArrowLeft size={15} />
          </button>
          <button className="vs-cc" onClick={() => setQuick('files')} title="Search files (Ctrl+P), run commands (Ctrl+Shift+P)">
            <Search size={14} />
            <span className="vs-cc-text">
              my-first-site <span className="vs-cc-day">· Day {lesson.day}: {lesson.title}</span>
            </span>
          </button>
        </div>
        <div className="vs-title-actions">
          <button className={`vs-layout ${sideView ? 'on' : ''}`} onClick={() => setSideView(sideView ? null : 'explorer')} title="Toggle Primary Side Bar (Ctrl+B)" aria-pressed={!!sideView}>
            <PanelLeft size={16} />
          </button>
          <button className={`vs-layout ${!panelCollapsed ? 'on' : ''}`} onClick={() => setPanelCollapsed((c) => !c)} title="Toggle Panel (Ctrl+J)" aria-pressed={!panelCollapsed}>
            <PanelBottom size={16} />
          </button>
          <button className={`vs-layout ${!chatHidden ? 'on' : ''}`} onClick={() => setChatHidden((h) => !h)} title="Toggle Drona (Ctrl+Alt+B)" aria-pressed={!chatHidden}>
            <PanelRight size={16} />
          </button>
          <button className="vs-class-btn" onClick={() => navigate(`/class/${lesson.id}`)} title="Back to the classroom">
            <Presentation size={14} /> <span className="lbl">Classroom</span>
          </button>
        </div>
      </header>

      <div className="lab-body">
        {/* ---------- activity bar ---------- */}
        <nav className="lab-activity" data-tour="activity" aria-label="Activity bar">
          <button className={`act ${sideView === 'explorer' ? 'on' : ''}`} onClick={toggleExplorer} data-tour="act-explorer" title="Explorer (Ctrl+Shift+E)" aria-pressed={sideView === 'explorer'}>
            <Files size={24} strokeWidth={1.5} />
          </button>
          <button className={`act ${sideView === 'search' ? 'on' : ''}`} onClick={() => toggleView('search')} title="Search (Ctrl+Shift+F)" aria-pressed={sideView === 'search'}>
            <Search size={24} strokeWidth={1.5} />
          </button>
          <button className={`act ${sideView === 'scm' ? 'on' : ''}`} onClick={() => toggleView('scm')} title="Source Control (Ctrl+Shift+G)" aria-pressed={sideView === 'scm'}>
            <GitBranch size={24} strokeWidth={1.5} />
            {changeCount > 0 && <span className="act-badge">{changeCount}</span>}
          </button>
          <button className={`act ${sideView === 'run' ? 'on' : ''}`} onClick={() => toggleView('run')} title="Run and Debug (Ctrl+Shift+D)" aria-pressed={sideView === 'run'}>
            <Play size={24} strokeWidth={1.5} />
          </button>
          <button className={`act ${sideView === 'extensions' ? 'on' : ''}`} onClick={() => toggleView('extensions')} title="Extensions (Ctrl+Shift+X)" aria-pressed={sideView === 'extensions'}>
            <Blocks size={24} strokeWidth={1.5} />
          </button>
          <span className="spacer" />
          <button className="act" onClick={() => navigate('/')} title="Accounts: your dashboard">
            <CircleUserRound size={24} strokeWidth={1.5} />
          </button>
          <button className="act" onClick={() => setQuick('commands')} title="Manage: Command Palette (Ctrl+Shift+P)">
            <Settings size={24} strokeWidth={1.5} />
          </button>
        </nav>

        {sideBar}

        {/* ---------- editor + panel ---------- */}
        <section className="lab-center">
          <div className="lab-split">
            <div className="lab-editor-col">
              <div className="lab-tabs" data-tour="tabs" role="tablist">
                {tabs.map((t) => {
                  const bad = mistakes.some((x) => x.file === t && x.severity === 'error');
                  return (
                    <div key={t} className={`lab-tab ${t === active ? 'on' : ''}`} role="tab" aria-selected={t === active}>
                      <button onClick={() => setActive(t)}>
                        <FileIcon name={t} />
                        <span className={bad ? 'has-error' : ''}>{t}</span>
                      </button>
                      <button className="tab-x" onClick={() => closeTab(t)} aria-label={`Close ${t}`}>
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
                <span className="spacer" />
                <div className="vs-editor-actions">
                  <button className={`lab-golive ${previewOpen ? 'on' : ''}`} data-tour="preview" onClick={togglePreview} title="Show Preview (Live Preview)">
                    <Eye size={15} /> <span className="lbl">{previewOpen ? 'Hide Preview' : 'Show Preview'}</span>
                  </button>
                  <button className="vs-ea" onClick={() => setQuick('commands')} title="More Actions…">
                    <Ellipsis size={16} />
                  </button>
                </div>
              </div>
              {active && (
                <div className="lab-crumbs">
                  my-first-site <ChevronRight size={13} /> <FileIcon name={active} /> {active}
                  {crumbs.map((c, i) => (
                    <span key={i} className="vs-crumb">
                      <ChevronRight size={13} /> <span className="vs-sym k-tag">{lang === 'css' ? '#' : '◇'}</span> {c}
                    </span>
                  ))}
                </div>
              )}
              <div className="lab-editor" data-tour="editor">
                <div ref={hostRef} className="monaco-host" style={{ visibility: active ? 'visible' : 'hidden' }} />
                {!active && (
                  <div className="lab-welcome">
                    <FileCode2 size={96} strokeWidth={0.8} />
                    <dl>
                      <dt>Show All Commands</dt>
                      <dd>
                        <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>
                      </dd>
                      <dt>Go to File</dt>
                      <dd>
                        <kbd>Ctrl</kbd>+<kbd>P</kbd>
                      </dd>
                      <dt>New File</dt>
                      <dd>Explorer → New File icon</dd>
                      <dt>Toggle Terminal</dt>
                      <dd>
                        <kbd>Ctrl</kbd>+<kbd>`</kbd>
                      </dd>
                      <dt>HTML skeleton</dt>
                      <dd>
                        <kbd>!</kbd> then <kbd>Tab</kbd>
                      </dd>
                    </dl>
                  </div>
                )}
              </div>
            </div>

            {previewOpen && (
              <div className="lab-preview">
                <div className="lab-tabs pv-tabs">
                  <div className="lab-tab on">
                    <button>
                      <Globe size={14} className="pv-globe" /> Preview index.html
                    </button>
                    <button className="tab-x" onClick={() => setPreviewOpen(false)} aria-label="Close preview">
                      <X size={14} />
                    </button>
                  </div>
                  <span className="spacer" />
                  <button className="pv-close" onClick={() => setPreviewOpen(false)} aria-label="Back to code">
                    <X size={15} /> <span className="lbl">Back to code</span>
                  </button>
                </div>
                <div className="pv-bar">
                  <button className="vs-ea" disabled aria-label="Back">
                    <ArrowLeft size={14} />
                  </button>
                  <button className="vs-ea" onClick={() => setPreviewKey((k) => k + 1)} title="Reload" aria-label="Reload">
                    <RotateCw size={14} />
                  </button>
                  <span className="pv-url">http://127.0.0.1:5500/index.html</span>
                  <span className="pv-live">
                    <span className="dot" /> Live
                  </span>
                </div>
                {preview !== null ? (
                  <iframe key={previewKey} title="Live preview of index.html" sandbox="allow-scripts allow-forms allow-modals" srcDoc={preview} />
                ) : (
                  <div className="pv-empty">Create index.html and your page appears here.</div>
                )}
              </div>
            )}
          </div>

          {/* ---------- bottom panel ---------- */}
          <div className={`lab-panel ${panelCollapsed ? 'collapsed' : ''}`} data-tour="panel">
            <div className="panel-tabs" role="tablist">
              {PANEL_TABS.map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={panelTab === id}
                  className={`${panelTab === id ? 'on' : ''} ${id === 'line' ? 'drona-first' : ''}`}
                  onClick={() => {
                    if (panelTab === id) setPanelCollapsed((c) => !c);
                    else showPanel(id);
                  }}
                >
                  {label}
                  {id === 'problems' && problemCount > 0 && <span className={`pt-badge ${errorCount ? 'err' : ''}`}>{problemCount}</span>}
                  {id === 'debug' && consoleErrors > 0 && <span className="pt-badge err">{consoleErrors}</span>}
                </button>
              ))}
              <span className="spacer" />
              {panelTab === 'terminal' && (
                <button className="vs-ea" onClick={() => setTermClear((k) => k + 1)} title="Clear Terminal">
                  <Trash2 size={14} />
                </button>
              )}
              {panelTab === 'debug' && (
                <button className="vs-ea" onClick={() => setConsoleLines([])} title="Clear Console">
                  <Ban size={14} />
                </button>
              )}
              <button className="vs-ea" onClick={() => setPanelMax((m) => !m)} title={panelMax ? 'Restore Panel Size' : 'Maximize Panel Size'}>
                {panelMax ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
              </button>
              <button className="vs-ea" onClick={() => setPanelCollapsed(true)} title="Hide Panel (Ctrl+J)">
                <X size={15} />
              </button>
            </div>
            <div className={`panel-body ${panelTab === 'terminal' ? 'flush' : ''}`}>
              {panelTab === 'line' &&
                (active ? (
                  <LineExplain line={cursor.line} text={lineInfo.text} d={lineInfo.d} mistakes={lineMistakes} />
                ) : (
                  <p className="panel-empty">Open a file and put your cursor on any line. I’ll explain what it does and why.</p>
                ))}
              {panelTab === 'file' && (
                <WholeFile
                  name={active}
                  lines={activeLines}
                  lang={lang}
                  mistakes={activeMistakes}
                  onPick={goToLine}
                />
              )}
              {panelTab === 'problems' &&
                (problemCount ? (
                  <ul className="problems">
                    {mistakes.map((x) => (
                      <li key={x.id + x.line}>
                        <button onClick={() => goToMistake(x)}>
                          <SeverityIcon s={x.severity} />
                          <span className="pb-main">
                            <strong>{x.title}</strong>
                            <span className="pb-fix">Fix: {x.fix}</span>
                          </span>
                          <span className="pb-where">
                            {x.file} [Ln {x.line}, Col {x.column}]
                          </span>
                        </button>
                      </li>
                    ))}
                    {state.failures.map((f) => (
                      <li key={f}>
                        <button onClick={showMe}>
                          <Lightbulb size={14} className="sev-step" />
                          <span className="pb-main">
                            <strong>Step {state.index + 1}: not done yet</strong>
                            <span className="pb-fix">{f}</span>
                          </span>
                          <span className="pb-where">{step.file ?? ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="panel-empty">No problems have been detected in the workspace.</p>
                ))}
              {panelTab === 'output' && (
                <div className="vs-output">
                  <div className="vs-output-head">Drona</div>
                  {output.length === 0 && <p className="panel-empty">Drona writes what it checks here: steps passed, files saved, mistakes found.</p>}
                  {output.map((o, i) => (
                    <div key={i} className="vs-out-line">
                      <span className="t-dim">[{new Date(o.at).toLocaleTimeString()}]</span> {o.text}
                    </div>
                  ))}
                </div>
              )}
              {panelTab === 'debug' && (
                <div className="vs-console">
                  {consoleLines.length === 0 && (
                    <p className="panel-empty">
                      {previewOpen ? 'Nothing printed yet. Add console.log("hello") to a script and it appears here.' : 'Open Live Preview to run your page. What your JavaScript prints with console.log() shows up here.'}
                    </p>
                  )}
                  {consoleLines.map((c) => (
                    <div key={c.id} className={`vs-con-line lvl-${c.level}`}>
                      {c.level === 'error' ? <CircleX size={13} /> : c.level === 'warn' ? <AlertTriangle size={13} /> : <ChevronRight size={13} className="t-dim" />}
                      <span>{c.text}</span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: panelTab === 'terminal' ? 'contents' : 'none' }}>
                <Terminal files={files} onOpen={openFile} onCreate={createNamedFile} onDelete={removeFile} onPreview={() => !previewOpen && togglePreview()} clearKey={termClear} active={panelTab === 'terminal' && !panelCollapsed} />
              </div>
              {panelTab === 'ports' && (
                <table className="vs-ports">
                  <thead>
                    <tr>
                      <th>Port</th>
                      <th>Forwarded Address</th>
                      <th>Running Process</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <span className={`pv-dot ${previewOpen ? 'on' : ''}`} /> 5500
                      </td>
                      <td>
                        <button className="link-btn inline" onClick={() => !previewOpen && togglePreview()}>
                          127.0.0.1:5500
                        </button>
                      </td>
                      <td>{previewOpen ? 'Live Preview · my-first-site' : 'stopped: open the preview to start it'}</td>
                    </tr>
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </section>

        {/* ---------- Drona: the secondary side bar, like VS Code's Chat ---------- */}
        <aside className={`lab-mentor ${mentorOpen ? 'open' : ''}`} data-tour="mentor" aria-label="Drona, your mentor">
          <button
            className="lm-handle"
            onClick={() => {
              // The sheet now shows the step, so Drona's bubble steps aside.
              if (!mentorOpen && guideRef.current?.kind !== 'tour') hush();
              setMentorOpen(!mentorOpen);
            }}
            aria-expanded={mentorOpen}
          >
            <span className="lm-grip" aria-hidden />
            <span className="lm-handle-text">
              {state.completed ? (
                <strong>Day {lesson.day} complete!</strong>
              ) : (
                <>
                  <small>
                    Step {state.index + 1} of {lesson.steps.length}
                  </small>
                  <strong>{step.title}</strong>
                </>
              )}
            </span>
            <ChevronDown size={18} className={mentorOpen ? '' : 'flip'} />
          </button>
          <div className="lm-head">
            <span className="lm-title">Drona</span>
            <span className="spacer" />
            <button className={`vs-ea ${explainAsType ? 'on' : ''}`} onClick={() => setExplainAsType(!explainAsType)} aria-pressed={explainAsType} title={explainAsType ? 'Explain as I type: on' : 'Explain as I type: off'}>
              <MessageSquareText size={15} />
            </button>
            <button className={`vs-ea ${voice ? 'on' : ''}`} onClick={() => setVoice(!voice)} aria-pressed={voice} title={voice ? 'Voice: on' : 'Voice: off'}>
              {voice ? <Volume2 size={15} /> : <VolumeX size={15} />}
            </button>
            <button className="vs-ea" onClick={() => setTour(0)} title="Tour of the workbench">
              <Sparkles size={15} />
            </button>
            <button className="vs-ea lm-hide" onClick={() => setChatHidden(true)} title="Hide Drona (Ctrl+Alt+B)">
              <X size={15} />
            </button>
          </div>
          <div className="lm-scroll">
            <div className="lm-home" data-tour="mentor-home">
              {guide && <span className="lm-away">Drona is explaining something on your screen…</span>}
            </div>
            {mentorCard}
            {chat.length > 0 && (
              <ul className="lm-chat">
                {chat.map((m) => (
                  <li key={m.id} className={`lm-msg ${m.role}`}>
                    <span className="lm-avatar" aria-hidden>
                      {m.role === 'you' ? <CircleUserRound size={18} /> : <Bot size={16} />}
                    </span>
                    <div>
                      <strong>{m.role === 'you' ? 'You' : 'Drona'}</strong>
                      <p>{m.text}</p>
                    </div>
                  </li>
                ))}
                {asking && (
                  <li className="lm-msg drona">
                    <span className="lm-avatar" aria-hidden>
                      <Bot size={16} />
                    </span>
                    <div>
                      <strong>Drona</strong>
                      <p className="lm-typing">
                        <i />
                        <i />
                        <i />
                      </p>
                    </div>
                  </li>
                )}
              </ul>
            )}
          </div>
          <form className="lm-ask" onSubmit={askDrona}>
            <textarea
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  askDrona();
                }
              }}
              rows={2}
              placeholder={`Ask Drona about ${active ?? 'your code'}…`}
              aria-label="Ask Drona"
            />
            <div className="lm-ask-bar">
              <span className="lm-ask-ctx">
                {active && (
                  <>
                    <FileIcon name={active} /> {active}
                  </>
                )}
              </span>
              <button type="submit" className="vs-ea" disabled={!question.trim() || asking} title="Send (Enter)">
                <SendHorizontal size={15} />
              </button>
            </div>
          </form>
        </aside>
      </div>

      {/* ---------- status bar ---------- */}
      <footer className="lab-status" data-tour="status">
        <button className="st-remote" onClick={() => setChatHidden((h) => !h)} title="Drona, your mentor">
          <Bot size={14} /> <span className="lbl">Drona</span>
        </button>
        <button className="st-item" onClick={() => toggleView('scm')} title="main (Git branch)">
          <GitBranch size={13} /> main{changeCount > 0 ? '*' : ''}
        </button>
        <button
          className="st-item st-problems"
          onClick={() => showPanel('problems')}
          title="Show problems"
        >
          <CircleX size={13} /> {errorCount} <AlertTriangle size={13} /> {warnCount}
        </button>
        <button className="st-item st-step" onClick={() => (window.innerWidth <= 900 ? setMentorOpen(true) : setChatHidden(false))} title="Today's steps">
          <ListChecks size={13} /> Step {Math.min(state.index + 1, lesson.steps.length)}/{lesson.steps.length}
        </button>
        <span className="spacer" />
        {savedFlash && <span className="st-item">Saved</span>}
        {active && (
          <>
            <button className="st-item" onClick={() => editorRef.current?.trigger('status', 'editor.action.gotoLine', null)} title="Go to Line/Column">
              Ln {cursor.line}, Col {cursor.col}
            </button>
            <span className="st-item st-wide">Spaces: 2</span>
            <span className="st-item st-wide">UTF-8</span>
            <span className="st-item st-wide">LF</span>
            <span className="st-item">
              {'{ }'} {LANG_NAME[lang] ?? 'Plain Text'}
            </span>
          </>
        )}
        <button className={`st-item ${previewOpen ? 'st-live' : ''}`} onClick={togglePreview} title={previewOpen ? 'Stop Live Preview' : 'Start Live Preview'}>
          <Radio size={13} /> <span className="lbl">{previewOpen ? 'Port : 5500' : 'Go Live'}</span>
        </button>
        <span className="st-item st-wide" title="Drona checks your code live">
          <BellDot size={13} />
        </span>
      </footer>

      {quick && <QuickInput mode={quick} files={fileNames} commands={allCommands} onOpenFile={openFile} onGoToLine={goToLine} onClose={() => setQuick(null)} />}
      <DronaGuide message={guide?.msg ?? null} homeId="mentor-home" talking={talking} celebrateKey={celebrate || undefined} onClose={closeGuide} />
    </div>
  );
}

function LineExplain({ line, text, d, mistakes }: { line: number; text: string; d: ReturnType<typeof describeLine> | null; mistakes: FileMistake[] }) {
  if (!text.trim()) return <p className="panel-empty">Line {line} is empty. Move your cursor onto a line of code and I’ll explain it.</p>;
  return (
    <div className="explain">
      <div className="explain-line">
        <span>Line {line}</span>
        <code>{text.trim()}</code>
      </div>
      {d?.summary && <p className="explain-summary">{d.summary}</p>}
      {mistakes.map((x) => (
        <div key={x.id} className={`explain-mistake sev-${x.severity}`}>
          <SeverityIcon s={x.severity} size={16} />
          <div>
            <strong>{x.title}</strong>
            <p>{x.explain}</p>
            <p className="em-fix">
              <b>How to fix it:</b> {x.fix}
            </p>
          </div>
        </div>
      ))}
      {d && d.pieces.length > 0 && (
        <ul>
          {d.pieces.map((p) => (
            <li key={p.term + p.kind}>
              <strong>{p.term}</strong> <span className="kind">{p.kind}</span>
              <p>{p.what}</p>
              <p className="ex-why">
                <b>Why:</b> {p.why}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function WholeFile({ name, lines, lang, mistakes, onPick }: { name: string | null; lines: string[]; lang: string; mistakes: FileMistake[]; onPick: (line: number) => void }) {
  const rows = useMemo(
    () =>
      lines
        .map((code, i) => ({ code, line: i + 1 }))
        .filter((r) => r.code.trim())
        .map((r) => ({ ...r, summary: describeLine(lines, r.line - 1, lang).summary })),
    [lines, lang],
  );
  if (!name) return <p className="panel-empty">Open a file to get a line-by-line explanation of all of it.</p>;
  if (!rows.length) return <p className="panel-empty">{name} is empty. Start typing and I’ll explain every line.</p>;
  return (
    <ol className="whole-file">
      {rows.map((r) => {
        const bad = mistakes.find((x) => x.line === r.line && x.severity !== 'info');
        return (
          <li key={r.line} className={bad ? `bad sev-${bad.severity}` : ''} onClick={() => onPick(r.line)}>
            <span className="wf-ln">{r.line}</span>
            <code>{r.code.trim()}</code>
            <span className="wf-why">
              {bad && (
                <b className="wf-bad">
                  <SeverityIcon s={bad.severity} size={13} /> {bad.title}{' '}
                </b>
              )}
              {r.summary}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** After a class: on to the next day's class if it exists, else back to the course timeline. */
function NextClassButton({ lessonDay, courseId }: { lessonDay: number; courseId?: string }) {
  const course = courseId ? courseById(courseId) : undefined;
  const next = course ? lessonForDay(course, lessonDay + 1) : undefined;
  if (next)
    return (
      <button className="btn" onClick={() => navigate(`/class/${next.id}`)}>
        Next class: Day {next.day} →
      </button>
    );
  return (
    <button className="btn" onClick={() => navigate(course ? trackPath(course.category, course.id) : '/')}>
      See your course timeline
    </button>
  );
}
