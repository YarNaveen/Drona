import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainLine, explainTerm } from '../src/glossary.ts';

test('explains the tags and attributes on an HTML line', () => {
  const terms = explainLine('  <link rel="stylesheet" href="styles.css">', 'html').map((e) => e.term);
  assert.deepEqual(terms, ['<link>', 'rel', 'href']);
  assert.equal(explainLine('<a href="#">Home</a>', 'html').filter((e) => e.term === '<a>').length, 1);
  assert.equal(explainLine('<!DOCTYPE html>', 'html')[0]!.term, '<!DOCTYPE html>');
});

test('explains selectors, properties and values on a CSS line', () => {
  assert.deepEqual(
    explainLine('  display: flex;', 'css').map((e) => e.term),
    ['display', 'flex'],
  );
  assert.equal(explainLine('nav {', 'css')[0]!.kind, 'CSS selector');
  assert.match(explainLine('.navbar {', 'css')[0]!.what, /class="navbar"/);
});

test('single-term lookup for hovers', () => {
  assert.equal(explainTerm('justify-content', 'css')?.kind, 'CSS property');
  assert.equal(explainTerm('nav', 'html')?.term, '<nav>');
  assert.equal(explainTerm('banana', 'css'), undefined);
});
