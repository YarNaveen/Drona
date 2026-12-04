import * as vscode from 'vscode';
import type { FromPanel, ToPanel } from './webview/messages';

/**
 * The 3D mentor bot, docked in a narrow editor column beside the student's
 * code. It never takes focus, so typing always goes to the editor.
 */
export class MentorPanel implements vscode.Disposable {
  private static current: MentorPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private ready = false;
  private pending: ToPanel | undefined;
  private readonly listeners = new Set<(msg: FromPanel) => void>();

  static show(extensionUri: vscode.Uri): MentorPanel {
    if (MentorPanel.current) {
      MentorPanel.current.panel.reveal(undefined, true);
      return MentorPanel.current;
    }
    MentorPanel.current = new MentorPanel(extensionUri);
    return MentorPanel.current;
  }

  static get instance(): MentorPanel | undefined {
    return MentorPanel.current;
  }

  private constructor(extensionUri: vscode.Uri) {
    const dist = vscode.Uri.joinPath(extensionUri, 'dist');
    this.panel = vscode.window.createWebviewPanel(
      'aiMentor.bot',
      'AI Mentor',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [dist] },
    );
    this.panel.iconPath = vscode.Uri.joinPath(extensionUri, 'media', 'icon.svg');
    this.panel.webview.html = this.html(this.panel.webview, dist);
    this.panel.webview.onDidReceiveMessage((msg: FromPanel) => {
      if (msg.type === 'ready') {
        this.ready = true;
        if (this.pending) void this.panel.webview.postMessage(this.pending);
        this.pending = undefined;
      }
      this.listeners.forEach((l) => l(msg));
    });
    this.panel.onDidDispose(() => {
      MentorPanel.current = undefined;
      this.listeners.clear();
    });
    void narrowMentorColumn();
  }

  post(msg: ToPanel): void {
    if (this.ready) void this.panel.webview.postMessage(msg);
    else this.pending = msg;
  }

  onMessage(listener: (msg: FromPanel) => void): vscode.Disposable {
    this.listeners.add(listener);
    return new vscode.Disposable(() => this.listeners.delete(listener));
  }

  dispose(): void {
    this.panel.dispose();
  }

  private html(webview: vscode.Webview, dist: vscode.Uri): string {
    const nonce = Array.from({ length: 32 }, () => Math.floor(Math.random() * 36).toString(36)).join('');
    const script = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.js'));
    const style = webview.asWebviewUri(vscode.Uri.joinPath(dist, 'webview.css'));
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource}; script-src 'nonce-${nonce}'; img-src ${webview.cspSource} data:;">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<link rel="stylesheet" href="${style}">
<title>AI Mentor</title>
</head>
<body>
<main class="stage">
  <div class="bubble" id="bubble" aria-live="polite">
    <div class="bubble-meta"><span id="mode">Mentor</span><span id="counter"></span></div>
    <h1 id="title">Hi, I'm Drona</h1>
    <p id="text">I'll explain everything you do in VS Code. Start a lesson in the desktop app, or take the tour.</p>
    <pre id="code" hidden></pre>
    <div class="controls" id="controls">
      <button id="back" class="ghost" hidden>Back</button>
      <button id="tour">Tour VS Code</button>
      <button id="next" hidden>Next</button>
    </div>
    <div class="dots" id="dots"></div>
  </div>
  <canvas id="bot" aria-label="Drona, your 3D mentor bot"></canvas>
  <label class="voice"><input type="checkbox" id="voice"> Read aloud</label>
</main>
<script nonce="${nonce}" src="${script}"></script>
</body>
</html>`;
  }
}

/** Make the mentor column narrow (about 30%) when it sits next to one editor column. */
async function narrowMentorColumn(): Promise<void> {
  try {
    const layout = (await vscode.commands.executeCommand('vscode.getEditorLayout')) as
      | { orientation: number; groups: unknown[] }
      | undefined;
    if (layout && layout.orientation === 0 && layout.groups.length === 2) {
      await vscode.commands.executeCommand('vscode.setEditorLayout', {
        orientation: 0,
        groups: [{ size: 0.7 }, { size: 0.3 }],
      });
    }
  } catch {
    // Layout is cosmetic.
  }
}
