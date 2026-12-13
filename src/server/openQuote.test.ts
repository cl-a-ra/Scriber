import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createApiApp } from './app';
import { createAIService } from './geminiService';
import { parseOpenQuoteRequest } from '../lib/aiContracts';

async function withApi(run: (base: string) => Promise<void>, ai = createAIService(), generationLimit = 100) {
  const server = createApiApp({ ai, generationLimit }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api`); }
  finally { await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve())); }
}
const post = (base: string, body: unknown) => fetch(`${base}/open-quote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

test('open quote requests validate text, mood, intent and tone', () => {
  assert.equal(parseOpenQuoteRequest({ text: ' my boss shouted ', mood: 'angry', intent: 'push' }).text, 'my boss shouted');
  for (const body of [null, {}, { text: ' ' }, { text: 'x'.repeat(601) }, { text: 'a', mood: 'bored' }, { text: 'a', intent: 'rant' }, { text: 'a', tone: 'loud' }, { text: 'a', extra: 1 }]) {
    assert.throws(() => parseOpenQuoteRequest(body));
  }
});

test('open quote API forwards exact words and returns the generated text', async () => {
  let seen: unknown;
  const ai = createAIService(async (_system, input) => { seen = input; return { text: 'Your smile at that meeting was armour, not weakness. You can set it down now and breathe.' }; });
  await withApi(async (base) => {
    const response = await post(base, { text: 'my boss shouted at me', mood: 'angry', intent: 'comfort', tone: 'softer' });
    assert.equal(response.status, 200);
    assert.match((await response.json()).text, /armour/);
    assert.deepEqual(seen, { text: 'my boss shouted at me', mood: 'angry', intent: 'comfort', tone: 'softer' });
  }, ai);
});

test('open quote fails gracefully: 503 when unconfigured, 502 for bad output, 400 for bad input', async () => {
  const previous = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await withApi(async (base) => {
      const response = await post(base, { text: 'hello' });
      assert.equal(response.status, 503);
      assert.equal((await response.json()).code, 'AI_NOT_CONFIGURED');
    });
  } finally {
    if (previous !== undefined) process.env.GEMINI_API_KEY = previous;
  }
  await withApi(async (base) => {
    assert.equal((await post(base, { text: 'hello' })).status, 502);
    assert.equal((await post(base, { text: '' })).status, 400);
  }, createAIService(async () => ({ text: 'too short' })));
});

test('open quote endpoint is rate limited', async () => {
  const ai = createAIService(async () => ({ text: 'Rest is not a reward you earn, it is part of the work you are doing today.' }));
  await withApi(async (base) => {
    assert.equal((await post(base, { text: 'a' })).status, 200);
    assert.equal((await post(base, { text: 'a' })).status, 200);
    const limited = await post(base, { text: 'a' });
    assert.equal(limited.status, 429);
    assert.equal((await limited.json()).code, 'RATE_LIMITED');
  }, ai, 2);
});

test('open quote endpoint never sends self-harm words to the model', async () => {
  let called = false;
  const ai = createAIService(async () => { called = true; return { text: 'Rest is not a reward you earn, it is part of the work you are doing today.' }; });
  await withApi(async (base) => {
    const response = await post(base, { text: 'I want to kill myself', mood: 'lonely' });
    assert.equal(response.status, 200);
    assert.match((await response.json()).text, /someone you trust/);
    assert.equal(called, false);
  }, ai);
});
