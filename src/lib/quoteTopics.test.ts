import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { CLOSED_QUOTES } from './closedQuotes';
import { QUOTE_TOPICS } from './closedQuoteTopics';
import { detectMood, EMPTY_MOOD_PROFILE, pickQuote, rankQuotes, scoreQuote } from './moodMatch';
import { detectTopics, isTopic, TOPICS, type Topic } from './quoteTopics';
import { detectCrisis } from './safety';
import { INTENTS, MOODS, type Mood } from '../types/moodChat';

test('detectTopics reads everyday words, case-insensitively', () => {
  assert.deepEqual(detectTopics('I have an INTERVIEW tomorrow').slice(0, 1), ['bigday']);
  assert.ok(detectTopics('my cousin took credit for my work').includes('fairness'));
  assert.ok(detectTopics('my cousin took credit for my work').includes('work'));
  const goats = detectTopics('my mother sold her goats for my school fees');
  for (const topic of ['family', 'school', 'money'] as Topic[]) assert.ok(goats.includes(topic), topic);
  assert.ok(detectTopics('Mum and Auntie called about rent').includes('family'));
  assert.ok(detectTopics('boda man overcharged me, I am broke').includes('money'));
  assert.ok(detectTopics('my boyfriend and I broke up').includes('romance'));
});

test('detectTopics returns nothing for empty or unrelated text and caps the result', () => {
  assert.deepEqual(detectTopics(''), []);
  assert.deepEqual(detectTopics('   '), []);
  assert.deepEqual(detectTopics('zzz qqq'), []);
  assert.ok(detectTopics('boss rent mum boyfriend friend exam interview', 3).length <= 3);
  assert.ok(detectTopics('boss rent mum boyfriend friend exam interview').every(isTopic));
});

test('short words only match whole words (no "ex" inside "exam", no "son" inside "reason")', () => {
  assert.ok(!detectTopics('for no reason').includes('family'));
  assert.ok(!detectTopics('this is dumb').includes('romance'));
});

test('every quote id and text is unchanged by topic tagging', () => {
  assert.equal(CLOSED_QUOTES.length, 440);
  const digest = createHash('sha256').update(CLOSED_QUOTES.map((q) => `${q.id}|${q.text}|${q.moods.join('+')}|${q.intent}|${q.status}`).join('\n')).digest('hex');
  assert.equal(digest, '66d0dbbf47c6c6173c165f0b4dcf2ce68c2a92d779d6e1b946f9b71c0aff2423');
  assert.ok(CLOSED_QUOTES.every((q) => q.status === 'reviewed'));
});

test('topic tags are valid: known ids, 1-3 real topics each', () => {
  const ids = new Set(CLOSED_QUOTES.map((q) => q.id));
  for (const id of Object.keys(QUOTE_TOPICS)) assert.ok(ids.has(id), `unknown id ${id}`);
  for (const quote of CLOSED_QUOTES) {
    if (!quote.topics) continue;
    assert.ok(quote.topics.length >= 1 && quote.topics.length <= 3, quote.id);
    assert.ok(quote.topics.every(isTopic), quote.id);
    assert.equal(new Set(quote.topics).size, quote.topics.length, quote.id);
  }
});

test('topic coverage report: quotes per topic and per mood', () => {
  const rows: string[] = ['topic        total  ' + MOODS.map((m) => m.slice(0, 5).padEnd(5)).join(' ')];
  for (const topic of TOPICS) {
    const withTopic = CLOSED_QUOTES.filter((q) => q.topics?.includes(topic));
    const perMood = MOODS.map((mood) => String(withTopic.filter((q) => q.moods[0] === mood).length).padEnd(5));
    rows.push(`${topic.padEnd(12)} ${String(withTopic.length).padEnd(6)} ${perMood.join(' ')}`);
    assert.ok(withTopic.length >= 5, `${topic} is thin (${withTopic.length})`);
  }
  const tagged = CLOSED_QUOTES.filter((q) => q.topics?.length).length;
  rows.push(`tagged ${tagged} / ${CLOSED_QUOTES.length}; generic ${CLOSED_QUOTES.length - tagged}`);
  console.log(rows.join('\n'));
});

