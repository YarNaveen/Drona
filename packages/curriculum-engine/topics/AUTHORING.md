# Writing topics

The Topics library explains every HTML, CSS and JavaScript topic. The 30-day course teaches by building one project; topics are the complete reference.

- Shape: `src/topicTypes.ts` (read it, every field is documented).
- Quality bar: `topics/html/15-tables.json` (match or beat it).
- Checks: `node --test test/topics.test.ts` (shape, unique ids, related links, syllabus coverage).
- Coverage list: `topics/syllabus.json`. Every name there must appear, spelled exactly, in some topic's `covers`.

## The teaching voice

Drona is a warm, funny, very clear teacher for complete beginners. Spoon-feed: one idea at a time, short sentences, no jargon before it's explained. Every topic answers three things: what it is, why you'd want it, and how to use it. Use everyday analogies (tiffin boxes, cricket, train tickets, school bags, a shop's price list). Names in examples can be Asha, Ravi, Meera, Arjun, Priya, Kabir. Keep one light, fun note per topic. End with a line worth remembering.

All wording must be our own. The syllabus only says which topics to cover; never copy another site's text or examples.

## Show, don't just tell

- Every topic has at least one `example`: real code with the live result next to it. Prefer 2 or 3 small examples that build on each other over one big one.
- Every topic has a `visual`: a diagram drawn in HTML/CSS (labelled boxes, arrows with borders or ▶ characters, colour-coded parts, before/after). Make it pretty and readable: system-ui font, soft colours (#7c5cff purple, #22c3a6 teal, #ffb547 amber, #ff6b8b pink, light backgrounds), rounded corners. Centre it in the frame with `body{margin:0;display:grid;place-items:center;height:100vh}`. No scripts in visuals. Set `height` (px) when it needs more than 220.
- Use `table` for property/value or method references, `compare` for wrong vs right or old vs new, `steps` for processes.

## Examples must work offline in a sandboxed iframe

- No external images, fonts, CDNs or APIs unless that IS the topic (Google Fonts, Font Awesome, YouTube). For images use inline SVG `data:` URIs, CSS shapes or emoji.
- JS examples: print with `console.log` (the page shows console output under the result). Never `alert`, `confirm`, `prompt` or `document.write`. For fetch/JSON, use a `data:` URL or a fake `Promise` so it works offline, and say so in the text.
- Keep code short (under ~25 lines) and formatted with 2-space indents and `\n` newlines.
- `notes` point at line numbers of the example's first shown file (html if present, otherwise css, otherwise js).

## Size

- One topic usually covers 1 to 4 closely related syllabus names (e.g. "Margins" covers "CSS Margins" and "Margin Collapse").
- 5 to 9 sections per topic, 2 or 3 quiz questions, 1 to 3 mistakes.
- `minutes`: honest reading-and-trying time (5–15).
- `day`: set it if the 30-day course teaches the idea in class (list below), otherwise leave it out.

## The 30-day course (for `day`)

1 Build your first navigation bar (html skeleton, nav, ul/li, links, first CSS) · 2 Files, folders and paths (file paths, head, title, meta) · 3 Headings, paragraphs and lists · 4 Links and images · 5 Semantic page structure · 6 CSS selectors · 7 The box model · 8 Flexbox layouts · 9 Colors, fonts and CSS variables · 10 Buttons and hover effects (transitions) · 11 Media queries · 12 Mobile-first design · 13 CSS Grid · 14 Responsive images and polish · 15 Hello JavaScript (script tag, console) · 16 Variables and data types · 17 Functions · 18 Arrays · 19 Objects · 20 Conditions and loops · 21 Projects from data (map, template strings) · 22 Selecting elements (querySelector) · 23 Click events · 24 Forms (form, input, submit, validation) · 25 Local storage (JSON) · 26 Finish the task list · 27 Git · 28 GitHub and README · 29 GitHub Pages · 30 Launch day polish
