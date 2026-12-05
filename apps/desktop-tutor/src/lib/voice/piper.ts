/**
 * In-browser neural TTS with Piper (https://github.com/rhasspy/piper):
 *  - text -> espeak-ng phoneme ids with piper_phonemize (WebAssembly, served
 *    from public/piper/, loaded once),
 *  - phoneme ids -> audio with the voice's VITS .onnx model on onnxruntime-web,
 *    in a small pool of Web Workers (piper.worker.ts) so the page never
 *    freezes and upcoming sentences are synthesized in parallel.
 * Models download once from Hugging Face and live in Cache Storage, so the
 * voice works offline afterwards.
 */
import { HF_BASE, type VoiceInfo } from './voices';
import type { WorkerRequest, WorkerResponse } from './piper.worker';

interface PiperConfig {
  audio: { sample_rate: number };
  espeak: { voice: string };
  inference: { noise_scale: number; length_scale: number; noise_w: number };
  num_speakers: number;
  speaker_id_map: Record<string, number>;
}

interface LoadedVoice {
  info: VoiceInfo;
  config: PiperConfig;
  speakerId: number;
}

export interface Pcm {
  samples: Float32Array;
  sampleRate: number;
  /** ms spent on phonemes / neural inference, for the debug panel. */
  timing?: { phonemize: number; infer: number };
}

export type VoiceState = 'idle' | 'downloading' | 'loading' | 'ready' | 'error';
export interface VoiceStatus {
  state: VoiceState;
  /** 0..1 while downloading. */
  progress: number;
  error?: string;
}

const CACHE = 'drona-voices-v1';
const base = () => import.meta.env.BASE_URL.replace(/\/?$/, '/');

// ---------------------------------------------------------------- status store
const statuses = new Map<string, VoiceStatus>();
const statusListeners = new Set<() => void>();
let statusVersion = 0;
export function setStatus(key: string, s: VoiceStatus) {
  statuses.set(key, s);
  statusVersion++;
  statusListeners.forEach((l) => l());
}
export const voiceStatus = (key: string): VoiceStatus => statuses.get(key) ?? { state: 'idle', progress: 0 };
export const subscribeVoiceStatus = (l: () => void) => {
  statusListeners.add(l);
  return () => void statusListeners.delete(l);
};
export const voiceStatusVersion = () => statusVersion;

// ---------------------------------------------------------------- worker pool
type Request = WorkerRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;
interface PoolWorker {
  worker: Worker;
  busy: number;
  pending: Map<number, { resolve: (r: WorkerResponse) => void }>;
}
let nextId = 1;
let pool: PoolWorker[] | null = null;

/** A few workers on desktops (each holds its own copy of the model), one on small devices. */
function poolSize(): number {
  const cores = navigator.hardwareConcurrency || 2;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  if (memory <= 4 || cores <= 4) return 1;
  return Math.min(3, Math.floor(cores / 4));
}

function workers(): PoolWorker[] {
  pool ??= Array.from({ length: poolSize() }, () => {
    const w: PoolWorker = { worker: new Worker(new URL('./piper.worker.ts', import.meta.url), { type: 'module' }), busy: 0, pending: new Map() };
    w.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const p = w.pending.get(e.data.id);
      w.pending.delete(e.data.id);
      p?.resolve(e.data);
    };
    w.worker.onerror = () => {
      for (const p of w.pending.values()) p.resolve({ id: 0, ok: false, error: 'voice worker crashed' });
      w.pending.clear();
    };
    return w;
  });
  return pool;
}

function call(w: PoolWorker, req: Request, transfer: Transferable[] = []): Promise<WorkerResponse> {
  const id = nextId++;
  w.busy++;
  return new Promise<WorkerResponse>((resolve) => {
    w.pending.set(id, { resolve });
    w.worker.postMessage({ ...req, id }, transfer);
  }).finally(() => w.busy--);
}

interface PhonemizeModule {
  callMain(args: string[]): number;
}
declare global {
  interface Window {
    createPiperPhonemize?: (opts: Record<string, unknown>) => Promise<PhonemizeModule>;
  }
}

let printSink: ((line: string) => void) | null = null;
let phonemizerPromise: Promise<PhonemizeModule> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.createPiperPhonemize) return resolve();
    const el = document.createElement('script');
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.appendChild(el);
  });
}

function loadPhonemizer(): Promise<PhonemizeModule> {
  phonemizerPromise ??= (async () => {
    await loadScript(`${base()}piper/piper_phonemize.js`);
    if (!window.createPiperPhonemize) throw new Error('piper_phonemize did not load');
    return window.createPiperPhonemize({
      print: (line: string) => printSink?.(line),
      printErr: () => {},
      locateFile: (file: string) => `${base()}piper/${file}`,
    });
  })();
  phonemizerPromise.catch(() => (phonemizerPromise = null));
  return phonemizerPromise;
}

