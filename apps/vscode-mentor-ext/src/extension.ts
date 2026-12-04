import * as vscode from 'vscode';
import { DEFAULT_BRIDGE_PORT } from '@mentor/shared-protocol';
import { StepVerifier } from './astVerifier';
import { BridgeClient } from './bridgeClient';
import { LineHighlighter } from './lineHighlighter';
import { MentorPanel } from './mentorPanel';
import { TerminalWatcher } from './terminalWatcher';
import { VsCodeTour } from './tour';
import { runUiCommand } from './uiPointer';

export function activate(context: vscode.ExtensionContext): void {
  const log = vscode.window.createOutputChannel('AI Mentor');
  const getPort = () =>
    vscode.workspace.getConfiguration('aiMentor').get<number>('bridgePort', DEFAULT_BRIDGE_PORT);

  const bridge = new BridgeClient(getPort, log);
  const highlighter = new LineHighlighter();
  const verifier = new StepVerifier(bridge, highlighter, log);
  const terminal = new TerminalWatcher(bridge, log);
  const tour = new VsCodeTour(context.extensionUri);

  /** Open the bot panel and route its buttons. */
  const wired = new WeakSet<MentorPanel>();
  const showMentor = () => {
    const panel = MentorPanel.show(context.extensionUri);
    if (!wired.has(panel)) {
      wired.add(panel);
      panel.onMessage((msg) => {
        if (msg.type === 'startTour') tour.start();
      });
    }
    return panel;
  };

  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  status.command = 'aiMentor.showLog';
  const renderStatus = () => {
    const live = bridge.state === 'connected';
    status.text = live ? '$(mortar-board) Mentor: live' : '$(mortar-board) Mentor: offline';
    status.tooltip = live
      ? 'Connected to the AI Mentor desktop tutor'
      : 'Waiting for the AI Mentor desktop tutor to start. Click to see the log.';
    status.backgroundColor = live ? undefined : new vscode.ThemeColor('statusBarItem.warningBackground');
  };
  renderStatus();
  status.show();

  // Tell the tutor where the student is looking (used for context-aware Q&A later).
  let contextTimer: NodeJS.Timeout | undefined;
  const sendEditorContext = () => {
    clearTimeout(contextTimer);
    contextTimer = setTimeout(() => {
      const editor = vscode.window.activeTextEditor;
      bridge.send('editor.context', {
        file: editor ? vscode.workspace.asRelativePath(editor.document.uri, false) : null,
        line: editor ? editor.selection.active.line + 1 : null,
        languageId: editor?.document.languageId ?? null,
      });
    }, 400);
  };

  context.subscriptions.push(
    log,
    bridge,
    highlighter,
    verifier,
    terminal,
    status,
    { dispose: () => clearTimeout(contextTimer) },
    bridge.onDidChangeState((state) => {
      renderStatus();
      if (state === 'connected') sendEditorContext();
    }),
    tour,
    bridge.on('step.start', (step) => {
      void verifier.start(step);
      if (tour.active) return; // don't talk over the tour
      showMentor().post({
        type: 'say',
        mode: 'lesson',
        title: step.title,
        text: `${step.instruction} ${step.why.title} ${step.why.body}`,
        code: step.expectedCode,
        look: 'left', // the code editor sits to the bot's left
      });
    }),
    bridge.on('step.clear', () => verifier.clear()),
    bridge.on('ui.command', ({ command }) => void runUiCommand(command, log)),
    bridge.on('tour.start', () => {
      showMentor();
      tour.start();
    }),
    verifier.onDidPass(() => {
      MentorPanel.instance?.post({ type: 'celebrate', text: "That's exactly right. On to the next step!" });
    }),
    vscode.commands.registerCommand('aiMentor.showMentor', () => showMentor()),
    vscode.commands.registerCommand('aiMentor.tour', () => {
      showMentor();
      tour.start();
    }),
    vscode.window.onDidChangeActiveTextEditor(sendEditorContext),
    vscode.window.onDidChangeTextEditorSelection(sendEditorContext),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('aiMentor.bridgePort')) bridge.connect();
    }),
    vscode.commands.registerCommand('aiMentor.reconnect', () => bridge.connect()),
    vscode.commands.registerCommand('aiMentor.showLog', () => log.show()),
  );

  bridge.connect();
}

export function deactivate(): void {}
