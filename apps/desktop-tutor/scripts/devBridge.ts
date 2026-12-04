/**
 * Node implementation of the local bridge hub, for development without Rust.
 * Behaviour must match src-tauri/src/ws_bridge.rs:
 *  - binds 127.0.0.1 only
 *  - refuses browser origins that aren't the tutor UI
 *  - first message must be `hello` with a role, within the timeout
 *  - one client per role (a new one replaces the old)
 *  - relays a message to the other role only if ROUTES says the sender may send it
 *
 * Run standalone with: node scripts/devBridge.ts
 */
import type { AddressInfo } from 'node:net';
import { pathToFileURL } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  ALLOWED_ORIGINS,
  DEFAULT_BRIDGE_PORT,
  ROUTES,
  decode,
  encode,
  isRole,
  type Role,
} from '@mentor/shared-protocol';

export interface HubOptions {
  port?: number;
  helloTimeoutMs?: number;
  log?: (message: string) => void;
}

export interface RunningHub {
  port: number;
  close(): Promise<void>;
}

export function startBridgeHub(opts: HubOptions = {}): Promise<RunningHub> {
  const log = opts.log ?? ((m: string) => console.log(m));
  const clients = new Map<Role, WebSocket>();

  const wss = new WebSocketServer({
    host: '127.0.0.1',
    port: opts.port ?? DEFAULT_BRIDGE_PORT,
    maxPayload: 1024 * 1024,
    verifyClient: ({ origin }: { origin?: string }) => !origin || ALLOWED_ORIGINS.includes(origin),
  });

  const broadcastPeers = () => {
    const msg = encode('peers', { tutor: clients.has('tutor'), vscode: clients.has('vscode') });
    for (const ws of clients.values()) if (ws.readyState === WebSocket.OPEN) ws.send(msg);
  };

  wss.on('connection', (ws) => {
    let role: Role | null = null;
    const helloTimer = setTimeout(() => ws.close(4001, 'expected hello'), opts.helloTimeoutMs ?? 3000);

    ws.on('message', (data, isBinary) => {
      if (isBinary) return;
      const text = data.toString();
      const msg = decode(text);
      if (!msg) {
        ws.send(encode('error', { message: 'Malformed message' }));
        return;
      }

      if (role === null) {
        if (msg.type !== 'hello' || !isRole(msg.payload.role)) {
          ws.close(4001, 'expected hello');
          return;
        }
        clearTimeout(helloTimer);
        role = msg.payload.role;
        clients.get(role)?.close(4000, 'replaced');
        clients.set(role, ws);
        log(`[bridge] ${role} connected (${msg.payload.client})`);
        broadcastPeers();
        return;
      }

      if (ROUTES[msg.type] !== role) {
        ws.send(encode('error', { message: `${role} may not send '${msg.type}'` }));
        return;
      }
      const target = clients.get(role === 'tutor' ? 'vscode' : 'tutor');
      if (target?.readyState === WebSocket.OPEN) target.send(text);
    });

    ws.on('close', () => {
      clearTimeout(helloTimer);
      if (role && clients.get(role) === ws) {
        clients.delete(role);
        log(`[bridge] ${role} disconnected`);
        broadcastPeers();
      }
    });
    ws.on('error', (err) => log(`[bridge] socket error: ${err.message}`));
  });

  return new Promise((resolve, reject) => {
    wss.once('error', reject);
    wss.once('listening', () => {
      wss.off('error', reject);
      wss.on('error', (err) => log(`[bridge] server error: ${err.message}`));
      resolve({
        port: (wss.address() as AddressInfo).port,
        close: () =>
          new Promise<void>((done) => {
            for (const ws of wss.clients) ws.terminate();
            wss.close(() => done());
          }),
      });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startBridgeHub()
    .then((hub) => console.log(`[bridge] listening on ws://127.0.0.1:${hub.port}`))
    .catch((err: Error) => {
      console.error(`[bridge] failed to start: ${err.message}`);
      process.exit(1);
    });
}