const pick = (text: string, mood: Mood, intent: (typeof INTENTS)[number]) =>
  pickQuote(CLOSED_QUOTES, { mood, intent, topics: detectTopics(text) }, () => 0)!;

test('example sentences surface a quote with the right topic', () => {
  for (const intent of INTENTS) {
    const interview = pick('interview tomorrow', 'anxious', intent);
    assert.ok(interview.topics?.includes('bigday'), `${intent}: ${interview.id}`);
  }
  assert.ok(pick('my cousin took credit for my work', 'angry', 'comfort').topics?.some((t) => t === 'fairness' || t === 'work'));
  assert.ok(pick('my cousin took credit for my work', 'angry', 'push').topics?.some((t) => t === 'fairness' || t === 'work'));
  const family = pick('my mother sold her goats for my school fees', 'grateful', 'perspective');
  assert.ok(family.topics?.some((t) => t === 'family' || t === 'school' || t === 'money'), family.id);
  assert.ok(pick('my mother sold her goats for my school fees', 'grateful', 'comfort').topics?.includes('family'));
});

test('mood still dominates: topics never lift an off-mood or secondary-mood quote over an on-mood one', () => {
  const topics = ['bigday', 'work', 'school', 'money', 'family'] as Topic[];
  for (const mood of MOODS) {
    for (const intent of INTENTS) {
      const ranked = rankQuotes(CLOSED_QUOTES, { mood, intent, topics });
      const firstOff = ranked.findIndex((r) => !r.quote.moods.includes(mood));
      const lastOn = ranked.map((r) => r.quote.moods.includes(mood)).lastIndexOf(true);
      assert.ok(firstOff === -1 || lastOn < firstOff, `${mood}/${intent}`);
      assert.ok(ranked[0].quote.moods[0] === mood, `${mood}/${intent} leads with a primary-mood quote`);
    }
  }
});

test('topic bonus is bounded and only applies to matching tagged quotes', () => {
  const tagged = CLOSED_QUOTES.find((q) => q.topics && q.topics.length >= 2)!;
  const base = { mood: tagged.moods[0], intent: tagged.intent };
  const plain = scoreQuote(tagged, base);
  const boosted = scoreQuote(tagged, { ...base, topics: [...tagged.topics!] });
  assert.ok(boosted - plain > 0 && boosted - plain <= 24);
  assert.equal(scoreQuote(tagged, { ...base, topics: [] }), plain);
  const generic = CLOSED_QUOTES.find((q) => !q.topics)!;
  assert.equal(scoreQuote(generic, { mood: generic.moods[0], intent: generic.intent, topics: ['work'] }), scoreQuote(generic, { mood: generic.moods[0], intent: generic.intent }));
});

test('text with no topic behaves exactly as before', () => {
  assert.deepEqual(detectTopics('zzz'), []);
  for (const mood of MOODS) {
    for (const intent of INTENTS) {
      const without = rankQuotes(CLOSED_QUOTES, { mood, intent, profile: EMPTY_MOOD_PROFILE }).map((r) => r.quote.id);
      const withEmpty = rankQuotes(CLOSED_QUOTES, { mood, intent, profile: EMPTY_MOOD_PROFILE, topics: detectTopics('zzz') }).map((r) => r.quote.id);
      assert.deepEqual(withEmpty, without);
    }
  }
});

test('seen quotes are still demoted and variety is kept with topics', () => {
  const topics = detectTopics('interview tomorrow');
  const first = pickQuote(CLOSED_QUOTES, { mood: 'anxious', intent: 'push', topics }, () => 0)!;
  const next = pickQuote(CLOSED_QUOTES, { mood: 'anxious', intent: 'push', topics, seenIds: [first.id] }, () => 0)!;
  assert.notEqual(next.id, first.id);
  const seen = new Set<string>();
  for (const r of [0, 0.3, 0.6, 0.99]) seen.add(pickQuote(CLOSED_QUOTES, { mood: 'anxious', intent: 'push', topics }, () => r)!.id);
  assert.ok(seen.size >= 2, 'pool gives variety');
});

test('crisis words are still caught by the unchanged safety check before any quote is chosen', () => {
  assert.equal(detectCrisis('I want to end my life'), true);
  assert.equal(detectCrisis('interview tomorrow'), false);
  assert.equal(detectMood('interview tomorrow'), null);
});
