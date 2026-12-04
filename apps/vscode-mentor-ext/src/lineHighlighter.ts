import * as vscode from 'vscode';
import type { StepStartPayload } from '@mentor/shared-protocol';

/** Soft-blue line highlight with an inline "why" hint and a hover card. */
export class LineHighlighter implements vscode.Disposable {
  private readonly decoration = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: 'rgba(64, 140, 255, 0.14)',
    borderColor: 'rgba(64, 140, 255, 0.75)',
    borderStyle: 'solid',
    borderWidth: '0 0 0 3px',
    overviewRulerColor: 'rgba(64, 140, 255, 0.9)',
    overviewRulerLane: vscode.OverviewRulerLane.Right,
    after: {
      margin: '0 0 0 2.5em',
      color: new vscode.ThemeColor('editorCodeLens.foreground'),
      fontStyle: 'italic',
    },
  });
  private lastKey = '';

  show(editor: vscode.TextEditor, line: number, step: StepStartPayload): void {
    const index = Math.min(Math.max(line - 1, 0), editor.document.lineCount - 1);
    const range = editor.document.lineAt(index).range;

    const hover = new vscode.MarkdownString(undefined, true);
    hover.appendMarkdown(`**${escape(step.why.title)}**\n\n${escape(step.why.body)}`);
    if (step.expectedCode) {
      hover.appendMarkdown('\n\n---\n\nType something like:');
      hover.appendCodeblock(step.expectedCode, editor.document.languageId);
    }

    editor.setDecorations(this.decoration, [
      {
        range,
        hoverMessage: hover,
        renderOptions: { after: { contentText: `💡 ${step.why.title}  (hover for why)` } },
      },
    ]);

    // Only scroll when the target moves, so the view doesn't jump while the student types.
    const key = `${editor.document.uri.toString()}#${index}#${step.stepId}`;
    if (key !== this.lastKey) {
      this.lastKey = key;
      editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
  }

  clear(): void {
    this.lastKey = '';
    for (const editor of vscode.window.visibleTextEditors) editor.setDecorations(this.decoration, []);
  }

  dispose(): void {
    this.decoration.dispose();
  }
}

/** Lesson text is shown as text, never as markdown links or HTML. */
function escape(s: string): string {
  return s.replace(/[\\`*_{}[\]()#+\-.!<>|]/g, '\\$&');
}
