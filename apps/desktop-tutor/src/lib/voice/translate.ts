/**
 * English -> the student's language, for Drona's captions and voice.
 *  1. Chrome's built-in on-device Translator API (free, private, offline once
 *     the language pack is downloaded),
 *  2. else the local Ollama model, if it's running,
 *  3. else the English text unchanged.
 * Code (`backticks`, <tags>, font-size, styles.css, ...) is swapped for
 * placeholders before translating and put back afterwards, so it's never
 * translated. Results are cached in IndexedDB.
 */
import { OLLAMA, pickModel } from '../localAi';
import { languageFor, type LangCode } from './voices';

// ---------------------------------------------------------------- Chrome Translator API (minimal types)
interface ChromeTranslator {
  translate(text: string): Promise<string>;
}
interface CreateMonitor {
  addEventListener(type: 'downloadprogress', cb: (e: { loaded: number }) => void): void;
}
interface TranslatorStatic {
  availability(o: { sourceLanguage: string; targetLanguage: string }): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(o: { sourceLanguage: string; targetLanguage: string; monitor?: (m: CreateMonitor) => void }): Promise<ChromeTranslator>;
}
const TranslatorApi = (): TranslatorStatic | undefined => (globalThis as unknown as { Translator?: TranslatorStatic }).Translator;

export type TranslatorState = 'idle' | 'downloading' | 'ready' | 'ollama' | 'unavailable';
export interface TranslatorStatus {
  state: TranslatorState;
  progress: number;
}

const translators = new Map<LangCode, Promise<ChromeTranslator | null>>();
const tStatus = new Map<LangCode, TranslatorStatus>();
const listeners = new Set<() => void>();
let version = 0;
function setT(lang: LangCode, s: TranslatorStatus) {
  tStatus.set(lang, s);
  version++;
  listeners.forEach((l) => l());
}
export const translatorStatus = (lang: LangCode): TranslatorStatus => tStatus.get(lang) ?? { state: 'idle', progress: 0 };
export const subscribeTranslator = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const translatorVersion = () => version;

/**
 * Get (or create) Chrome's translator for a language. Call it from a click
 * handler the first time: Chrome needs a user gesture to download a pack.
 */
export function prepareTranslator(lang: LangCode): Promise<ChromeTranslator | null> {
  if (lang === 'en') return Promise.resolve(null);
  const existing = translators.get(lang);
  if (existing) return existing;
  const api = TranslatorApi();
  const target = languageFor(lang).bcp47;
  const p = (async () => {
    if (!api) return null;
    try {
      const avail = await api.availability({ sourceLanguage: 'en', targetLanguage: target });
      if (avail === 'unavailable') return null;
      if (avail !== 'available') setT(lang, { state: 'downloading', progress: 0 });
      const t = await api.create({
        sourceLanguage: 'en',
        targetLanguage: target,
        monitor: (m) => m.addEventListener('downloadprogress', (e) => setT(lang, { state: 'downloading', progress: e.loaded })),
      });
      setT(lang, { state: 'ready', progress: 1 });
      return t;
    } catch {
      return null;
    }
  })();
  translators.set(lang, p);
  void p.then(async (t) => {
    if (t) return;
    translators.delete(lang); // allow a retry on the next gesture
    setT(lang, { state: (await ollamaModel()) ? 'ollama' : 'unavailable', progress: 0 });
  });
  return p;
}

// ---------------------------------------------------------------- Ollama
let ollamaProbe: { at: number; model: Promise<string | null> } | null = null;
function ollamaModel(): Promise<string | null> {
  if (ollamaProbe && Date.now() - ollamaProbe.at < 60_000) return ollamaProbe.model;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 1500);
  const model = pickModel(ctrl.signal)
    .catch(() => null)
    .finally(() => clearTimeout(timer));
  ollamaProbe = { at: Date.now(), model };
  return model;
}

