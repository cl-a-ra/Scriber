import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRISIS_MESSAGE, detectCrisis } from './safety';
import { composeQuote, composeWithTone, extractClause, extractTopic, flipPerson, MAX_ECHO_WORDS, wordCount } from './quoteComposer';
import { CLAUSE_OPENINGS, TOPIC_OPENINGS } from './composerTemplates';
import { CLOSED_QUOTES } from './closedQuotes';
import { INTENTS, MOODS } from '../types/moodChat';

const BOSS = 'My boss shouted at me in front of everyone and I smiled through it';
const seeded = (seed = 1) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

test('flipPerson swaps I/my/me and fixes the verb', () => {
  assert.equal(flipPerson('my boss shouted at me'), 'your boss shouted at you');
  assert.equal(flipPerson("I'm tired and I've had enough"), "you're tired and you've had enough");
  assert.equal(flipPerson('I am sure I was wrong about myself'), 'you are sure you were wrong about yourself');
  assert.equal(flipPerson('the bag is mine'), 'the bag is yours');
});

test('extractClause echoes a short clause in the second person', () => {
  assert.equal(extractClause(BOSS), 'your boss shouted at you in front of everyone');
  assert.equal(extractClause('I feel so tired'), 'you feel so tired');
  assert.equal(extractClause("I'm failing my exams. Nobody knows"), "you're failing your exams");
});

test('extractClause never echoes more than the word limit and skips unsafe text', () => {
  const long = 'my boss shouted at me in front of the whole office on Monday morning';
  const clause = extractClause(long);
  assert.ok(clause === null || wordCount(clause) <= MAX_ECHO_WORDS);
  assert.equal(extractClause('my boss is a fucking idiot'), null);
  assert.equal(extractClause('Brian said I failed at 5pm'), null);
  assert.equal(extractClause('my sister Faith left me alone in town'), null);
  assert.equal(extractClause('I want to kill myself'), null);
  assert.equal(extractClause('email me at a@b.com about it please'), null);
  assert.equal(extractClause('my grandmother died last week'), null);
});

test('extractTopic picks a safe key word and keeps "my" as "your"', () => {
  assert.equal(extractTopic('work work work, my boss'), 'work');
  assert.equal(extractTopic('ugh my exams'), 'your exams');
  assert.equal(extractTopic('Brian'), null);
  assert.equal(extractTopic('shit damn'), null);
  assert.equal(extractTopic('1234 5678'), null);
  assert.equal(extractTopic(''), null);
});

test('composeQuote: opening mirrors the words, closing comes from the library', () => {
  const result = composeQuote({ text: BOSS, mood: 'angry', intent: 'comfort' }, seeded());
  assert.ok(result);
  assert.equal(result.source, 'composed');
  assert.match(result.text, /boss shouted at you in front of everyone/i);
  assert.ok(!/\b(my|me)\b/i.test(result.text.split(/(?<=[.!?])\s/)[0]));
  const closing = CLOSED_QUOTES.find((q) => q.id === result.closedId);
  assert.ok(closing && result.text.endsWith(closing.text));
  assert.equal(closing.moods[0], 'angry');
});

test('composeQuote is deterministic with an injected random and varies with it', () => {
  const input = { text: BOSS, mood: 'angry' as const, intent: 'push' as const };
  assert.deepEqual(composeQuote(input, () => 0), composeQuote(input, () => 0));
  const seen = new Set<string>();
  for (let i = 0; i < 20; i += 1) seen.add(composeQuote(input, seeded(i + 3))?.text ?? '');
  assert.ok(seen.size > 3, 'different random values give different quotes');
});

test('every mood and intent composes 6-60 words with no broken slots, for clause and topic input', () => {
  for (const mood of MOODS) for (const intent of INTENTS) {
    for (const text of [BOSS, 'I feel so tired of everything lately', 'exams', 'ugh work']) {
      for (const length of [undefined, 'medium', 'short'] as const) {
        for (const r of [0, 0.4, 0.99]) {
          const result = composeQuote({ text, mood, intent, length }, () => r);
          assert.ok(result, `${mood}/${intent}/${text}`);
          const n = wordCount(result.text);
          assert.ok(n >= 6 && n <= 60, `${n} words: ${result.text}`);
          assert.ok(!/[{}]|undefined|null|\s{2}|\s[.,!?]/.test(result.text), result.text);
          assert.match(result.text, /^[A-Z]/);
          assert.match(result.text, /[.!?]$/);
        }
      }
    }
  }
});

