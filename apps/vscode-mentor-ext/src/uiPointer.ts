import * as vscode from 'vscode';
import { isUiCommand } from '@mentor/shared-protocol';

/**
 * Reveals the part of VS Code a step is about. Only whitelisted commands run:
 * the socket must never become a way to execute arbitrary editor commands.
 */
export async function runUiCommand(command: unknown, log: vscode.OutputChannel): Promise<void> {
  if (!isUiCommand(command)) {
    log.appendLine(`Refused UI command that is not on the allow-list: ${String(command)}`);
    return;
  }
  try {
    await vscode.commands.executeCommand(command);
  } catch (err) {
    log.appendLine(`UI command ${command} failed: ${(err as Error).message}`);
  }
}
