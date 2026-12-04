import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translateError } from '../src/errors.ts';

test('missing command on Windows, PowerShell and bash', () => {
  assert.match(translateError("'node' is not recognized as an internal or external command,")!.title, /"node" isn't installed/);
  assert.match(translateError("git : The term 'git' is not recognized as the name of a cmdlet")!.title, /"git"/);
  assert.match(translateError('bash: python3: command not found')!.title, /"python3"/);
});

test('node errors', () => {
  assert.match(translateError('Error: listen EADDRINUSE: address already in use :::3000')!.title, /Port 3000/);
  assert.match(translateError("Error: Cannot find module 'express'")!.fix, /npm install express/);
  assert.match(translateError("Error: Cannot find module './routes/user'")!.title, /can't find the file/);
});

test('syntax errors include file and line', () => {
  const py = 'Traceback (most recent call last):\n  File "C:\\proj\\app.py", line 7\n    print("hi"\nSyntaxError: \'(\' was never closed';
  assert.equal(translateError(py)!.title, 'Syntax error in app.py on line 7.');
  const js = '/home/me/app.js:12\n  const x = ;\n            ^\n\nSyntaxError: Unexpected token \';\'';
  assert.equal(translateError(js)!.title, 'Syntax error in app.js on line 12.');
});

test('strips ANSI colour codes and returns null for unknown output', () => {
  assert.match(translateError('\x1b[31mfatal: not a git repository (or any of the parent directories): .git\x1b[0m')!.fix, /git init/);
  assert.equal(translateError('everything is fine'), null);
});
