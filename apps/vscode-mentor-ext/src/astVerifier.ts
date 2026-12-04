import * as path from 'node:path';
import * as vscode from 'vscode';
import { filesForCheck, locate, normalizePath, verify, type VerifyResult } from '@mentor/curriculum-engine';
import type { StepStartPayload } from '@mentor/shared-protocol';
import type { BridgeClient } from './bridgeClient';
import type { LineHighlighter } from './lineHighlighter';

const DEBOUNCE_MS = 120;
const decoder = new TextDecoder();

/**
 * Watches the student's workspace and re-checks the current step on every
 * edit, save, file create/delete and editor switch. Unsaved editor text is
 * checked too, so a step can pass while the student is still typing.
 */
export class StepVerifier implements vscode.Disposable {
  private step: StepStartPayload | undefined;
  private lastSent = '';
  private timer: NodeJS.Timeout | undefined;
  private readonly disposables: vscode.Disposable[] = [];
  private readonly passEmitter = new vscode.EventEmitter<StepStartPayload>();
  /** Fires once when the current step's check first passes. */
  readonly onDidPass = this.passEmitter.event;

  constructor(
    private readonly bridge: BridgeClient,
    private readonly highlighter: LineHighlighter,
    private readonly log: vscode.OutputChannel,
  ) {
    const schedule = () => this.schedule();
    const watcher = vscode.workspace.createFileSystemWatcher('**/*');
    this.disposables.push(
      watcher,
      watcher.onDidCreate(schedule),
      watcher.onDidChange(schedule),
      watcher.onDidDelete(schedule),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.scheme === 'file') schedule();
      }),
      vscode.workspace.onDidCreateFiles(schedule),
      vscode.workspace.onDidDeleteFiles(schedule),
      vscode.workspace.onDidRenameFiles(schedule),
      vscode.window.onDidChangeActiveTextEditor(schedule),
      vscode.workspace.onDidChangeWorkspaceFolders(schedule),
    );
  }

  async start(step: StepStartPayload): Promise<void> {
    const paths = [...filesForCheck(step.check), ...(step.file ? [step.file] : [])];
    const unsafe = paths.find((p) => !isSafeRelative(p));
    if (unsafe) {
      this.log.appendLine(`Ignored step ${step.stepId}: unsafe path "${unsafe}"`);
      return;
    }
    this.step = step;
    this.lastSent = '';
    this.highlighter.clear();
    this.log.appendLine(`Step: ${step.title}`);

    // Open the file the step is about, unless creating or opening it IS the step.
    const opensItself = ['fileExists', 'fileOpen', 'manual'].includes(step.check.kind);
    const root = workspaceRoot();
    if (step.file && root && !opensItself) {
      const uri = vscode.Uri.joinPath(root, normalizePath(step.file));
      if ((await this.read(uri)) !== undefined) {
        // Column One: never open code inside the mentor bot's column.
        await vscode.window.showTextDocument(uri, { preview: false, viewColumn: vscode.ViewColumn.One });
      }
    }
    await this.run();
  }

  clear(): void {
    this.step = undefined;
    this.lastSent = '';
    clearTimeout(this.timer);
    this.highlighter.clear();
  }

  dispose(): void {
    clearTimeout(this.timer);
    this.passEmitter.dispose();
    this.disposables.forEach((d) => d.dispose());
  }

  private schedule(): void {
    if (!this.step) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.run(), DEBOUNCE_MS);
  }

  private async run(): Promise<void> {
    const step = this.step;
    if (!step) return;
    const root = workspaceRoot();

    let result: VerifyResult;
    if (!root) {
      result = {
        passed: false,
        failures: ['Open your project folder in VS Code (File → Open Folder…) so I can check your work.'],
      };
    } else {
      const files: Record<string, string | undefined> = {};
      for (const f of filesForCheck(step.check)) files[f] = await this.read(vscode.Uri.joinPath(root, f));
      const editor = vscode.window.activeTextEditor;
      const activeFile = editor ? normalizePath(vscode.workspace.asRelativePath(editor.document.uri, false)) : null;
      result = verify(step.check, { files, activeFile });
      if (step !== this.step) return; // a newer step started while we were reading files
      this.updateHighlight(step, result, files, editor, activeFile);
    }

    if (step.check.kind === 'manual') return; // the student confirms these in the tutor
    const key = JSON.stringify(result);
    if (key === this.lastSent) return;
    this.lastSent = key;
    this.bridge.send('step.progress', { stepId: step.stepId, ...result });
    if (result.passed) this.passEmitter.fire(step);
  }

  private updateHighlight(
    step: StepStartPayload,
    result: VerifyResult,
    files: Record<string, string | undefined>,
    editor: vscode.TextEditor | undefined,
    activeFile: string | null,
  ): void {
    if (result.passed || !editor || !step.file || activeFile !== normalizePath(step.file)) {
      this.highlighter.clear();
      return;
    }
    const line = locate(step.check, { files, activeFile }) ?? step.line;
    if (line) this.highlighter.show(editor, line, step);
    else this.highlighter.clear();
  }

  /** Unsaved editor text if the file is open, otherwise the file on disk; undefined if missing. */
  private async read(uri: vscode.Uri): Promise<string | undefined> {
    const target = comparable(uri);
    const doc = vscode.workspace.textDocuments.find((d) => comparable(d.uri) === target);
    if (doc) return doc.getText();
    try {
      return decoder.decode(await vscode.workspace.fs.readFile(uri));
    } catch {
      return undefined;
    }
  }
}

function workspaceRoot(): vscode.Uri | undefined {
  return vscode.workspace.workspaceFolders?.[0]?.uri;
}

function comparable(uri: vscode.Uri): string {
  return process.platform === 'win32' ? uri.fsPath.toLowerCase() : uri.fsPath;
}

/** Lesson paths must stay inside the student's workspace. */
export function isSafeRelative(p: string): boolean {
  return !path.isAbsolute(p) && !/^[a-zA-Z]:/.test(p) && !p.split(/[\\/]/).includes('..');
}
