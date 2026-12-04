import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeLine, lintCss, lintHtml } from '../src/teacher/index.ts';
import { verify } from '../src/verify.ts';

const titles = (list: { title: string }[]) => list.map((m) => m.title).join('\n');

// ---------------- describeLine

test('describes a heading in plain English', () => {
  const r = describeLine(['<h1>hello world</h1>'], 0, 'html');
  assert.match(r.summary, /“hello world” as the main heading/);
  assert.ok(r.pieces.some((p) => p.term === '<h1>'));
});

test('describes the title, links, meta and stylesheet', () => {
  assert.match(describeLine(['  <title>first html</title>'], 0, 'html').summary, /browser tab to “first html”/);
  assert.match(describeLine(['<a href="#about">About</a>'], 0, 'html').summary, /says “About”.*id=“about”/);
  assert.match(describeLine(['<meta name="viewport" content="width=device-width">'], 0, 'html').summary, /phone screens/);
  assert.match(describeLine(['<link rel="stylesheet" href="styles.css">'], 0, 'html').summary, /Loads the CSS file “styles.css”/);
});

test('closing tags say where the element was opened', () => {
  const lines = ['<html>', '<body>', '<h1>Hi</h1>', '</body>', '</html>'];
  assert.match(describeLine(lines, 3, 'html').summary, /Closes <body> \(opened on line 2\)/);
  assert.match(describeLine(lines, 0, 'html').summary, /Opens <html>: the whole page/);
});

test('describes CSS rules and settings', () => {
  const css = ['nav {', '  display: flex;', '  padding: 16px 24px;', '  justify-content: space-between;', '}'];
  assert.match(describeLine(css, 0, 'css').summary, /every <nav> on the page/);
  assert.match(describeLine(css, 1, 'css').summary, /side by side in a row/);
  assert.match(describeLine(css, 2, 'css').summary, /16px of space top and bottom and 24px left and right/);
  assert.match(describeLine(css, 3, 'css').summary, /left edge/);
  assert.match(describeLine(css, 4, 'css').summary, /started on line 1/);
  assert.match(describeLine(['.card:hover {'], 0, 'css').summary, /class=“card” while the mouse is over it/);
});

test('describes basic JavaScript', () => {
  assert.match(describeLine(["const menu = document.querySelector('.menu');"], 0, 'javascript').summary, /constant named menu/);
  assert.match(describeLine(["button.addEventListener('click', () => {"], 0, 'javascript').summary, /“click” event/);
});

// ---------------- lintHtml

test("the screenshot's page: missing doctype and head are explained", () => {
  const src = '<html>\n  <title>first html</title>\n<body>\n  <h1>hello world</h1>\n  </body>\n  </html>\n';
  const m = lintHtml(src);
  assert.match(titles(m), /<title> belongs inside <head>, and your page has no <head> yet/);
  assert.match(titles(m), /no <!DOCTYPE html>/);
  assert.ok(!m.some((x) => x.severity === 'error'), titles(m));
});

test('finds unclosed and mismatched tags', () => {
  const m = lintHtml('<nav>\n  <a href="#">Home\n</nav>');
  const a = m.find((x) => x.title.startsWith('<a> is opened'));
  assert.ok(a, titles(m));
  assert.equal(a.line, 2);
  assert.match(a.fix, /<\/a> before <\/nav> on line 3/);
  assert.match(titles(lintHtml('<p>Hi</div>')), /<\/div> has nothing to close/);
});

test('spots typos in tags and attributes', () => {
  const m = lintHtml('<hedaer><a herf="about.html">About</a></hedaer>');
  assert.ok(m.some((x) => /<hedaer> isn't an HTML tag/.test(x.title) && /header/.test(x.fix)), titles(m));
  assert.ok(m.some((x) => /"herf" isn't an attribute. Did you mean href/.test(x.title)), titles(m));
});

test('void tags, missing > and unclosed quotes', () => {
  assert.match(titles(lintHtml('<img src="a.png" alt="A"></img>')), /<img> never has a closing tag/);
  assert.match(titles(lintHtml('<nav\n<a href="#">x</a>')), /missing its closing >/);
  assert.match(titles(lintHtml('<a href="about.html>About</a>\n<p>x</p>')), /quote mark is never closed/);
  assert.match(titles(lintHtml('<img src="a.png">')), /no alt text/);
});

test('a correct page has no errors or warnings', () => {
  const page = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>My site</title>
  <link rel="stylesheet" href="styles.css">
</head>
<body>
  <nav>
    <a href="#">Home</a>
    <a href="#about">About</a>
  </nav>
  <img src="me.jpg" alt="Me">
</body>
</html>`;
  assert.deepEqual(lintHtml(page), []);
});

// ---------------- lintCss

test('explains CSS syntax errors', () => {
  assert.match(titles(lintCss('nav {\n  display: flex\n  padding: 16px;\n}')), /semicolon/);
  assert.match(titles(lintCss('nav {\n  display: flex;\n')), /never closed/);
  assert.match(titles(lintCss('nav {\n  color = red;\n}')), /colon : here, not =/);
});

test('explains typos, missing units and bad values', () => {
  const m = lintCss('nva {\n  colr: red;\n  padding: 16;\n  display: flx;\n  color: redd;\n  justify-content: space-betwen;\n}');
  const t = titles(m);
  assert.match(t, /There's no <nva> tag/);
  assert.match(t, /"colr" isn't a CSS property/);
  assert.ok(m.find((x) => x.title.includes('"colr"'))!.fix.includes('color'));
  assert.match(t, /"16" needs a unit/);
  assert.match(t, /"flx" isn't a valid value for display/);
  assert.match(t, /"redd" isn't a colour/);
  assert.ok(m.some((x) => /space-between/.test(x.fix)), t);
});

test('correct CSS is clean', () => {
  const css = '* { box-sizing: border-box; }\nnav {\n  display: flex;\n  justify-content: space-between;\n  padding: 16px 24px;\n  background: #1e1b4b;\n  color: white;\n}\nnav a:hover { color: var(--accent); }\n@media (max-width: 600px) { nav { flex-direction: column; } }';
  assert.deepEqual(lintCss(css), []);
});

// ---------------- verify hint for a missing <head>

test('the link step explains a missing <head>', () => {
  const r = verify(
    { kind: 'htmlElement', file: 'index.html', tag: 'link', attrs: { rel: 'stylesheet', href: 'styles.css' } },
    { files: { 'index.html': '<html>\n<title>x</title>\n<body></body>\n</html>' } },
  );
  assert.equal(r.passed, false);
  assert.match(r.failures[0]!, /no <head> yet/);
});
