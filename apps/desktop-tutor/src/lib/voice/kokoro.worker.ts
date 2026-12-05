/// <reference lib="webworker" />
/**
 * Kokoro-82M (https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX), a
 * very natural English TTS model, running off the main thread. Model files
 * are cached by transformers.js in Cache Storage, so they download once.
 */
import { KokoroTTS } from 'kokoro-js';

export type KokoroRequest =
  | { type: 'load'; id: number; dtype: 'fp32' | 'fp16' | 'q8' | 'q4' | 'q4f16'; device: 'wasm' | 'webgpu' }
  | { type: 'run'; id: number; text: string; voice: string; speed: number };

export type KokoroResponse =
  | { id: number; type: 'progress'; progress: number }
  | { id: number; type: 'done'; ok: true; samples?: Float32Array; sampleRate?: number; device?: string }
  | { id: number; type: 'done'; ok: false; error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
let tts: Promise<KokoroTTS> | null = null;
let device = '';
let queue: Promise<unknown> = Promise.resolve();

scope.onmessage = async (e: MessageEvent<KokoroRequest>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      if (!tts) {
        const files = new Map<string, { loaded: number; total: number }>();
        device = msg.device;
        tts = KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
          dtype: msg.dtype,
          device: msg.device,
          progress_callback: (p) => {
            if (p.status !== 'progress') return;
            files.set(p.file, { loaded: p.loaded, total: p.total });
            let loaded = 0;
            let total = 0;
            for (const f of files.values()) {
              loaded += f.loaded;
              total += f.total;
            }
            if (total) scope.postMessage({ id: msg.id, type: 'progress', progress: loaded / total } satisfies KokoroResponse);
          },
        });
        tts.catch(() => (tts = null));
      }
      await tts;
      scope.postMessage({ id: msg.id, type: 'done', ok: true, device } satisfies KokoroResponse);
    } else {
      if (!tts) throw new Error('kokoro not loaded');
      const model = await tts;
      // One sentence at a time on the model.
      const job = queue.then(() => model.generate(msg.text, { voice: msg.voice as 'am_michael', speed: msg.speed }));
      queue = job.catch(() => {});
      const audio = await job;
      const samples = new Float32Array(audio.audio);
      scope.postMessage({ id: msg.id, type: 'done', ok: true, samples, sampleRate: audio.sampling_rate } satisfies KokoroResponse, [samples.buffer]);
    }
  } catch (err) {
    scope.postMessage({ id: msg.id, type: 'done', ok: false, error: err instanceof Error ? err.message : String(err) } satisfies KokoroResponse);
  }
};
