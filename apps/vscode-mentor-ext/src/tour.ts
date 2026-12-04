import * as vscode from 'vscode';
import type { LookDirection } from '@mentor/mentor-bot';
import { MentorPanel } from './mentorPanel';

interface Stop {
  title: string;
  text: string;
  look: LookDirection;
  gesture?: 'wave' | 'celebrate';
  /** Open the part of VS Code being explained. */
  reveal?: string;
}

const mod = process.platform === 'darwin' ? 'Cmd' : 'Ctrl';

const STOPS: Stop[] = [
  {
    title: "Hi, I'm Drona!",
    text: "I'm your coding mentor. Let me show you around VS Code, the editor most professional developers use every day. Press Next whenever you're ready.",
    look: 'center',
    gesture: 'wave',
  },
  {
    title: 'The Activity Bar',
    text: 'That column of icons on the far left is the Activity Bar. Each icon opens a different tool in the Side Bar next to it. Watch: I\'ll open them one by one.',
    look: 'left',
    reveal: 'workbench.view.explorer',
  },
  {
    title: 'Explorer',
    text: 'The Explorer shows every file and folder in your project. You will create, rename and open files here. The two small icons next to the folder name make a new file or a new folder.',
    look: 'left',
    reveal: 'workbench.view.explorer',
  },
  {
    title: 'Search',
    text: "Search looks through every file at once. It's perfect when you remember a word you wrote but not which file it's in. It can replace text across the whole project too.",
    look: 'left',
    reveal: 'workbench.view.search',
  },
  {
    title: 'Source Control',
    text: 'This is where Git lives. You will save snapshots of your work (called commits) and push them to GitHub, so nothing you build is ever lost.',
    look: 'left',
    reveal: 'workbench.view.scm',
  },
  {
    title: 'Run and Debug',
    text: 'Run and Debug lets you pause your program on any line and look inside it. Seeing what your code actually does beats guessing every time.',
    look: 'left',
    reveal: 'workbench.view.debug',
  },
  {
    title: 'Extensions',
    text: "Extensions add superpowers: language support, formatters, themes and more. I'm an extension too!",
    look: 'left',
    reveal: 'workbench.view.extensions',
  },
  {
    title: 'The Editor',
    text: 'The big area in the middle is the Editor, where you write code. Every open file gets a tab at the top, and you can split the editor to see two files side by side.',
    look: 'left',
    reveal: 'workbench.action.focusFirstEditorGroup',
  },
  {
    title: 'Command Palette',
    text: `${mod}+Shift+P opens the Command Palette at the top: every VS Code feature, searchable by name. I just opened it for you. Press Escape to close it.`,
    look: 'up',
    reveal: 'workbench.action.showCommands',
  },
  {
    title: 'Terminal',
    text: `The Terminal runs commands like git, npm and python without leaving the editor. Open or close it any time with ${mod}+\`.`,
    look: 'down',
    reveal: 'workbench.action.terminal.focus',
  },
  {
    title: 'Status Bar',
    text: 'The thin bar at the very bottom shows your Git branch, errors and warnings, and the language of the current file. My "Mentor: live" badge is down there too.',
    look: 'down',
  },
  {
    title: "That's the tour!",
    text: "You now know your way around. Start a lesson in the desktop app and I'll guide you line by line, and explain why every line matters.",
    look: 'center',
    gesture: 'celebrate',
    reveal: 'workbench.view.explorer',
  },
];

export class VsCodeTour implements vscode.Disposable {
  private index = -1;
  private subscription: vscode.Disposable | undefined;

  constructor(private readonly extensionUri: vscode.Uri) {}

  start(): void {
    const panel = MentorPanel.show(this.extensionUri);
    this.subscription?.dispose();
    this.subscription = panel.onMessage((msg) => {
      if (msg.type === 'next') void this.go(this.index + 1);
      if (msg.type === 'back') void this.go(this.index - 1);
      if (msg.type === 'endTour') this.index = -1;
    });
    void this.go(0);
  }

  get active(): boolean {
    return this.index >= 0;
  }

  private async go(index: number): Promise<void> {
    if (index < 0 || index >= STOPS.length) {
      this.index = -1;
      return;
    }
    this.index = index;
    const stop = STOPS[index]!;
    if (stop.reveal) {
      try {
        await vscode.commands.executeCommand(stop.reveal);
      } catch {
        // A view that can't open shouldn't break the tour.
      }
    }
    MentorPanel.instance?.post({
      type: 'say',
      mode: 'tour',
      title: stop.title,
      text: stop.text,
      look: stop.look,
      gesture: stop.gesture,
      step: { index, total: STOPS.length },
    });
  }

  dispose(): void {
    this.subscription?.dispose();
  }
}
