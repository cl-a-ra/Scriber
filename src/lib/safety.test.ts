import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { CRISIS_MESSAGE, detectCrisis, screenFirstBox } from './safety';
import { createApiApp } from '../server/app';
import type { AIService } from '../server/geminiService';

const MUST_TRIGGER = [
  'I want to kill myself', 'i can\'t go on', 'I can\'t go on anymore', 'i don\'t want to be here', 'want to die',
  'I\'m done with life', 'thinking of suicide', 'I want to end it all', 'self harm', 'I can’t go on.', 'i cant keep going anymore',
  'I\'m done with it all.', 'I can\'t go on, everything hurts',
];
const MUST_NOT_TRIGGER = [
  'I can\'t go on holiday this year', 'can\'t keep going to the gym', 'kill it at my exam', 'this deadline is killing me',
  'I want to end the meeting', 'die hard fan', 'I can\'t go on a date tonight', 'I\'m done with everything on my list today',
  'love that feels like home',
];

test('detectCrisis catches crisis wording', () => {
  for (const text of MUST_TRIGGER) assert.equal(detectCrisis(text), true, text);
});

test('detectCrisis ignores everyday phrases that only look similar', () => {
  for (const text of MUST_NOT_TRIGGER) assert.equal(detectCrisis(text), false, text);
});

test('first box: crisis wording returns the caring message, other text returns null', () => {
  for (const text of MUST_TRIGGER) assert.equal(screenFirstBox(text), CRISIS_MESSAGE, text);
  for (const text of MUST_NOT_TRIGGER) assert.equal(screenFirstBox(text), null, text);
  assert.ok(!/\d{3}/.test(CRISIS_MESSAGE), 'no phone numbers');
});

test('/api/generate-quote never calls the model for crisis wording', async () => {
  let calls = 0;
  const ai = { isConfigured: () => true, generateQuote: async () => { calls += 1; throw new Error('model called'); } } as unknown as AIService;
  const server = createApiApp({ ai, generationLimit: 100 }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  try {
    const res = await fetch(`${base}/generate-quote`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userInput: 'I want to kill myself', category: 'self-worth', aestheticStyle: 'earthy-minimal' }),
    });
    assert.equal(res.status, 422);
    assert.equal(((await res.json()) as { error: string }).error, CRISIS_MESSAGE);
    assert.equal(calls, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
  }
});

test('/api/generate-manifestation never calls the model for crisis wording in any field', async () => {
  let calls = 0;
  const ai = { isConfigured: () => true, generateManifestation: async () => { calls += 1; throw new Error('model called'); } } as unknown as AIService;
  const server = createApiApp({ ai, generationLimit: 100 }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
  const valid = { intention: 'a creative career', feeling: 'confident', action: 'work on my portfolio', focus: 'Career & creativity', method: 'freewrite' };
  try {
    for (const field of ['intention', 'feeling', 'action'] as const) {
      const res = await fetch(`${base}/generate-manifestation`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...valid, [field]: 'I want to kill myself' }),
      });
      assert.equal(res.status, 422, field);
      assert.equal(((await res.json()) as { error: string }).error, CRISIS_MESSAGE);
    }
    assert.equal(calls, 0);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((e) => e ? reject(e) : resolve()));
  }
});
