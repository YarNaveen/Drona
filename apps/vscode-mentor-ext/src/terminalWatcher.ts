import * as vscode from 'vscode';
import { stripAnsi, translateError } from '@mentor/curriculum-engine';
import type { BridgeClient } from './bridgeClient';

const MAX_OUTPUT = 16_000;

/**
 * Uses VS Code's shell integration to read the output of commands the student
 * runs, and explains failed commands in plain English.
 */
export class TerminalWatcher implements vscode.Disposable {
  private readonly outputs = new WeakMap<vscode.TerminalShellExecution, Promise<string>>();
  private readonly disposables: vscode.Disposable[] = [];

  constructor(
    private readonly bridge: BridgeClient,
    private readonly log: vscode.OutputChannel,
  ) {
    this.disposables.push(
      vscode.window.onDidStartTerminalShellExecution((e) => {
        this.outputs.set(e.execution, collect(e.execution));
      }),
      vscode.window.onDidEndTerminalShellExecution((e) => void this.onEnd(e)),
    );
  }

  private async onEnd(e: vscode.TerminalShellExecutionEndEvent): Promise<void> {
    if (e.exitCode === undefined || e.exitCode === 0) return;
    const pending = this.outputs.get(e.execution);
    // The read stream can finish a moment after the end event; don't wait forever.
    const output = pending ? await Promise.race([pending, delay(750).then(() => '')]) : '';
    const clean = stripAnsi(output).trim();
    const commandLine = e.execution.commandLine.value;
    const t = translateError(clean) ?? {
      title: `"${commandLine}" failed (exit code ${e.exitCode}).`,
      fix: 'Read the last few lines of the output: the real cause is usually there. Ask your mentor if it still makes no sense.',
    };
    this.log.appendLine(`Terminal error: ${t.title}`);

    const sent = this.bridge.send('terminal.error', {
      commandLine,
      exitCode: e.exitCode,
      outputTail: clean.slice(-2000),
      title: t.title,
      fix: t.fix,
    });
    if (!sent) void vscode.window.showWarningMessage(`${t.title} ${t.fix}`);
  }

  dispose(): void {
    this.disposables.forEach((d) => d.dispose());
  }
}

async function collect(execution: vscode.TerminalShellExecution): Promise<string> {
  let out = '';
  try {
    for await (const chunk of execution.read()) {
      out = (out + chunk).slice(-MAX_OUTPUT);
    }
  } catch {
    // Output is best-effort; translation falls back to a generic message.
  }
  return out;
}

const delay = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
