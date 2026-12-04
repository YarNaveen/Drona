import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decode, encode, isUiCommand } from '../src/index.ts';

test('encode/decode round-trips a message', () => {
  const raw = encode('step.progress', { stepId: 's1', passed: true, failures: [] });
  const msg = decode(raw);
  assert.equal(msg?.type, 'step.progress');
  assert.deepEqual(msg?.payload, { stepId: 's1', passed: true, failures: [] });
});

test('decode rejects malformed or unknown messages', () => {
  assert.equal(decode('not json'), null);
  assert.equal(decode('null'), null);
  assert.equal(decode(JSON.stringify({ v: 2, type: 'peers', payload: {} })), null);
  assert.equal(decode(JSON.stringify({ v: 1, type: 'shell.exec', payload: {} })), null);
  assert.equal(decode(JSON.stringify({ v: 1, type: 'peers' })), null);
});

test('only whitelisted VS Code commands are accepted', () => {
  assert.equal(isUiCommand('workbench.view.explorer'), true);
  assert.equal(isUiCommand('workbench.action.terminal.sendSequence'), false);
});