/** Text -> espeak-ng phoneme ids (synchronous once the module is loaded). */
async function phonemize(text: string, espeakVoice: string): Promise<number[]> {
  const mod = await loadPhonemizer();
  const ids: number[] = [];
  printSink = (line) => {
    try {
      const parsed = JSON.parse(line) as { phoneme_ids?: number[] };
      if (parsed.phoneme_ids?.length) {
        // Several sentences come back as several lines; join them with a pause.
        if (ids.length) ids.push(0, 3, 0);
        ids.push(...parsed.phoneme_ids);
      }
    } catch {
      // not a JSON line
    }
  };
  try {
    mod.callMain(['-l', espeakVoice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']);
  } catch (err) {
    // A crashed module can't be reused: start a fresh one next time.
    phonemizerPromise = null;
    throw err;
  } finally {
    printSink = null;
  }
  return ids;
}

// ---------------------------------------------------------------- downloads
async function cachedFetch(url: string, onProgress?: (p: number) => void, expectedBytes = 0): Promise<ArrayBuffer> {
  const cache = 'caches' in window ? await caches.open(CACHE).catch(() => null) : null;
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok || !res.body) throw new Error(`download failed (${res.status})`);
  const total = Number(res.headers.get('content-length')) || expectedBytes;
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (total) onProgress?.(Math.min(0.99, got / total));
  }
  const buf = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) {
    buf.set(c, at);
    at += c.length;
  }
  await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })).catch(() => {});
  return buf.buffer;
}

/** True when the model is already in Cache Storage (no download needed). */
export async function isDownloaded(info: VoiceInfo): Promise<boolean> {
  if (!('caches' in window)) return false;
  const cache = await caches.open(CACHE).catch(() => null);
  return !!(await cache?.match(`${HF_BASE}/${info.path}.onnx`));
}

// ---------------------------------------------------------------- voices
const loaded = new Map<string, Promise<LoadedVoice>>();
const ready = new Map<string, LoadedVoice>();
/** Keep at most this many models in memory (each ~60-80 MB). */
const MAX_LOADED = 2;
const recent: string[] = [];

export function isReady(info: VoiceInfo): boolean {
  return ready.has(info.key);
}

/** Download (once) and load a voice. Safe to call repeatedly. */
export function ensureVoice(info: VoiceInfo): Promise<LoadedVoice> {
  const existing = loaded.get(info.key);
  if (existing) return existing;
  const p = (async () => {
    setStatus(info.key, { state: 'downloading', progress: 0 });
    const [configBuf, modelBuf] = await Promise.all([
      cachedFetch(`${HF_BASE}/${info.path}.onnx.json`),
      cachedFetch(`${HF_BASE}/${info.path}.onnx`, (progress) => setStatus(info.key, { state: 'downloading', progress }), info.mb * 1e6),
      loadPhonemizer(),
    ]);
    setStatus(info.key, { state: 'loading', progress: 1 });
    const config = JSON.parse(new TextDecoder().decode(configBuf)) as PiperConfig;
    // Every worker gets its own copy of the model.
    const results = await Promise.all(workers().map((w) => call(w, { type: 'load', key: info.key, model: modelBuf.slice(0) })));
    const failed = results.find((r) => !r.ok);
    if (failed && !failed.ok) throw new Error(failed.error);
    const speakerId = info.speaker ? (config.speaker_id_map?.[info.speaker] ?? 0) : 0;
    const voice: LoadedVoice = { info, config, speakerId };
    ready.set(info.key, voice);
    recent.push(info.key);
    while (recent.length > MAX_LOADED) {
      const old = recent.shift()!;
      ready.delete(old);
      loaded.delete(old);
      setStatus(old, { state: 'idle', progress: 0 });
      for (const w of workers()) void call(w, { type: 'release', key: old });
    }
    setStatus(info.key, { state: 'ready', progress: 1 });
    return voice;
  })();
  loaded.set(info.key, p);
  p.catch((err: unknown) => {
    loaded.delete(info.key);
    setStatus(info.key, { state: 'error', progress: 0, error: err instanceof Error ? err.message : String(err) });
  });
  return p;
}

/** Synthesize one sentence with a voice (loading it first if needed). */
export async function synthesize(info: VoiceInfo, text: string, rate = 1): Promise<Pcm> {
  const voice = ready.get(info.key) ?? (await ensureVoice(info));
  const sampleRate = voice.config.audio.sample_rate;
  const t0 = performance.now();
  const ids = await phonemize(text, voice.config.espeak.voice);
  const t1 = performance.now();
  if (!ids.length) return { samples: new Float32Array(0), sampleRate };
  const inf = voice.config.inference;
  // A touch slower than the training default reads as calmer and more natural.
  const lengthScale = ((inf.length_scale || 1) * 1.04) / Math.max(0.5, rate);
  // The least busy worker takes the job.
  const w = workers().reduce((a, b) => (b.busy < a.busy ? b : a));
  const res = await call(w, {
    type: 'run',
    key: info.key,
    ids,
    scales: [inf.noise_scale, lengthScale, inf.noise_w],
    sid: voice.config.num_speakers > 1 ? voice.speakerId : undefined,
  });
  if (!res.ok) throw new Error(res.error);
  return {
    samples: res.samples ?? new Float32Array(0),
    sampleRate,
    timing: { phonemize: Math.round(t1 - t0), infer: Math.round(performance.now() - t1) },
  };
}
