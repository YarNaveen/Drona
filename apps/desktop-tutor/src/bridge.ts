import {
  DEFAULT_BRIDGE_PORT,
  PROTOCOL_VERSION,
  decode,
  encode,
  type AnyEnvelope,
  type MessageMap,
  type MessageType,
} from '@mentor/shared-protocol';

export type SocketStatus = 'connecting' | 'open' | 'closed';

/** The tutor UI's connection to the local hub (Rust in Tauri, Node in dev). */
export class TutorBridge {
  status: SocketStatus = 'connecting';
  private ws: WebSocket | null = null;
  private retry = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = false;
  private readonly messageListeners = new Set<(msg: AnyEnvelope) => void>();
  private readonly statusListeners = new Set<(status: SocketStatus) => void>();
  private readonly url: string;

  constructor(url = `ws://127.0.0.1:${DEFAULT_BRIDGE_PORT}`) {
    this.url = url;
  }

  connect(): void {
    this.stopped = false;
    clearTimeout(this.timer);
    this.setStatus('connecting');
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.retry = 0;
      ws.send(encode('hello', { role: 'tutor', client: 'desktop-tutor', protocol: PROTOCOL_VERSION }));
      this.setStatus('open');
    };
    ws.onmessage = (e) => {
      const msg = typeof e.data === 'string' ? decode(e.data) : null;
      if (msg) this.messageListeners.forEach((l) => l(msg));
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.setStatus('closed');
      if (this.stopped) return;
      const delay = Math.min(500 * 2 ** this.retry++, 5000);
      this.timer = setTimeout(() => this.connect(), delay);
    };
  }

  send<T extends MessageType>(type: T, payload: MessageMap[T]): boolean {
    if (this.ws?.readyState !== WebSocket.OPEN) return false;
    this.ws.send(encode(type, payload));
    return true;
  }

  onMessage(listener: (msg: AnyEnvelope) => void): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onStatus(listener: (status: SocketStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => this.statusListeners.delete(listener);
  }

  close(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.ws?.close();
  }

  private setStatus(status: SocketStatus): void {
    this.status = status;
    this.statusListeners.forEach((l) => l(status));
  }
}