async function ollamaTranslate(text: string, lang: LangCode): Promise<string | null> {
  const model = await ollamaModel();
  if (!model) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const res = await fetch(`${OLLAMA}/api/chat`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        think: false,
        options: { temperature: 0.1 },
        messages: [
          {
            role: 'system',
            content:
              `Translate the user's text from English to ${languageFor(lang).english}. ` +
              'It is spoken by a friendly coding teacher to a beginner, so keep it natural and simple. ' +
              'Keep every placeholder like [[0]] exactly as it is. Reply with the translation only.',
          },
          { role: 'user', content: text },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { message?: { content?: string } };
    const out = (data.message?.content ?? '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    return out || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------- code protection
const CODE = new RegExp(
  [
    '`[^`]+`', // `anything in backticks`
    '<\\/?[a-zA-Z][^>]*>', // <tags>
    '\\b[\\w-]+\\.(?:css|html|js|json|ts|md|png|jpg|svg)\\b', // file names
    '\\b[a-z]+(?:-[a-z]+)+\\b', // font-size, flex-direction
    '\\b[a-z]+[A-Z]\\w*\\b', // camelCase: querySelector
    '\\b[a-z]+\\.[a-z]+\\(\\)', // console.log()
    '#[0-9a-fA-F]{3,8}\\b', // colours
    '\\b\\d+(?:\\.\\d+)?(?:px|rem|em|vh|vw|fr|ms|s|%)(?![\\w])', // 16px
  ].join('|'),
  'g',
);

export function protect(text: string): { text: string; tokens: string[] } {
  const tokens: string[] = [];
  return {
    text: text.replace(CODE, (m) => {
      tokens.push(m.replace(/^`|`$/g, ''));
      return `[[${tokens.length - 1}]]`;
    }),
    tokens,
  };
}

export function restore(text: string, tokens: string[]): string {
  return text.replace(/\[\s*\[\s*(\d+)\s*\]\s*\]|［\s*［\s*(\d+)\s*］\s*］/g, (m, a?: string, b?: string) => tokens[Number(a ?? b)] ?? m);
}

// ---------------------------------------------------------------- cache (IndexedDB + memory)
const memory = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;
function db(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise((resolve) => {
    try {
      const req = indexedDB.open('drona-translations', 1);
      req.onupgradeneeded = () => req.result.createObjectStore('t');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}
async function idbGet(key: string): Promise<string | undefined> {
  const d = await db();
  if (!d) return undefined;
  return new Promise((resolve) => {
    const req = d.transaction('t').objectStore('t').get(key);
    req.onsuccess = () => resolve(req.result as string | undefined);
    req.onerror = () => resolve(undefined);
  });
}
async function idbPut(key: string, value: string): Promise<void> {
  const d = await db();
  if (!d) return;
  d.transaction('t', 'readwrite').objectStore('t').put(value, key);
}

function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + s.length.toString(36);
}

/** A translation that's already in memory, or undefined (no waiting). */
export function cachedTranslation(text: string, lang: LangCode): string | undefined {
  return lang === 'en' ? text : memory.get(`${lang}:${hash(text)}`);
}

const inflight = new Map<string, Promise<string>>();

/** Translate English text into `lang`. Never throws; falls back to the English text. */
export function translate(text: string, lang: LangCode): Promise<string> {
  if (lang === 'en' || !text.trim()) return Promise.resolve(text);
  const key = `${lang}:${hash(text)}`;
  const mem = memory.get(key);
  if (mem !== undefined) return Promise.resolve(mem);
  const running = inflight.get(key);
  if (running) return running;
  const p = (async () => {
    const stored = await idbGet(key);
    if (stored !== undefined) {
      memory.set(key, stored);
      return stored;
    }
    const { text: safe, tokens } = protect(text);
    let out: string | null = null;
    const t = await prepareTranslator(lang);
    if (t) out = await t.translate(safe).catch(() => null);
    if (!out) out = await ollamaTranslate(safe, lang);
    if (!out) return text; // not cached: try again later
    const result = restore(out, tokens);
    memory.set(key, result);
    void idbPut(key, result);
    return result;
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
