import { env, pipeline } from '@huggingface/transformers';

// Runs the model off the main thread so the page stays responsive while it loads and writes.
// Started only after the person opts in (see localLlm.ts). Cancelling or timing out is done by
// the main thread terminating this worker.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };
export type WorkerRequest =
  | { type: 'load'; repo: string; dtype: { webgpu: string; wasm: string } }
  | { type: 'generate'; id: number; messages: ChatMessage[]; options: { maxNewTokens: number; temperature: number } }
  | { type: 'remove' };
export type WorkerResponse =
  | { type: 'progress'; file: string; loaded: number; total: number }
  | { type: 'loaded'; cacheKey: string; device: 'webgpu' | 'wasm' }
  | { type: 'load-error'; message: string }
  | { type: 'result'; id: number; text: string }
  | { type: 'gen-error'; id: number; message: string }
  | { type: 'removed' };

type Pipe = ((messages: ChatMessage[], options: Record<string, unknown>) => Promise<Array<{ generated_text: Array<{ content: string }> | string }>>) & { dispose?: () => Promise<void> };

const scope = self as unknown as { postMessage(message: WorkerResponse): void; onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null };
let loaded: Pipe | null = null;

async function pickDevice(): Promise<'webgpu' | 'wasm'> {
  try {
    const gpu = (self.navigator as Navigator & { gpu?: { requestAdapter: () => Promise<{ features: Set<string> } | null> } }).gpu;
    const adapter = gpu ? await gpu.requestAdapter() : null;
    if (adapter?.features.has('shader-f16')) return 'webgpu'; // the q4f16 build needs half-precision shaders
  } catch { /* use WASM */ }
  return 'wasm';
}

async function load(repo: string, dtype: { webgpu: string; wasm: string }) {
  const progress_callback = (info: { status?: string; file?: string; loaded?: number; total?: number }) => {
    if (info.status === 'progress' && info.file && info.total) scope.postMessage({ type: 'progress', file: info.file, loaded: info.loaded ?? 0, total: info.total });
  };
  const attempt = (device: 'webgpu' | 'wasm') => pipeline('text-generation', repo, { device, dtype: dtype[device], progress_callback } as never) as unknown as Promise<Pipe>;
  let device = await pickDevice();
  try {
    loaded = await attempt(device);
  } catch (error) {
    if (device !== 'webgpu') throw error;
    device = 'wasm'; // WebGPU can fail on odd drivers
    loaded = await attempt(device);
  }
  scope.postMessage({ type: 'loaded', cacheKey: (env as { cacheKey?: string }).cacheKey ?? 'transformers-cache', device });
}

scope.onmessage = (event) => {
  const request = event.data;
  if (request.type === 'load') {
    load(request.repo, request.dtype).catch((error: unknown) => scope.postMessage({ type: 'load-error', message: error instanceof Error ? error.message : String(error) }));
  } else if (request.type === 'generate') {
    const { id, messages, options } = request;
    if (!loaded) { scope.postMessage({ type: 'gen-error', id, message: 'model not ready' }); return; }
    loaded(messages, { max_new_tokens: options.maxNewTokens, temperature: options.temperature, do_sample: true, top_p: 0.9, repetition_penalty: 1.15 })
      .then((output) => {
        const generated = output[0]?.generated_text;
        scope.postMessage({ type: 'result', id, text: typeof generated === 'string' ? generated : generated?.[generated.length - 1]?.content ?? '' });
      })
      .catch((error: unknown) => scope.postMessage({ type: 'gen-error', id, message: error instanceof Error ? error.message : String(error) }));
  } else if (request.type === 'remove') {
    const current = loaded;
    loaded = null;
    Promise.resolve(current?.dispose?.()).catch(() => undefined).then(() => scope.postMessage({ type: 'removed' }));
  }
};
