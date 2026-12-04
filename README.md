# AI Visual Coding Mentor

**Try it in your browser:** https://yarnaveen.github.io/Drona/ (the web version of the desktop tutor, rebuilt on every push to `main`).

A desktop tutor that teaches beginners real software engineering inside their real
tools. It tells them what to do in VS Code, explains *why*, checks their work
deterministically as they type, and unlocks the next step.

This repository currently contains **roadmap Weeks 1–2: the core workspace and
VS Code bridge**, plus the first lesson of the flagship web track.

## What works today

| Piece | Where | Status |
| --- | --- | --- |
| Wire protocol (typed messages, routing rules, allow-lists) | `packages/shared-protocol` | Done, tested |
| Lesson schema + Day 1 lesson ("Build your first navigation bar", 11 steps) | `packages/curriculum-engine/schema`, `tracks/` | Done, schema-validated in tests |
| Deterministic verifier: CSS via postcss AST, HTML via parse5 AST, file/regex checks, cascade-aware | `packages/curriculum-engine/src/verify.ts` | Done, tested |
| Plain-English terminal error translator (missing command, port in use, missing module, syntax errors, git, permissions) | `packages/curriculum-engine/src/errors.ts` | Done, tested |
| VS Code extension: bridge client, live verification on every keystroke, line highlight with "why" hover, allow-listed UI commands, terminal error capture | `apps/vscode-mentor-ext` | Done, builds |
| Desktop lesson player (React): step list, instruction + why card, live failures, chime + auto-advance, saved progress | `apps/desktop-tutor/src` | Done, builds |
| Local bridge hub (Node, for development) | `apps/desktop-tutor/scripts/devBridge.ts` | Done, tested |
| Local bridge hub (Rust, for the shipped Tauri app) | `apps/desktop-tutor/src-tauri/src/ws_bridge.rs` | Written, **not yet compiled** (Rust isn't installed on the dev machine) |

### App screens (desktop tutor)

- **Login / sign-up**: local placeholder auth (`src/lib/auth.ts`). Profiles stay on the device and passwords are never stored. Swap in the real identity provider later.
- **Dashboard**: continue-learning cards, learning tracks as folders (hover opens the folder and the courses slide out), and a course table with tabs.
- **Courses**: all 7 courses from `packages/curriculum-engine/catalog/courses.json`, with search (Ctrl/⌘ K) and category filters.
- **Track page** (`#/tracks/<category>/<course>`): every course in the track, full details of the selected one, how a class runs, outcomes, and a module/day **timeline** with real dates once scheduled.
- **Enroll & schedule**: pick days, time and length with a calendar preview, then add every class to Google/Outlook/Apple Calendar (`.ics`, 10-minute alarm) and turn on reminders. Missed classes shift forward automatically (`schedule.ts`, tested).
- **Class schedule**: the next 14 days; **reschedule a single class** (stored as an override) or export to your calendar. Desktop notifications 10 minutes before and at start; clicking one opens the classroom.
- **Classroom** (`#/class/<lesson>`): a three.js classroom. Drona glides in, teaches at the board with animated diagrams (`components/classroom/diagrams.tsx`), points at it, and speaks with the OS voice plus live captions. **Raise hand** asks a local model through Ollama (`127.0.0.1:11434`), with an honest glossary fallback when it isn't running.
- **Code Lab** (`#/lab/<lesson>`): a VS Code-style workbench built on Monaco (VS Code's editor engine) with Emmet, an Explorer, tabs, Live Preview, a guided tour of every part, hover explanations, "explain this line / the whole file", and live step checks. It is not full VS Code; **Use my VS Code** switches to the real editor through the extension (`#/learn/<lesson>`).
  - **Drona roams the Code Lab** (`components/lab/DronaGuide.tsx`): it flies to whatever it is explaining (a button, a file, a line of code) and talks in a speech bubble, with optional voice.
  - **Explain as I type**: when you finish a line, Drona explains it in plain English (`describeLine` in `packages/curriculum-engine/src/teacher/describe.ts`).
  - **Mistakes**: `lint` (`teacher/lint.ts`) checks HTML and CSS as you type: typos in tags, attributes, properties and values; unclosed or mismatched tags; missing units, semicolons and `<head>`. Each mistake is underlined, listed in Problems, and explained by Drona: what is wrong, why it matters, and exactly how to fix it. Once you fix it, Drona confirms and explains the corrected line.

### Drona, the 3D mentor bot

`packages/mentor-bot` is a procedural three.js robot (no model files) that can look and point left, right, up and down. It can also wave, celebrate and animate talking. The same module runs in:

- the desktop app (login, course hero, lesson sidebar);
- **VS Code**, in a narrow panel docked beside the editor. Run **AI Mentor: Take the VS Code Tour** (or the button on a course page). Drona walks through the Activity Bar, Explorer, Search, Source Control, Run and Debug, Extensions, Editor, Command Palette, Terminal and Status Bar. VS Code opens each one as Drona turns toward it and explains it, with optional read-aloud. During lessons, Drona reads out each step and celebrates when your code passes.

A version of Drona that roams freely across the whole screen needs the transparent always-on-top overlay window (Tauri, Weeks 3–4).

## How it fits together

```
 Desktop tutor (React)  ──ws──▶  Bridge hub (127.0.0.1:47821)  ◀──ws──  VS Code extension
   lesson state machine           Rust in Tauri / Node in dev            verifier + highlighter
   sends step.start               relays + enforces who may              sends step.progress,
   receives step.progress         send which message                     terminal.error, editor.context
```

1. The tutor sends `step.start` with the step's instruction, why-card and **check**.
2. The extension opens the file, highlights the relevant line (located from the AST),
   and re-runs the check on every edit, save, file creation and editor switch.
   Unsaved text counts, so a step can pass while the student is still typing.
3. When the check passes, the extension sends `step.progress { passed: true }`; the tutor
   chimes and advances. No AI tokens are used for any of this.

### Security choices

- The hub binds to `127.0.0.1` only.
- Browsers always send an `Origin` header, so the hub accepts only the tutor UI's origins
  (and Node clients, which send none). This stops a random web page from driving the editor.
- The tutor can trigger only allow-listed VS Code commands (`ALLOWED_UI_COMMANDS`).
- Lesson file paths must be relative and stay inside the student's workspace.

## Running it

Requirements: Node 22+, pnpm 9, VS Code 1.93+.

```sh
pnpm install
pnpm test          # protocol, verifier, error translator, lesson schema, bridge hub
pnpm typecheck
```

**Try the full loop without Rust:**

1. `pnpm dev`: starts the lesson player at http://localhost:1420 *and* the Node bridge.
2. Open this repo in VS Code and press **F5** ("Run Mentor Extension (playground)"). A second
   VS Code window opens on the empty `playground/` folder with the extension loaded.
3. Follow the lesson in the browser and do the work in the playground window.

**Run as the desktop app (needs Rust):**

```sh
# once: https://rustup.rs, then
pnpm --filter desktop-tutor tauri icon path/to/logo-1024.png   # generates src-tauri/icons
pnpm --filter desktop-tutor tauri dev
```

Under `tauri dev` the Vite plugin skips the Node bridge and the Rust `ws_bridge` takes the port.

## Writing lessons

Lessons are JSON files under `packages/curriculum-engine/tracks/<track>/lessons/`, validated
against `schema/lesson.schema.json` by `pnpm test`. Each step has a `check`:

| kind | passes when |
| --- | --- |
| `manual` | the student clicks "I did it" (UI-only steps, until the overlay can detect clicks) |
| `fileExists` / `fileOpen` | the file exists / is the active editor |
| `contains` | a regex matches the file |
| `htmlElement` | a written (not parser-invented) element exists, optionally `within` a parent, with `attrs`, at least `minCount` times |
| `cssDeclaration` | the last top-level declaration for `selector`/`property` has `value` |
| `all` | every child check passes |

Every failure message is written for a beginner ("Found 2 `<a>` inside `<nav>`, this step needs at least 3").

## Next (from the roadmap)

- **Weeks 3–4:** transparent click-through overlay window and Windows UI Automation /
  macOS AX locator (`accessibility.rs`), so `uiTarget` gets a glowing ring and `manual`
  steps become click-detected.
- **Weeks 5–6:** the remaining 29 days of the web track; Tree-sitter checks for JS/Python.
- **Weeks 7–8:** Ollama Q&A using `editor.context` + the current step, Whisper.cpp / Piper voice,
  installers.
