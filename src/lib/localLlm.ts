import {
  aggregateProgress, checkSupport, llmReducer, LOCAL_MODEL_DTYPE, LOCAL_MODEL_REPO, GENERATION_TIMEOUT_MS,
  type ChatMessage, type GenerateOptions, type LlmEvent, type LlmState,
} from './localLlmPrompt';
import type { WorkerRequest, WorkerResponse } from './localLlm.worker';

// Browser side of "use my own model". The model runs in a Web Worker (localLlm.worker.ts), which
// is only started after the person agrees to the download, so the page never freezes and the main
// bundle stays small. Files come from the public Hugging Face hub once and are kept in the
// browser's Cache API; after that it runs offline. Cancel and the 30 s cap both work by
// terminating the worker.

/**
 * Master switch for the "use my own model" feature. While false, MoodChat shows no model button,
 * consent or remove UI and never starts the worker. Set to true ONLY after the trained model
 * passes `MODEL_REPO=<repo> npx tsx scripts/eval-local-llm.ts` (see docs/own-model-finetune.md).
 */
export const LOCAL_MODEL_ENABLED: boolean = false;

let state: LlmState = { kind: 'idle' };
let installed = false;
let worker: Worker | null = null;
let workerReady = false;
let cacheKey = 'transformers-cache';
let loading: Promise<void> | null = null;
let pendingReject: ((error: Error) => void) | null = null;
const listeners = new Set<() => void>();

const send = (event: LlmEvent) => {
  const next = llmReducer(state, event);
  if (next === state) return;
  state = next;
  listeners.forEach((listener) => listener());
};

export const getLlmState = () => state;
/** True when the model files are already on this device (no download needed). */
export const isModelInstalled = () => installed;
export const subscribeLlm = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };

const post = (message: WorkerRequest) => worker?.postMessage(message);
function stopWorker() {
  pendingReject?.(new Error('stopped'));
  pendingReject = null;
  worker?.terminate();
  worker = null;
  workerReady = false;
}

/** Call once on mount: checks device support and whether the files are already cached. */
export async function initLocalLlm(): Promise<void> {
  const reason = checkSupport({
    hasWasm: typeof WebAssembly !== 'undefined',
    hasCacheApi: typeof caches !== 'undefined',
    secureContext: typeof window !== 'undefined' && window.isSecureContext,
    deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
  });
  if (reason || typeof Worker === 'undefined') { send({ type: 'UNSUPPORTED', reason: reason ?? 'This browser cannot run a model on the device.' }); return; }
  try {
    const cache = await caches.open(cacheKey);
    installed = (await cache.keys()).some((request) => request.url.includes(LOCAL_MODEL_REPO) && request.url.endsWith('.onnx'));
  } catch { installed = false; }
  listeners.forEach((listener) => listener());
}

/** Ask for consent (first time). Starting without consent is only for already-installed models. */
export const offerDownload = () => send({ type: 'OFFER' });
export const declineDownload = () => send({ type: 'DECLINE' });

/** Start a worker and load the model in it, reporting progress. Resolves once loaded; rejects on failure or stop. */
function loadInWorker(onProgress?: (percent: number) => void): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    stopWorker();
    const created = new Worker(new URL('./localLlm.worker.ts', import.meta.url), { type: 'module' });
    worker = created;
    pendingReject = reject;
    const files: Record<string, { loaded: number; total: number }> = {};
    created.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if (message.type === 'progress') {
        files[message.file] = { loaded: message.loaded, total: message.total };
        onProgress?.(aggregateProgress(files));
      } else if (message.type === 'loaded') {
        cacheKey = message.cacheKey;
        workerReady = true;
        pendingReject = null;
        resolve();
      } else if (message.type === 'load-error') {
        stopWorker();
        reject(new Error(message.message));
      }
    };
    created.onerror = () => { if (worker === created) stopWorker(); reject(new Error('worker failed')); };
    post({ type: 'load', repo: LOCAL_MODEL_REPO, dtype: LOCAL_MODEL_DTYPE });
  });
}

export function cancelDownload() {
  stopWorker(); // ends the download at once; the pending load promise is ignored below
  loading = null;
  send({ type: 'CANCEL' });
}

/** Download (first time) or load from cache, then mark ready. Safe to call twice. */
export function startLocalModel(): Promise<void> {
  if (workerReady) { send({ type: 'START' }); send({ type: 'LOADED' }); return Promise.resolve(); }
  if (loading) return loading;
  send({ type: 'START' });
  const mine: Promise<void> = loadInWorker((percent) => { if (loading === mine) send({ type: 'PROGRESS', percent }); })
    .then(() => {
      if (loading !== mine) return; // cancelled meanwhile
      installed = true;
      send({ type: 'LOADED' });
    })
    .catch(() => {
      if (loading !== mine) return;
      send({ type: 'FAIL', message: 'The model could not be downloaded. Check your connection and try again.' });
    })
    .finally(() => { if (loading === mine) loading = null; });
  loading = mine;
  return mine;
}

/** Remove the model from this device: stop the worker and delete its cached files. */
export async function removeLocalModel(): Promise<void> {
  if (worker && workerReady) {
    const current = worker;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 2000);
      current.onmessage = (event: MessageEvent<WorkerResponse>) => { if (event.data.type === 'removed') { clearTimeout(timer); resolve(); } };
      post({ type: 'remove' });
    });
  }
  stopWorker();
  loading = null;
  try {
    const cache = await caches.open(cacheKey);
    for (const request of await cache.keys()) if (request.url.includes(LOCAL_MODEL_REPO)) await cache.delete(request);
  } catch { /* no cache to clear */ }
  installed = false;
  send({ type: 'REMOVE' });
}

let nextId = 1;

/** Generate text in the worker. Rejects when not ready, and after the time cap (the worker is stopped, then reloaded from cache next time). */
export async function generateLocal(messages: ChatMessage[], options: GenerateOptions): Promise<string> {
  if (!workerReady) {
    if (!installed && state.kind !== 'ready') throw new Error('model not ready');
    await loadInWorker(); // came back after a timeout: reload from the browser cache
  }
  const target = worker;
  if (!target) throw new Error('model not ready');
  const id = nextId++;
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => { if (worker === target) stopWorker(); reject(new Error('timed out')); }, GENERATION_TIMEOUT_MS);
    target.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const message = event.data;
      if ((message.type === 'result' || message.type === 'gen-error') && message.id === id) {
        clearTimeout(timer);
        if (message.type === 'result') resolve(message.text); else reject(new Error(message.message));
      }
    };
    target.postMessage({ type: 'generate', id, messages, options } satisfies WorkerRequest);
  });
}
