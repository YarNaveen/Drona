/**
 * Monaco is the editor engine inside VS Code itself, so the Code Lab types,
 * highlights, autocompletes and expands Emmet exactly like VS Code does.
 * Everything here runs offline; workers are bundled by Vite.
 */
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/esm/vs/editor/editor.worker?worker';
import CssWorker from 'monaco-editor/esm/vs/language/css/css.worker?worker';
import HtmlWorker from 'monaco-editor/esm/vs/language/html/html.worker?worker';
import JsonWorker from 'monaco-editor/esm/vs/language/json/json.worker?worker';
import TsWorker from 'monaco-editor/esm/vs/language/typescript/ts.worker?worker';
import { emmetCSS, emmetHTML } from 'emmet-monaco-es';
import { explainTerm } from '@mentor/curriculum-engine/glossary';

declare global {
  interface Window {
    MonacoEnvironment?: monaco.Environment;
  }
}

let ready = false;

export function setupMonaco(): typeof monaco {
  if (ready) return monaco;
  ready = true;

  // Monaco cancels its pending work when an editor closes; that's expected, not an error.
  window.addEventListener('unhandledrejection', (e) => {
    if ((e.reason as Error | undefined)?.name === 'Canceled') e.preventDefault();
  });

  window.MonacoEnvironment = {
    getWorker(_id, label) {
      if (label === 'css' || label === 'scss' || label === 'less') return new CssWorker();
      if (label === 'html' || label === 'handlebars' || label === 'razor') return new HtmlWorker();
      if (label === 'json') return new JsonWorker();
      if (label === 'typescript' || label === 'javascript') return new TsWorker();
      return new EditorWorker();
    },
  };

  emmetHTML(monaco, ['html']);
  emmetCSS(monaco, ['css']);

  // VS Code's "Dark Modern" look, tuned slightly toward the app's purple.
  monaco.editor.defineTheme('mentor-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#1f1f1f',
      'editor.lineHighlightBackground': '#2a2a2a',
      'editorLineNumber.foreground': '#6e7681',
      'editorLineNumber.activeForeground': '#cccccc',
      'editorGutter.background': '#1f1f1f',
      'minimap.background': '#1f1f1f',
      'editorCursor.foreground': '#aeafad',
    },
  });

  // Hover any tag, attribute or property: what it is and why it's there.
  for (const lang of ['html', 'css'] as const) {
    monaco.languages.registerHoverProvider(lang, {
      provideHover(model, position) {
        const word = model.getWordAtPosition(position);
        if (!word) return null;
        const entry = explainTerm(word.word, lang);
        if (!entry) return null;
        return {
          range: new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn),
          contents: [{ value: `**Drona explains \`${entry.term}\`** · ${entry.kind}` }, { value: entry.what }, { value: `_Why:_ ${entry.why}` }],
        };
      },
    });
  }

  return monaco;
}

export function languageFor(file: string): string {
  const ext = file.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'js':
    case 'mjs':
      return 'javascript';
    case 'ts':
      return 'typescript';
    case 'json':
      return 'json';
    case 'md':
      return 'markdown';
    default:
      return 'plaintext';
  }
}

export type Monaco = typeof monaco;
export type { monaco };
