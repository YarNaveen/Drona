/**
 * "Ask Drona": a full chat assistant for anything code (or anything at all).
 *
 * Two brains, picked in Chat settings:
 *  - Claude, with the student's own Anthropic API key. The key is kept only in
 *    this browser's storage and sent only to api.anthropic.com.
 *  - A local model through Ollama: free, private, nothing leaves the computer.
 * Replies stream in token by token, like ChatGPT or Claude.
 */
import { OLLAMA, pickModel } from './localAi';
import { readStored, writeStored } from './storage';

export type Role = 'user' | 'assistant';
export interface ChatMessage {
  role: Role;
  content: string;
  /** Which brain wrote it (assistant messages). */
  via?: string;
  error?: boolean;
}
export interface Chat {
  id: string;
  title: string;
  messages: ChatMessage[];
  updated: number;
}

export type Provider = 'claude' | 'ollama';
export interface ChatSettings {
  provider: Provider;
  claudeKey: string;
  claudeModel: string;
}

export const CLAUDE_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', note: 'Smartest: best for hard bugs and big code' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', note: 'Fast and very capable' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: 'Quickest and cheapest' },
];

const SETTINGS = 'mentor.chat.settings';
const CHATS = 'mentor.chats';

export const readSettings = (): ChatSettings => ({ provider: 'claude', claudeKey: '', claudeModel: CLAUDE_MODELS[0]!.id, ...readStored<Partial<ChatSettings>>(SETTINGS, {}) });
export const saveSettings = (s: ChatSettings) => writeStored(SETTINGS, s);

export const readChats = (): Chat[] => readStored<Chat[]>(CHATS, []).sort((a, b) => b.updated - a.updated);
export function saveChat(chat: Chat) {
  const all = readStored<Chat[]>(CHATS, []).filter((c) => c.id !== chat.id);
  // Keep the newest 60 conversations so storage never fills up.
  writeStored(CHATS, [chat, ...all].sort((a, b) => b.updated - a.updated).slice(0, 60));
}
export const deleteChat = (id: string) => writeStored(CHATS, readStored<Chat[]>(CHATS, []).filter((c) => c.id !== id));
export const newChatId = () => `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** A short title from the first question. */
export function titleFor(text: string): string {
  const line = text.replace(/```[\s\S]*?(```|$)/g, ' [code] ').replace(/\s+/g, ' ').trim();
  return line.length > 48 ? `${line.slice(0, 46).trimEnd()}…` : line || 'New chat';
}

const SYSTEM = `You are Drona, an expert programming assistant and a warm, patient teacher inside a learn-to-code app. You can help with anything the user asks: code in any language, debugging, explanations, career questions, writing prompts, and general questions.

How to answer:
- Be accurate and practical. Answer the actual question first, then explain.
- When the user shares code and asks to find errors or fix it: list each problem (what is wrong, where, and why it breaks), then give the complete corrected code in one fenced code block with the right language tag, then a short note on what changed. Keep the user's style and structure; don't rewrite what works.
- When explaining code, go step by step in plain words; beginners should follow, experts shouldn't be bored.
- Always use fenced code blocks with a language tag (\`\`\`html, \`\`\`css, \`\`\`js, \`\`\`python, …) for code.
- Use Markdown: short paragraphs, headings and lists when they help, tables for comparisons.
- When asked to write a prompt, write a clear, complete prompt in a code block the user can copy.
- If something is ambiguous, make a sensible assumption, say it, and continue.`;

export interface StreamHandlers {
  onText: (delta: string) => void;
  signal: AbortSignal;
}

/** Send the conversation; streams the reply through onText. Returns who answered. */
export async function sendChat(messages: ChatMessage[], settings: ChatSettings, h: StreamHandlers): Promise<string> {
  const history = messages.filter((m) => !m.error && m.content.trim()).map((m) => ({ role: m.role, content: m.content }));
  if (settings.provider === 'claude') {
    if (!settings.claudeKey.trim()) throw new ChatError('needs-key', 'Add your Anthropic API key in Chat settings to use Claude, or switch to a local model.');
    await streamClaude(history, settings, h);
    return CLAUDE_MODELS.find((m) => m.id === settings.claudeModel)?.label ?? settings.claudeModel;
  }
  return streamOllama(history, h);
}

export class ChatError extends Error {
  constructor(
    public code: 'needs-key' | 'bad-key' | 'offline' | 'http',
    message: string,
  ) {
    super(message);
  }
}

/** Server-sent events → the text deltas inside them. */
async function readSse(res: Response, onEvent: (event: string, data: string) => void) {
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      if (data.length) onEvent(event, data.join('\n'));
    }
  }
}

async function streamClaude(history: { role: Role; content: string }[], s: ChatSettings, h: StreamHandlers) {
  let res: Response;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal: h.signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': s.claudeKey.trim(),
        'anthropic-version': '2023-06-01',
        // The key belongs to the student and stays on their device.
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: s.claudeModel, max_tokens: 8000, system: SYSTEM, messages: history, stream: true }),
    });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new ChatError('offline', "Couldn't reach Claude. Check your internet connection and try again.");
  }
  if (!res.ok) {
    let msg = `Claude returned an error (${res.status}).`;
    try {
      const j = (await res.json()) as { error?: { message?: string } };
      if (j.error?.message) msg = j.error.message;
    } catch {
      /* not JSON */
    }
    throw new ChatError(res.status === 401 || res.status === 403 ? 'bad-key' : 'http', res.status === 401 ? 'That API key was not accepted. Check it in Chat settings.' : msg);
  }
  await readSse(res, (event, data) => {
    if (event === 'content_block_delta') {
      const d = JSON.parse(data) as { delta?: { type?: string; text?: string } };
      if (d.delta?.type === 'text_delta' && d.delta.text) h.onText(d.delta.text);
    } else if (event === 'error') {
      const d = JSON.parse(data) as { error?: { message?: string } };
      throw new ChatError('http', d.error?.message ?? 'Claude stopped with an error.');
    }
  });
}

async function streamOllama(history: { role: Role; content: string }[], h: StreamHandlers): Promise<string> {
  let model: string | null = null;
  try {
    model = await pickModel(h.signal);
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
  }
  if (!model) throw new ChatError('offline', 'The local model isn\'t running. Start Ollama (ollama.com) and pull a model, for example "ollama pull qwen2.5-coder", or switch to Claude in Chat settings.');
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    signal: h.signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, stream: true, options: { temperature: 0.3 }, messages: [{ role: 'system', content: SYSTEM }, ...history] }),
  });
  if (!res.ok || !res.body) throw new ChatError('http', `The local model returned an error (${res.status}).`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let inThink = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (!line) continue;
      const j = JSON.parse(line) as { message?: { content?: string } };
      let t = j.message?.content ?? '';
      // Reasoning models think out loud between <think> tags; keep only the answer.
      if (t.includes('<think>')) inThink = true;
      if (inThink) {
        if (t.includes('</think>')) {
          inThink = false;
          t = t.split('</think>').pop() ?? '';
        } else continue;
      }
      if (t) h.onText(t);
    }
  }
  return `${model} (local)`;
}
