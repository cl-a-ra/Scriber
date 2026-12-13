import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSED_QUOTES } from './closedQuotes';
import { ADJUSTMENTS, buildExamples, datasetStats, estimateTokens, hashId, moodPrompt, reviewedOnly, splitExamples, splitOf, toJsonl } from './finetuneExport';
import { FINETUNE_SITUATIONS } from './finetuneSituations';
import { detectCrisis } from './safety';
import { MOODS } from '../types/moodChat';

const words = (text: string) => text.trim().split(/\s+/).length;
const byId = new Map(CLOSED_QUOTES.map((quote) => [quote.id, quote]));

test('hashId and splitOf are deterministic and split roughly 90/10', () => {
  assert.equal(hashId('calm-01'), hashId('calm-01'));
  assert.notEqual(hashId('calm-01'), hashId('calm-02'));
  assert.equal(splitOf('calm-01'), splitOf('calm-01'));
  const val = CLOSED_QUOTES.filter((quote) => splitOf(quote.id) === 'val').length;
  assert.ok(val >= CLOSED_QUOTES.length * 0.05 && val <= CLOSED_QUOTES.length * 0.18, `val share ${val}/${CLOSED_QUOTES.length}`);
});

test('every mood has at least 15 distinct, short, safe, name-free situations', () => {
  for (const mood of MOODS) {
    const list = FINETUNE_SITUATIONS[mood];
    assert.ok(list.length >= 15, `${mood} has ${list.length}`);
    assert.equal(new Set(list).size, list.length, `${mood} repeats a situation`);
    for (const situation of list) {
      assert.ok(words(situation) >= 3 && words(situation) <= 20 && situation.endsWith('.'), situation);
      assert.ok(!detectCrisis(situation), `crisis wording in: ${situation}`);
    }
  }
});

test('adjustment pairs are hand-checked siblings of the same mood', () => {
  for (const { tone, from, to } of ADJUSTMENTS) {
    const a = byId.get(from);
    const b = byId.get(to);
    assert.ok(a && b, `${from} -> ${to} exists`);
    assert.equal(a.moods[0], b.moods[0], `${from} -> ${to} same mood`);
    if (tone === 'softer') assert.ok(a.intent === 'push' && b.intent === 'comfort', `${from} -> ${to}`);
    if (tone === 'stronger') assert.ok(a.intent === 'comfort' && b.intent === 'push', `${from} -> ${to}`);
    if (tone === 'shorter') {
      assert.equal(a.intent, b.intent, `${from} -> ${to}`);
      assert.ok(words(b.text) + 3 <= words(a.text), `${from} -> ${to} is not clearly shorter`);
    }
  }
});

test('examples are well-formed chat messages and only use reviewed quotes', () => {
  const examples = buildExamples(CLOSED_QUOTES);
  assert.ok(examples.length >= CLOSED_QUOTES.length + MOODS.length * 15 * 3);
  const kinds = new Set(examples.map((item) => item.kind));
  for (const kind of ['mood', 'situation', 'softer', 'stronger', 'shorter']) assert.ok(kinds.has(kind as never), kind);
  const pairs = new Set<string>();
  for (const { example } of examples) {
    assert.deepEqual(example.messages.map((message) => message.role), ['system', 'user', 'assistant']);
    assert.ok(example.messages.every((message) => message.content.trim().length > 0));
    const answer = example.messages[2].content;
    assert.ok(CLOSED_QUOTES.some((quote) => quote.text === answer), 'assistant text is a reviewed quote');
    const pair = `${example.messages[1].content}\n=>${answer}`;
    assert.ok(!pairs.has(pair), 'duplicate example');
    pairs.add(pair);
  }
  const drafts = CLOSED_QUOTES.map((quote, i) => (quote.id === 'calm-02' ? { ...quote, status: 'draft' as const } : quote));
  assert.equal(reviewedOnly(drafts).length, CLOSED_QUOTES.length - 1);
  assert.ok(buildExamples(drafts).every((item) => item.example.messages[2].content !== byId.get('calm-02')!.text));
});

test('the same quote never lands in both train and val, and the split is 90/10-ish', () => {
  const { train, val } = splitExamples(buildExamples(CLOSED_QUOTES));
  const trainKeys = new Set(train.map((item) => item.key));
  for (const item of val) assert.ok(!trainKeys.has(item.key), `${item.key} leaks`);
  const share = val.length / (train.length + val.length);
  assert.ok(share > 0.04 && share < 0.2, `val share ${share}`);
  assert.equal(toJsonl([]), '');
  for (const line of toJsonl(val).trim().split('\n')) assert.ok(Array.isArray(JSON.parse(line).messages));
});

test('mood prompts name the mood and intent; situation prompts keep the user words', () => {
  const quote = byId.get('calm-01')!;
  const prompt = moodPrompt(quote);
  assert.ok(prompt.includes('calm') && (prompt.includes('comfort') || prompt.includes('comforting')));
  const situations = buildExamples(CLOSED_QUOTES).filter((item) => item.kind === 'situation');
  assert.ok(situations.every((item) => FINETUNE_SITUATIONS[item.mood].some((s) => item.example.messages[1].content.includes(s))));
});

test('datasetStats counts examples and estimates tokens', () => {
  const stats = datasetStats(buildExamples(CLOSED_QUOTES));
  assert.equal(Object.values(stats.byMood).reduce((a, b) => a + b, 0), stats.examples);
  assert.equal(Object.values(stats.byIntent).reduce((a, b) => a + b, 0), stats.examples);
  assert.ok(stats.tokens.average > 20 && stats.tokens.max >= stats.tokens.average);
  assert.equal(estimateTokens({ messages: [{ role: 'user', content: 'abcdefgh' }] }), 3);
});
