import * as vscode from 'vscode';
import WebSocket from 'ws';
import {
  PROTOCOL_VERSION,
  decode,
  encode,
  type MessageMap,
  type MessageType,
} from '@mentor/shared-protocol';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';

/** WebSocket link to the desktop tutor's local hub, with automatic reconnect. */
export class BridgeClient implements vscode.Disposable {
  private ws: WebSocket | undefined;
  private readonly handlers = new Map<MessageType, Set<(payload: unknown) => void>>();
  private retry = 0;
  private timer: NodeJS.Timeout | undefined;
  private disposed = false;
  private loggedFailure = false;
  private readonly stateEmitter = new vscode.EventEmitter<ConnectionState>();

  readonly onDidChangeState = this.stateEmitter.event;
  state: ConnectionState = 'disconnected';
  tutorConnected = false;

  constructor(
    private readonly getPort: () => number,
    private readonly log: vscode.OutputChannel,
  ) {}

  connect(): void {
    clearTimeout(this.timer);
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws.on('error', () => {});
      this.ws.terminate();
    }
    const url = `ws://127.0.0.1:${this.getPort()}`;
    this.setState('connecting');
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.on('open', () => {
      this.retry = 0;
      this.loggedFailure = false;
      ws.send(encode('hello', { role: 'vscode', client: `vscode ${vscode.version}`, protocol: PROTOCOL_VERSION }));
      this.setState('connected');
      this.log.appendLine(`Connected to desktop tutor at ${url}`);
    });
    ws.on('message', (data) => {
      const msg = decode(data.toString());
      if (!msg) return;
      if (msg.type === 'peers') this.tutorConnected = msg.payload.tutor;
      if (msg.type === 'error') this.log.appendLine(`Bridge: ${msg.payload.message}`);
      this.handlers.get(msg.type)?.forEach((h) => h(msg.payload));
    });
    ws.on('error', (err) => {
      if (!this.loggedFailure) {
        this.log.appendLine(`Desktop tutor not reachable (${err.message}). Retrying in the background.`);
        this.loggedFailure = true;
      }
    });
    ws.on('close', () => {
      if (this.ws !== ws) return;
      this.tutorConnected = false;
      this.setState('disconnected');
      this.scheduleReconnect();
    });
  }

  on<T extends MessageType>(type: T, handler: (payload: MessageMap[T]) => void): vscode.Disposable {
    const set = this.handlers.get(type) ?? new Set();
    const h = handler as (payload: unknown) => void;
    set.add(h);
    this.handlers.set(type, set);
    return new vscode.Disposable(() => set.delete(h));
  }

  send<T extends MessageType>(type: T, payload: MessageMap[T]): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(encode(type, payload));
    return true;
  }

  dispose(): void {
    this.disposed = true;
    clearTimeout(this.timer);
    this.ws?.close();
    this.stateEmitter.dispose();
  }

  private scheduleReconnect(): void {
    if (this.disposed) return;
    const delay = Math.min(1000 * 2 ** this.retry, 10_000);
    this.retry++;
    this.timer = setTimeout(() => this.connect(), delay);
  }

  private setState(state: ConnectionState): void {
    this.state = state;
    this.stateEmitter.fire(state);
  }
}
