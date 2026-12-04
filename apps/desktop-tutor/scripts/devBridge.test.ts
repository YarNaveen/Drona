import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { encode, type AnyEnvelope, type Role } from '@mentor/shared-protocol';
import { startBridgeHub, type RunningHub } from './devBridge.ts';

let hub: RunningHub;
before(async () => {
  hub = await startBridgeHub({ port: 0, helloTimeoutMs: 150, log: () => {} });
});
after(() => hub.close());

function open(origin?: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${hub.port}`, origin ? { origin } : {});
    ws.once('open', () => resolve(ws));
    ws.once('unexpected-response', (_req, res) => reject(new Error(`HTTP ${res.statusCode}`)));
    ws.once('error', reject);
  });
}

async function client(role: Role, origin?: string) {
  const ws = await open(origin);
  const inbox: AnyEnvelope[] = [];
  ws.on('message', (d) => inbox.push(JSON.parse(d.toString())));
  ws.send(encode('hello', { role, client: 'test', protocol: 1 }));
  const waitFor = async (pred: (m: AnyEnvelope) => boolean, ms = 1000) => {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const i = inbox.findIndex(pred);
      if (i >= 0) return inbox.splice(i, 1)[0]!;
      await new Promise((r) => setTimeout(r, 5));
    }
    throw new Error('timed out waiting for message');
  };
  return { ws, waitFor };
}

test('relays tutor -> vscode and vscode -> tutor, and reports peers', async () => {
  const tutor = await client('tutor', 'http://localhost:1420');
  const vscode = await client('vscode');
  await tutor.waitFor((m) => m.type === 'peers' && m.payload.vscode && m.payload.tutor);

  tutor.ws.send(encode('step.clear', {}));
  await vscode.waitFor((m) => m.type === 'step.clear');

  vscode.ws.send(encode('step.progress', { stepId: 'x', passed: true, failures: [] }));
  const progress = await tutor.waitFor((m) => m.type === 'step.progress');
  assert.deepEqual(progress.payload, { stepId: 'x', passed: true, failures: [] });

  vscode.ws.close();
  await tutor.waitFor((m) => m.type === 'peers' && !m.payload.vscode);
  tutor.ws.close();
});

test('refuses messages sent in the wrong direction', async () => {
  const vscode = await client('vscode');
  vscode.ws.send(encode('ui.command', { command: 'workbench.view.explorer' }));
  const err = await vscode.waitFor((m) => m.type === 'error');
  assert.match((err.payload as { message: string }).message, /vscode may not send 'ui.command'/);
  vscode.ws.close();
});

test('refuses connections from other web pages', async () => {
  await assert.rejects(open('https://evil.example'), /HTTP 401|HTTP 403/);
});

test('closes clients that never say hello', async () => {
  const ws = await open();
  const code = await new Promise<number>((r) => ws.once('close', (c) => r(c)));
  assert.equal(code, 4001);
});
