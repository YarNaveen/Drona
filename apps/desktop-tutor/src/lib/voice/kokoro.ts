/**
 * Drona's English voice: Kokoro-82M, which sounds far more like a real person
 * than Piper. Runs in a Web Worker (kokoro.worker.ts); WebGPU when the browser
 * has it, otherwise WebAssembly. Status is shared with the Piper status store
 * under the key KOKORO_KEY, so the same progress pill works.
 */
import { readStored, writeStored } from '../storage';
import { setStatus, voiceStatus, type Pcm } from './piper';
import type { KokoroRequest, KokoroResponse } from './kokoro.worker';

export const KOKORO_KEY = 'kokoro-82m';
/** Kokoro's male voices, best graded first (grades from kokoro-js VOICES). */
export const KOKORO_MALE_VOICES = ['am_michael', 'am_fenrir', 'am_puck', 'bm_george', 'bm_fable'] as const;
/** localStorage `mentor.voice.en` picks another Kokoro voice. */
export const kokoroVoice = (): string => {
  const v = readStored<unknown>('mentor.voice.en', 'am_michael');
  return typeof v === 'string' && /^[ab]m_[a-z]+$/.test(v) ? v : 'am_michael';
};

type Req = KokoroRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;
let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, { resolve: (r: KokoroResponse & { type: 'done' }) => void; onProgress?: (p: number) => void }>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent<KokoroResponse>) => {
    const p = pending.get(e.data.id);
    if (!p) return;
    if (e.data.type === 'progress') return p.onProgress?.(e.data.progress);
    pending.delete(e.data.id);
    p.resolve(e.data);
  };
  worker.onerror = () => {
    for (const p of pending.values()) p.resolve({ id: 0, type: 'done', ok: false, error: 'kokoro worker crashed' });
    pending.clear();
  };
  return worker;
}

function call(req: Req, onProgress?: (p: number) => void): Promise<KokoroResponse & { type: 'done' }> {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, { resolve, onProgress });
    getWorker().postMessage({ ...req, id });
  });
}

let loading: Promise<void> | null = null;
export let kokoroDevice = '';

export const isKokoroReady = () => voiceStatus(KOKORO_KEY).state === 'ready';
export const kokoroFailed = () => voiceStatus(KOKORO_KEY).state === 'error';

const DEVICE_KEY = 'mentor.voice.kokoroDevice';
type Device = 'webgpu' | 'wasm';

/** Real-time factor of a short test sentence: seconds of compute per second of speech. */
async function benchmark(): Promise<number> {
  await call({ type: 'run', text: 'Hi.', voice: kokoroVoice(), speed: 1 }); // first run compiles kernels
  const t0 = performance.now();
  const res = await call({ type: 'run', text: 'Let us look at this together, one step at a time.', voice: kokoroVoice(), speed: 1 });
  if (!res.ok || !res.samples?.length) return Infinity;
  return (performance.now() - t0) / 1000 / (res.samples.length / (res.sampleRate ?? 24000));
}

/**
 * Download (once) and load Kokoro, only if this device can run it in real
 * time. Tries WebAssembly (q8, ~90 MB) first, then WebGPU (fp32, ~330 MB);
 * if neither keeps up, Kokoro is switched off and English uses Piper. The
 * result is remembered in localStorage `mentor.voice.kokoroDevice`
 * ('wasm' | 'webgpu' | 'off'; set it to 'wasm'/'webgpu' to force one).
 */
export function ensureKokoro(): Promise<void> {
  if (loading) return loading;
  const load = async (device: Device) => {
    const res = await call({ type: 'load', dtype: device === 'webgpu' ? 'fp32' : 'q8', device }, (progress) =>
      setStatus(KOKORO_KEY, { state: 'downloading', progress: Math.min(0.99, progress) }),
    );
    if (!res.ok) throw new Error(res.error);
    kokoroDevice = res.device ?? device;
    setStatus(KOKORO_KEY, { state: 'loading', progress: 1 });
  };
  const restart = () => {
    worker?.terminate();
    worker = null;
  };
  loading = (async () => {
    const remembered = readStored<unknown>(DEVICE_KEY, null);
    if (remembered === 'off') throw new Error('Kokoro is too slow on this device');
    const hasGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    setStatus(KOKORO_KEY, { state: 'downloading', progress: 0 });
    if (remembered === 'wasm' || (remembered === 'webgpu' && hasGpu)) {
      await load(remembered);
      await call({ type: 'run', text: 'Hi.', voice: kokoroVoice(), speed: 1 }); // warm-up
    } else {
      // Real-time factor limits: a sentence must be ready before the previous one ends.
      let chosen: Device | 'off' = 'off';
      try {
        await load('wasm');
        if ((await benchmark()) < 0.8) chosen = 'wasm';
      } catch {
        // fall through to WebGPU
      }
      if (chosen === 'off' && hasGpu) {
        restart();
        try {
          await load('webgpu');
          if ((await benchmark()) < 0.8) chosen = 'webgpu';
        } catch {
          // no usable adapter
        }
      }
      writeStored(DEVICE_KEY, chosen);
      if (chosen === 'off') throw new Error('Kokoro is too slow on this device');
    }
    setStatus(KOKORO_KEY, { state: 'ready', progress: 1 });
  })();
  loading.catch((err: unknown) => {
    restart();
    setStatus(KOKORO_KEY, { state: 'error', progress: 0, error: err instanceof Error ? err.message : String(err) });
  });
  return loading;
}

/** Synthesize English text (one breath group) with Kokoro. */
export async function synthesizeKokoro(text: string, speed = 1): Promise<Pcm> {
  await ensureKokoro();
  const t0 = performance.now();
  const res = await call({ type: 'run', text, voice: kokoroVoice(), speed });
  if (!res.ok) throw new Error(res.error);
  return { samples: res.samples ?? new Float32Array(0), sampleRate: res.sampleRate ?? 24000, timing: { phonemize: 0, infer: Math.round(performance.now() - t0) } };
}
