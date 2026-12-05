# Writing a Drona lesson

One lesson = one day of a course: a **classroom lecture** (Drona teaches on a 3D board),
then a **Code Lab** where the student types every line themselves while Drona explains,
checks their code live and corrects mistakes, then **homework** checked the same way.

The reference lesson is `tracks/web-fundamentals/lessons/day-01-navbar.json`. Read it first.
Types: `src/types.ts`. Schema: `schema/lesson.schema.json`. Check semantics: `src/verify.ts`.

Run `node --test test/lessons.test.ts` from this folder. It validates the schema and runs every
step and homework check against your `solution` files: **all must pass**.

## Voice: spoon-feed, make it fun, make them professional

The student starts at zero. Drona is a warm, funny teacher who never assumes knowledge.

- **One idea per slide.** Say what it is, why it exists, then show it. Define every new word the
  first time ("a *property* is the thing you want to change, like colour").
- **Real-world analogy first, code second.** Houses, kitchens, LEGO, post offices, remote controls.
- **A light joke or playful line on most slides** ("Browsers are polite but very literal: ask for
  `Styles.css` and they will not guess you meant `styles.css`."). Never sarcastic about the student.
- **Make them professional:** each lesson has at least two "Pro tip" moments: how real teams name
  things, accessibility, why a senior developer would do it this way, common interview questions.
- `say` is spoken aloud by text-to-speech: 2–5 short sentences, plain words, no markdown, no emoji,
  no code symbols read awkwardly (write "the less-than sign" only if needed; prefer naming the tag:
  "the nav tag").
- Short sentences. Active voice. "You" and "we".

## Lecture: 8–11 slides, visual first

Every slide has `id` (kebab-case), `say`, `board`, optional `gesture` (`wave` on the first slide,
`point` when explaining something on the board, `celebrate` on the last one).

At least **half the boards must be visual** (`live`, `analogy`, `steps`, `diagram`, `compare`).
Board kinds:

```jsonc
{ "kind": "title", "heading": "Day 7 · The box model", "sub": "margin · border · padding · content" }

// Real-world comparisons. 2–4 cards. icon is ONE emoji.
{ "kind": "analogy", "heading": "CSS is like dressing up",
  "items": [ { "icon": "👕", "title": "Selector", "text": "Who gets dressed: every <p>, or just .card?" },
             { "icon": "🎨", "title": "Property", "text": "What changes: colour, size, spacing." } ],
  "punchline": "Selector picks WHO, property says WHAT, value says HOW MUCH." }

// THE MOST IMPORTANT ONE: code on the left, the real rendered result on the right.
// preview is real HTML (a body fragment or a full page) with an inline <style> — keep it small,
// it renders in a ~420×330 px frame. notes highlight code lines one per spoken sentence.
{ "kind": "live", "heading": "padding pushes in, margin pushes out", "language": "css",
  "code": ".card {\n  padding: 24px;\n  margin: 16px;\n}",
  "preview": "<style>body{font:16px system-ui;margin:0;padding:12px;background:#f6f3ff}.card{padding:24px;margin:16px;background:#fff;border:2px dashed #8b5cf6}</style><div class=\"card\">I am a card</div>",
  "notes": [ { "line": 2, "text": "Space inside the border" }, { "line": 3, "text": "Space outside it" } ] }

// A process, revealed one item per spoken sentence (so say ≥ as many sentences as items). 2–5 items.
{ "kind": "steps", "heading": "What happens when you click",
  "items": [ { "icon": "👆", "label": "You click", "detail": "the browser notices" }, { "icon": "📣", "label": "Event fires" } ] }

// Quick check. Sentence 1 asks, sentence 2+ reveals the answer — so say must have ≥ 2 sentences.
{ "kind": "quiz", "heading": "Quick check!", "question": "Which tag is the biggest heading?",
  "options": ["<h6>", "<h1>", "<head>"], "answer": 1, "explain": "h1 is level 1: the most important." }

{ "kind": "code", "heading": "…", "language": "html|css|js", "code": "…", "notes": [ { "line": 1, "text": "…" } ] }
{ "kind": "compare", "heading": "…", "left": { "label": "Before", "code": "…", "caption": "…" }, "right": { "label": "After", "code": "…", "caption": "…" } }
{ "kind": "bullets", "heading": "…", "items": ["…"] }   // max 5 short items, use sparingly
{ "kind": "diagram", "heading": "…", "diagram": "web-request|html-css-js|tag-anatomy|flex-row|justify-content", "caption": "…" }
```

Board limits (the board is 1000×555 px; content is auto-shrunk to fit, but don't rely on it):
headings ≤ 50 characters; `code` ≤ 14 lines and ≤ 56 characters per line; analogy texts ≤ 90
characters; steps labels ≤ 24 characters, details ≤ 50.

Recommended lecture shape: title → analogy (why this exists) → live (the idea, visible) → 1–3 more
live/compare/steps slides going deeper → quiz → code ("here's all we'll write today") → bullets
("your mission") with a "Pro tip" in the say.

## Code Lab steps: 6–10

The lab is an in-browser editor with files, a live preview, and Drona checking every keystroke.

```jsonc
{ "stepId": "add-padding", "title": "Give the card breathing room",
  "instruction": "In styles.css, inside the .card rule, add padding: 24px;",   // exactly what to do
  "targetApp": "vscode", "file": "styles.css",
  "expectedCode": ".card {\n  padding: 24px;\n}",                                // what they type
  "whyTitle": "Why padding and not margin?",
  "whyExplanation": "Padding is space INSIDE the card, so the text stops touching the border. …",
  "check": { "kind": "cssDeclaration", "file": "styles.css", "selector": ".card", "property": "padding", "value": "24px" } }
```

- `targetApp` is `"vscode"` for editor steps. Creating a file: add `"uiTarget": "explorer.newFile"`
  with a `fileExists` check. Looking at the result: a final step with `"targetApp": "browser"`,
  `"uiTarget": "livePreview"`, `"check": { "kind": "manual" }`. Don't use any other `uiTarget`.
- One small thing per step. Explain the *why* in `whyExplanation` (1–3 sentences, plain, can be
  funny). Mention a pro habit where natural.
- Checks (all deterministic, no AI):
  - `fileExists { file }`
  - `htmlElement { file, tag, within?, attrs?, minCount? }`: `within` = some ancestor tag name;
    `attrs` must match exactly (for `class`, one of the classes).
  - `cssDeclaration { file, selector, property, value?, media? }`: a top-level rule whose selector
    list contains exactly `selector` (whitespace-insensitive). The LAST matching declaration wins.
    `value` is compared case/whitespace-insensitively. With `media` (e.g. `"min-width: 768px"`) it
    only looks inside `@media` rules whose condition contains that text.
  - `contains { file, pattern, flags?, hint? }`: a JavaScript regex (escape backslashes in JSON).
    Use it for JS (`"addEventListener\\(\\s*['\"]click['\"]"`). Make patterns forgiving about
    spaces and quote style. Always give `hint`.
  - `all { checks: [...] }` to combine.

## Starter, solution and homework

- `starter`: the files the lab opens with (`{"index.html": "...", "styles.css": "..."}`). Day 2+ always
  continues the course project (see your brief for what exists). Leave at least half the steps
  undone on the starter (the tests check this).
- `solution`: the finished files after all steps **and** homework. Every check must pass on it.
- `homework`: `{ "title", "brief", "tasks": [ { "id", "text", "hint", "file", "check" } ] }`, 3–4 tasks.
  Homework gives **no code**: `text` describes the goal ("Make every project card have rounded
  corners of 12px"), `hint` nudges ("Look for the property whose name sounds like 'border' and
  'radius'…"). Tasks should make them apply the day's idea in a slightly new way.

## Practice questions: 8 per lesson

`practice` is the lesson's question bank. The app uses it for the Quiz and Exam pages and for
"Drona asks you a question" moments in class (type: `PracticeQuestion` in `src/types.ts`).

```jsonc
{ "id": "flex-row",                                   // kebab-case, unique in the lesson
  "question": "What does this rule do to the links inside the nav?",   // ≤ 140 chars
  "code": "nav {\n  display: flex;\n}",               // optional: ≤ 8 lines, ≤ 56 chars per line
  "options": ["Lines them up in a row", "Stacks them", "Hides them"],  // 3–4, each ≤ 70 chars
  "answer": 0,                                        // index of the one correct option
  "explain": "display flex turns the nav into a flex container …",     // ≤ 220 chars, spoken
  "level": "medium",                                  // easy | medium | hard
  "ask": "during" }                                   // optional: during | recap
```

- **Mix per lesson:** 8 questions: 3 easy, 3 medium, 2 hard. At least 2 `"ask": "during"` (good to
  ask mid-lecture in this class), at least 2 `"ask": "recap"` (good for "remember yesterday?" at the
  start of the next class), and at least 3 with a `code` snippet ("What will console.log print?",
  "Which line has the bug?").
- **Test understanding of that day**, using the lecture boards, the steps' `whyExplanation` and the
  homework. No trivia. Don't just copy the lecture's quiz board.
- **Wrong options are real beginner mistakes** (the missing dot on a class, `href="#"` for another
  page, brackets in `addEventListener("click", go())`). Move the correct answer around between questions.
- `explain` is read aloud: plain words, no markdown or backticks. Say why the right answer is right
  and name the trap in the tempting wrong one. `question` and `options` may use backticks for code.
- Run every JS output question for real before you commit it.

## Files

`tracks/web-fundamentals/lessons/day-NN-short-slug.json`, `"id": "web-fundamentals-day-NN"`,
`"track": "web-fundamentals"`, `"day": N`, `"durationMinutes": 45`. Two-digit `NN`.
Images in previews/projects: `https://picsum.photos/seed/<word>/600/400` (or emoji / CSS shapes).
Keep files small and readable: this is what a beginner sees.
