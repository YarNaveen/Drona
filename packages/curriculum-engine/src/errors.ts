/**
 * Plain-English error translator: turns scary terminal output into a title and
 * a short fix. Rule-based (no AI) so it is instant and free; the local LLM can
 * take over for anything these rules don't recognise.
 */

export interface ErrorTranslation {
  title: string;
  fix: string;
}

type Rule = (output: string) => ErrorTranslation | null;

const ANSI = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(?:\x07|\x1b\\)/g;

export function stripAnsi(s: string): string {
  return s.replace(ANSI, '');
}

const rules: Rule[] = [
  (out) => {
    const m =
      /'([\w.-]+)' is not recognized as an internal or external command/.exec(out) ??
      /The term '([\w.-]+)' is not recognized/.exec(out) ??
      /(?:^|\n)(?:\S+: )?([\w.-]+): command not found/.exec(out);
    if (!m) return null;
    return {
      title: `"${m[1]}" isn't installed, or your terminal can't find it.`,
      fix: `Install ${m[1]} (the setup check can walk you through it), then close and reopen the terminal so it picks up the new PATH.`,
    };
  },
  (out) => {
    const m = /EADDRINUSE[^\n]*?:(\d+)/.exec(out);
    if (!m) return null;
    return {
      title: `Port ${m[1]} is already in use.`,
      fix: `Another program, often an earlier run of your server, is using port ${m[1]}. Stop it with Ctrl+C in its terminal, or start your server on a different port.`,
    };
  },
  (out) => {
    const m = /Cannot find module '([^']+)'/.exec(out);
    if (!m) return null;
    const name = m[1]!;
    if (/^[./\\]|^[A-Za-z]:/.test(name)) {
      return {
        title: `Node can't find the file "${name}".`,
        fix: 'Check the path and spelling in your import or command, including the file extension and upper/lower case.',
      };
    }
    return {
      title: `The package "${name}" isn't installed.`,
      fix: `Run "npm install ${name}" in your project folder, then try again.`,
    };
  },
  (out) => {
    const m = /ModuleNotFoundError: No module named '([^']+)'/.exec(out);
    if (!m) return null;
    return {
      title: `The Python package "${m[1]}" isn't installed.`,
      fix: `Run "pip install ${m[1]}" (inside your virtual environment if you use one), then run your script again.`,
    };
  },
  (out) => {
    if (!/fatal: not a git repository/.test(out)) return null;
    return {
      title: "This folder isn't a Git repository yet.",
      fix: 'Run "git init" in your project folder first, or open the folder that already has your repository.',
    };
  },
  (out) => {
    const m = /SyntaxError: ([^\n]+)/.exec(out);
    if (!m) return null;
    const loc =
      /File "([^"]+)", line (\d+)/.exec(out) ?? /([\w./\\:-]+\.(?:js|mjs|cjs|ts|py)):(\d+)/.exec(out);
    const where = loc ? ` in ${loc[1]!.split(/[\\/]/).pop()} on line ${loc[2]}` : '';
    return {
      title: `Syntax error${where}.`,
      fix: `${m[1]!.trim()} — check that line and the one above it for a missing bracket, quote, comma or colon.`,
    };
  },
  (out) => {
    const m = /ENOENT[^\n]*?'([^']+)'/.exec(out);
    if (!m) return null;
    return {
      title: `File or folder not found: ${m[1]}`,
      fix: "Make sure you're in the right folder (run \"pwd\" or \"cd\" to check) and that the name is spelled exactly right.",
    };
  },
  (out) => {
    if (!/EACCES|Permission denied|Access is denied/.test(out)) return null;
    return {
      title: "Your computer blocked this because of file permissions.",
      fix: 'Close any program that has the file open and try again. Avoid "sudo" or Administrator mode unless a guide tells you to.',
    };
  },
];

export function translateError(output: string): ErrorTranslation | null {
  const clean = stripAnsi(output);
  for (const rule of rules) {
    const t = rule(clean);
    if (t) return t;
  }
  return null;
}