test('templates: 6 clause openings per mood and intent, 3 topic openings per mood, slots present', () => {
  for (const mood of MOODS) {
    assert.equal(TOPIC_OPENINGS[mood].length, 3);
    for (const t of TOPIC_OPENINGS[mood]) assert.match(t, /\{[Tt]opic\}/);
    for (const intent of INTENTS) {
      assert.equal(CLAUSE_OPENINGS[mood][intent].length, 6, `${mood}/${intent}`);
      for (const t of CLAUSE_OPENINGS[mood][intent]) assert.match(t, /\{[Cc]lause\}/);
    }
  }
});

test('tones: softer/stronger move the intent, shorter shortens, another differs', () => {
  const base = { text: BOSS, mood: 'angry' as const, intent: 'perspective' as const };
  assert.equal(composeWithTone(base, 'softer', seeded())?.search.intent, 'comfort');
  assert.equal(composeWithTone(base, 'stronger', seeded())?.search.intent, 'push');
  assert.equal(composeWithTone(base, 'default', seeded())?.search.intent, 'perspective');
  const long = composeQuote({ ...base, length: undefined }, () => 0.99);
  const shorter = composeWithTone({ ...base, length: 'medium' }, 'shorter', () => 0.99);
  assert.equal(shorter?.search.length, 'short');
  assert.ok(shorter && long && wordCount(shorter.text) <= 30);
  const first = composeQuote(base, seeded(5));
  assert.ok(first?.openingId);
  const another = composeWithTone({ ...base, seenIds: [first.closedId], avoidOpenings: [first.openingId] }, 'another', seeded(5));
  assert.ok(another);
  assert.notEqual(another.openingId, first.openingId);
  assert.notEqual(another.closedId, first.closedId);
  assert.notEqual(another.text, first.text);
});

test('closing uses the learning profile', () => {
  const liked = CLOSED_QUOTES.find((q) => q.moods[0] === 'angry' && q.intent === 'comfort')!;
  const profile = { moods: {}, intents: {}, quotes: { [liked.id]: 3 }, updatedAt: '' };
  for (const r of [0, 0.3, 0.7, 0.99]) {
    const result = composeQuote({ text: BOSS, mood: 'angry', intent: 'comfort', profile }, () => r);
    assert.ok(result);
    assert.equal(CLOSED_QUOTES.find((q) => q.id === result.closedId)?.moods[0], 'angry');
  }
});

test('fallback: empty, junk, profane or sensitive text gives a plain closed quote', () => {
  for (const text of ['', '   ', '???', 'asdf', 'fuck', '12345', 'Brian']) {
    const result = composeQuote({ text, mood: 'lonely', intent: 'comfort' }, seeded());
    assert.ok(result, text);
    assert.equal(result.source, 'closed', text);
    assert.equal(result.text, CLOSED_QUOTES.find((q) => q.id === result.closedId)?.text);
    assert.ok(wordCount(result.text) >= 6);
  }
});

test('never echoes more than the limit of the user words', () => {
  const text = 'my boss shouted at me in front of everyone and then my whole team laughed at me while I smiled through it and went home';
  const result = composeQuote({ text, mood: 'overwhelmed', intent: 'comfort' }, seeded());
  assert.ok(result);
  assert.ok(!result.echoed || wordCount(result.echoed) <= MAX_ECHO_WORDS);
  assert.ok(!result.text.toLowerCase().includes('team laughed'));
});

test('self-harm words give a caring message, not a quote', () => {
  for (const text of ['I want to kill myself', "I don't want to live anymore", 'I want to end my life', 'thinking about suicide', 'I keep wanting to hurt myself', 'better off dead', 'I DONT WANT TO BE HERE']) {
    assert.ok(detectCrisis(text), text);
    for (const mood of MOODS) {
      const result = composeQuote({ text: `${text} and my boss shouted at me`, mood, intent: 'push' }, seeded());
      assert.ok(result);
      assert.equal(result.source, 'care');
      assert.equal(result.text, CRISIS_MESSAGE);
      assert.equal(result.closedId, '');
      assert.equal(result.openingId, undefined);
    }
  }
  assert.match(CRISIS_MESSAGE, /someone you trust/);
  assert.ok(!/\d{3}/.test(CRISIS_MESSAGE), 'no phone numbers');
  for (const text of ['I killed it at work today', 'my mum will kill me', 'my phone died', BOSS]) assert.ok(!detectCrisis(text), text);
});
