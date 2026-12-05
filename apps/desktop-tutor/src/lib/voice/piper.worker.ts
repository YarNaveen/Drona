/// <reference lib="webworker" />
/**
 * Runs Piper's neural network off the main thread so the 3D classroom never
 * freezes while Drona thinks of how to say the next line. Several of these
 * run side by side to synthesize upcoming sentences in parallel.
 */
import * as ort from 'onnxruntime-web/wasm';

export type WorkerRequest =
  | { type: 'load'; id: number; key: string; model: ArrayBuffer }
  | { type: 'run'; id: number; key: string; ids: number[]; scales: [number, number, number]; sid?: number }
  | { type: 'release'; id: number; key: string };

export type WorkerResponse = { id: number; ok: true; samples?: Float32Array } | { id: number; ok: false; error: string };

ort.env.wasm.wasmPaths = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ort.env.versions.web}/dist/`;
// One thread per worker; parallelism comes from the worker pool (measured faster than wasm threads).
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

const sessions = new Map<string, Promise<ort.InferenceSession>>();
const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const msg = e.data;
  try {
    if (msg.type === 'load') {
      if (!sessions.has(msg.key)) {
        const p = ort.InferenceSession.create(new Uint8Array(msg.model), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
        sessions.set(msg.key, p);
        p.catch(() => sessions.delete(msg.key));
      }
      await sessions.get(msg.key);
      scope.postMessage({ id: msg.id, ok: true } satisfies WorkerResponse);
    } else if (msg.type === 'release') {
      const s = sessions.get(msg.key);
      sessions.delete(msg.key);
      await (await s)?.release();
      scope.postMessage({ id: msg.id, ok: true } satisfies WorkerResponse);
    } else {
      const session = await sessions.get(msg.key);
      if (!session) throw new Error(`voice ${msg.key} not loaded`);
      const n = msg.ids.length;
      const feeds: Record<string, ort.Tensor> = {
        input: new ort.Tensor('int64', BigInt64Array.from(msg.ids, BigInt), [1, n]),
        input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(n)]), [1]),
        scales: new ort.Tensor('float32', Float32Array.from(msg.scales), [3]),
      };
      if (msg.sid !== undefined) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([BigInt(msg.sid)]), [1]);
      const out = await session.run(feeds);
      const tensor = out.output ?? Object.values(out)[0]!;
      const samples = new Float32Array(tensor.data as Float32Array);
      scope.postMessage({ id: msg.id, ok: true, samples } satisfies WorkerResponse, [samples.buffer]);
    }
  } catch (err) {
    scope.postMessage({ id: msg.id, ok: false, error: err instanceof Error ? err.message : String(err) } satisfies WorkerResponse);
  }
};
