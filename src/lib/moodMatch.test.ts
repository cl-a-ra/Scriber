import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSED_QUOTES } from './closedQuotes';
import { adjustSearch, applySignal, detectMood, EMPTY_MOOD_PROFILE, parseMoodProfile, pickQuote, rankQuotes } from './moodMatch';
import { INTENTS, MOODS } from '../types/moodChat';

test('closed library: reviewed quotes, unique ids, every mood x intent covered', () => {
  assert.ok(CLOSED_QUOTES.length >= 380);
  assert.equal(new Set(CLOSED_QUOTES.map((q) => q.id)).size, CLOSED_QUOTES.length);
  assert.equal(new Set(CLOSED_QUOTES.map((q) => q.text)).size, CLOSED_QUOTES.length);
  for (const mood of MOODS) {
    const own = CLOSED_QUOTES.filter((q) => q.moods[0] === mood);
    assert.ok(own.length >= 24, mood);
    for (const intent of INTENTS) assert.ok(own.filter((q) => q.intent === intent).length >= 8, `${mood}/${intent}`);
  }
  assert.ok(CLOSED_QUOTES.every((q) => q.status === 'reviewed' && q.text.length > 10));
});

test('detectMood reads free text and returns null when unsure', () => {
  assert.equal(detectMood("I'm so overwhelmed with work"), 'overwhelmed');
  assert.equal(detectMood('He cheated and we broke up'), 'heartbroken');
  assert.equal(detectMood('I feel really alone tonight'), 'lonely');
  assert.equal(detectMood('purple elephants'), null);
});

test('rankQuotes puts the requested mood and intent first', () => {
  const [first] = rankQuotes(CLOSED_QUOTES, { mood: 'anxious', intent: 'push' });
  assert.equal(first.quote.moods[0], 'anxious');
  assert.equal(first.quote.intent, 'push');
});

test('seen quotes sink below unseen ones', () => {
  const all = rankQuotes(CLOSED_QUOTES, { mood: 'calm', intent: 'comfort' });
  const seen = all.slice(0, 5).map((r) => r.quote.id);
  const next = rankQuotes(CLOSED_QUOTES, { mood: 'calm', intent: 'comfort', seenIds: seen })[0];
  assert.ok(!seen.includes(next.quote.id));
  assert.equal(next.quote.moods[0], 'calm');
});

test('learning: saved quote rises, skipped quote falls', () => {
  const base = rankQuotes(CLOSED_QUOTES, { mood: 'lonely', intent: 'comfort' }).map((r) => r.quote.id);
  const last = base.filter((id) => id.startsWith('lonely') && CLOSED_QUOTES.find((q) => q.id === id)?.intent === 'comfort').at(-1)!;
  let profile = EMPTY_MOOD_PROFILE;
  for (let i = 0; i < 3; i++) profile = applySignal(profile, { quoteId: last, mood: 'lonely', intent: 'comfort', action: 'saved', at: 't' });
  assert.equal(rankQuotes(CLOSED_QUOTES, { mood: 'lonely', intent: 'comfort', profile })[0].quote.id, last);
  const skipped = base[0];
  for (let i = 0; i < 3; i++) profile = applySignal(profile, { quoteId: skipped, mood: 'lonely', intent: 'comfort', action: 'skipped', at: 't' });
  const after = rankQuotes(CLOSED_QUOTES, { mood: 'lonely', intent: 'comfort', profile }).map((r) => r.quote.id);
  assert.ok(after.indexOf(skipped) > base.indexOf(skipped));
});

test('applySignal is pure and weights saves above skips', () => {
  const next = applySignal(EMPTY_MOOD_PROFILE, { quoteId: 'calm-01', mood: 'calm', intent: 'comfort', action: 'saved', at: 'now' });
  assert.deepEqual(EMPTY_MOOD_PROFILE.moods, {});
  assert.equal(next.moods.calm, 1);
  assert.equal(next.quotes['calm-01'], 1);
  const skipped = applySignal(next, { quoteId: 'calm-02', mood: 'calm', intent: 'comfort', action: 'skipped', at: 'later' });
  assert.equal(skipped.moods.calm, 0.5);
  assert.equal(skipped.quotes['calm-02'], -1);
});

test('adjustSearch moves intent and length', () => {
  assert.deepEqual(adjustSearch({ intent: 'push' }, 'softer').intent, 'perspective');
  assert.equal(adjustSearch({ intent: 'comfort' }, 'stronger').intent, 'perspective');
  assert.equal(adjustSearch({ intent: 'comfort', length: 'long' }, 'shorter').length, 'medium');
  assert.equal(adjustSearch({ intent: 'comfort', length: 'short' }, 'shorter').length, 'short');
  assert.equal(adjustSearch({ intent: 'push' }, 'another').intent, 'push');
});

test('shorter really finds a shorter quote of the same mood', () => {
  const longQuote = CLOSED_QUOTES.find((q) => q.moods[0] === 'angry' && q.length === 'long')!;
  const next = adjustSearch({ intent: longQuote.intent, length: longQuote.length }, 'shorter');
  const pick = pickQuote(CLOSED_QUOTES, { mood: 'angry', intent: next.intent, length: next.length, seenIds: [longQuote.id] }, () => 0)!;
  assert.equal(pick.moods[0], 'angry');
  assert.equal(pick.length, 'medium');
});

test('pickQuote only chooses from the top of the ranking', () => {
  const ranked = rankQuotes(CLOSED_QUOTES, { mood: 'proud', intent: 'perspective' });
  for (const r of [0, 0.5, 0.99]) {
    const pick = pickQuote(CLOSED_QUOTES, { mood: 'proud', intent: 'perspective' }, () => r)!;
    assert.ok(ranked.slice(0, 4).some((x) => x.quote.id === pick.id));
  }
  assert.equal(pickQuote([], { mood: 'calm', intent: 'comfort' }), null);
});

test('parseMoodProfile discards junk', () => {
  const profile = parseMoodProfile({ moods: { calm: 2, bogus: 5, angry: 'x' }, intents: { push: 1, evil: 1 }, quotes: { 'calm-01': 1, '<script>': 9 }, updatedAt: 5 });
  assert.deepEqual(profile.moods, { calm: 2 });
  assert.deepEqual(profile.intents, { push: 1 });
  assert.deepEqual(profile.quotes, { 'calm-01': 1 });
  assert.equal(profile.updatedAt, '');
  assert.deepEqual(parseMoodProfile(null), EMPTY_MOOD_PROFILE);
});
