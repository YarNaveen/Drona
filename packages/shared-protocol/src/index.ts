/**
 * Wire protocol between the desktop tutor and the VS Code companion extension.
 *
 * Both sides connect to a local hub (src-tauri/src/ws_bridge.rs in the packaged
 * app, apps/desktop-tutor/scripts/devBridge.ts during development). The hub
 * relays each message to the other role and enforces who may send what.
 */

export const PROTOCOL_VERSION = 1;
export const DEFAULT_BRIDGE_PORT = 47821;

export type Role = 'tutor' | 'vscode';

/**
 * Origins allowed to open a socket to the hub. The VS Code extension is a Node
 * client and sends no Origin header; browsers always send one, so this stops
 * an arbitrary web page from driving the student's editor.
 */
export const ALLOWED_ORIGINS: readonly string[] = [
  'http://localhost:1420',
  'http://127.0.0.1:1420',
  'tauri://localhost',
  'http://tauri.localhost',
  'https://tauri.localhost',
];

/** VS Code commands the tutor is allowed to trigger. Anything else is refused. */
export const ALLOWED_UI_COMMANDS = [
  'workbench.view.explorer',
  'explorer.newFile',
  'explorer.newFolder',
  'workbench.action.files.save',
  'workbench.action.terminal.new',
  'workbench.action.terminal.focus',
  'workbench.action.quickOpen',
] as const;
export type UiCommand = (typeof ALLOWED_UI_COMMANDS)[number];

export function isUiCommand(x: unknown): x is UiCommand {
  return typeof x === 'string' && (ALLOWED_UI_COMMANDS as readonly string[]).includes(x);
}

/** A deterministic, token-free check that decides whether a step is done. */
export type Check =
  | { kind: 'manual' }
  | { kind: 'fileExists'; file: string }
  | { kind: 'fileOpen'; file: string }
  | { kind: 'contains'; file: string; pattern: string; flags?: string; hint?: string }
  | {
      kind: 'htmlElement';
      file: string;
      tag: string;
      within?: string;
      attrs?: Record<string, string>;
      minCount?: number;
    }
  | { kind: 'cssDeclaration'; file: string; selector: string; property: string; value?: string; /** Only rules inside an @media whose condition contains this text, e.g. "max-width: 600px". */ media?: string }
  | { kind: 'all'; checks: Check[] };

export interface WhyCard {
  title: string;
  body: string;
}

export interface StepStartPayload {
  lessonId: string;
  stepId: string;
  title: string;
  instruction: string;
  file?: string;
  line?: number;
  expectedCode?: string;
  why: WhyCard;
  check: Check;
}

export interface MessageMap {
  hello: { role: Role; client: string; protocol: number };
  peers: { tutor: boolean; vscode: boolean };
  error: { message: string };
  // tutor -> vscode
  'step.start': StepStartPayload;
  'step.clear': Record<string, never>;
  'ui.command': { command: UiCommand };
  /** Ask the mentor bot in VS Code to give the guided tour of the editor. */
  'tour.start': Record<string, never>;
  // vscode -> tutor
  'step.progress': { stepId: string; passed: boolean; failures: string[] };
  'editor.context': { file: string | null; line: number | null; languageId: string | null };
  'terminal.error': {
    commandLine: string;
    exitCode: number;
    outputTail: string;
    title: string;
    fix: string;
  };
}

export type MessageType = keyof MessageMap;

export interface Envelope<T extends MessageType = MessageType> {
  v: typeof PROTOCOL_VERSION;
  type: T;
  payload: MessageMap[T];
}

export type AnyEnvelope = { [K in MessageType]: Envelope<K> }[MessageType];

/**
 * Which role may send each relayed message type.
 * Keep in sync with `sender_role()` in apps/desktop-tutor/src-tauri/src/ws_bridge.rs.
 */
export const ROUTES: Partial<Record<MessageType, Role>> = {
  'step.start': 'tutor',
  'step.clear': 'tutor',
  'ui.command': 'tutor',
  'tour.start': 'tutor',
  'step.progress': 'vscode',
  'editor.context': 'vscode',
  'terminal.error': 'vscode',
};

const KNOWN_TYPES = new Set<string>(['hello', 'peers', 'error', ...Object.keys(ROUTES)]);

export function isRole(x: unknown): x is Role {
  return x === 'tutor' || x === 'vscode';
}

export function encode<T extends MessageType>(type: T, payload: MessageMap[T]): string {
  return JSON.stringify({ v: PROTOCOL_VERSION, type, payload });
}

/**
 * Parses an envelope and checks its shape. Payload fields are not deep-validated:
 * receivers must still validate anything they act on (file paths, commands).
 */
export function decode(raw: string): AnyEnvelope | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const { v, type, payload } = data as Record<string, unknown>;
  if (v !== PROTOCOL_VERSION || typeof type !== 'string' || !KNOWN_TYPES.has(type)) return null;
  if (!payload || typeof payload !== 'object') return null;
  return data as AnyEnvelope;
}
