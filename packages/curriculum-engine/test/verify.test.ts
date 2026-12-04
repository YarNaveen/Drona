import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Check } from '@mentor/shared-protocol';
import { locate, verify } from '../src/verify.ts';

const html = (body: string) =>
  `<!DOCTYPE html>\n<html>\n<head>\n<link rel="stylesheet" href="styles.css">\n</head>\n<body>\n${body}\n</body>\n</html>`;

test('cssDeclaration: passes on the right value, explains the wrong one', () => {
  const check = { kind: 'cssDeclaration', file: 'styles.css', selector: 'nav', property: 'display', value: 'flex' } as const;
  assert.deepEqual(verify(check, { files: { 'styles.css': 'nav {\n  display: flex;\n}' } }), { passed: true, failures: [] });

  const wrong = verify(check, { files: { 'styles.css': 'nav { display: block; }' } });
  assert.equal(wrong.passed, false);
  assert.match(wrong.failures[0]!, /"block".*"flex"/);

  assert.match(verify(check, { files: { 'styles.css': '' } }).failures[0]!, /Couldn't find a "nav \{ \}" rule/);
  assert.match(verify(check, { files: {} }).failures[0]!, /doesn't exist yet/);
});

test('cssDeclaration: the last declaration wins, like the real cascade', () => {
  const check = { kind: 'cssDeclaration', file: 's.css', selector: 'nav', property: 'display', value: 'flex' } as const;
  assert.equal(verify(check, { files: { 's.css': 'nav{display:flex}\nnav{display:block}' } }).passed, false);
  assert.equal(verify(check, { files: { 's.css': 'header, nav { display: FLEX }' } }).passed, true);
});

test('cssDeclaration: ignores rules inside @media and reports syntax errors in plain words', () => {
  const check = { kind: 'cssDeclaration', file: 's.css', selector: 'nav', property: 'display', value: 'flex' } as const;
  assert.equal(verify(check, { files: { 's.css': '@media (min-width: 1px) { nav { display: flex } }' } }).passed, false);
  const broken = verify(check, { files: { 's.css': 'nav {\n  display: flex;\n' } });
  assert.match(broken.failures[0]!, /syntax error on line 1/);
});

test('htmlElement: counts children inside a container', () => {
  const check = { kind: 'htmlElement', file: 'index.html', tag: 'a', within: 'nav', minCount: 3 } as const;
  const two = html('<nav><a href="#">Home</a><a href="#">About</a></nav><a href="#">Outside</a>');
  assert.match(verify(check, { files: { 'index.html': two } }).failures[0]!, /Found 2 <a> inside <nav>/);
  const three = html('<nav>\n<a>1</a>\n<a>2</a>\n<a>3</a>\n</nav>');
  assert.equal(verify(check, { files: { 'index.html': three } }).passed, true);
  assert.match(verify(check, { files: { 'index.html': html('') } }).failures[0]!, /Add a <nav>/);
});

test('htmlElement: ignores elements the parser invented', () => {
  const check = { kind: 'htmlElement', file: 'index.html', tag: 'body' } as const;
  assert.equal(verify(check, { files: { 'index.html': '<p>hi</p>' } }).passed, false);
  assert.equal(verify(check, { files: { 'index.html': html('') } }).passed, true);
});

test('htmlElement: checks attributes', () => {
  const check = { kind: 'htmlElement', file: 'i.html', tag: 'link', attrs: { rel: 'stylesheet', href: 'styles.css' } } as const;
  assert.equal(verify(check, { files: { 'i.html': html('') } }).passed, true);
  const wrong = verify(check, { files: { 'i.html': '<link rel="stylesheet" href="style.css">' } });
  assert.match(wrong.failures[0]!, /needs rel="stylesheet" href="styles.css"/);
});

test('all + contains + manual + fileOpen', () => {
  const all: Check = {
    kind: 'all',
    checks: [
      { kind: 'contains', file: 'a.html', pattern: '<!doctype html>', flags: 'i' },
      { kind: 'fileOpen', file: 'a.html' },
    ],
  };
  assert.equal(verify(all, { files: { 'a.html': '<!DOCTYPE html>' }, activeFile: 'a.html' }).passed, true);
  assert.equal(verify(all, { files: { 'a.html': '<!DOCTYPE html>' }, activeFile: 'b.html' }).passed, false);
  assert.equal(verify({ kind: 'manual' }, { files: {} }).passed, false);
});

test('locate points at the line to fix, or where to add it', () => {
  const css = 'body { margin: 0 }\n\nnav {\n  color: red;\n  display: block;\n}';
  const decl = { kind: 'cssDeclaration', file: 's.css', selector: 'nav', property: 'display', value: 'flex' } as const;
  assert.equal(locate(decl, { files: { 's.css': css } }), 5);
  assert.equal(locate({ ...decl, property: 'gap' }, { files: { 's.css': css } }), 3);
  assert.equal(locate({ ...decl, selector: 'header' }, { files: { 's.css': css } }), 6);

  const page = html('<nav>\n<a>1</a>\n</nav>');
  const links = { kind: 'htmlElement', file: 'i.html', tag: 'a', within: 'nav', minCount: 3 } as const;
  assert.equal(locate(links, { files: { 'i.html': page } }), 8);
  const nav = { kind: 'htmlElement', file: 'i.html', tag: 'nav' } as const;
  assert.equal(locate(nav, { files: { 'i.html': html('') } }), 6); // the <body> line
});
