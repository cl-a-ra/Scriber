import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLOSED_QUOTES, lengthOf } from './closedQuotes';
import { INTENTS, MOODS } from '../types/moodChat';

const words = (text: string) => text.trim().split(/\s+/).length;
const norm = (text: string) => text.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Fragments of well-known quotes, proverbs and stock phrases. The library must stay original.
const FAMOUS_FRAGMENTS = [
  'this too shall pass', 'not given more than you could', 'more than you can handle', 'everything happens for a reason',
  'time heals', 'one step at a time', 'you are enough', 'the best is yet to come', 'silver lining', 'after the rain',
  'after every storm', 'storms do not last', 'what does not kill you', 'fall seven times', 'journey of a thousand miles',
  'rome was not built', 'the only way out is through', 'darkest before the dawn', 'be the change', 'believe in yourself',
  'no pain no gain', 'actions speak louder', 'better late than never', 'when one door closes', 'live laugh love',
  'trust the process', 'one day at a time', 'tough times do not last', 'look on the bright side', 'you got this',
  'it is what it is', 'god has a plan', 'everything will be okay', 'it will all work out', 'nothing worth having comes easy',
  'the grass is greener', 'patience is a virtue', 'never give up', 'keep calm', 'good vibes', 'mind over matter',
  'rise and shine', 'the glass half', 'you miss 100', 'other side of fear', 'comfort zone', 'everything is figureoutable',
  'it is okay to not be okay', 'you are not alone', 'be the best version', 'self care is not selfish',
].map(norm);

test('every quote has a unique id and a unique text', () => {
  assert.equal(new Set(CLOSED_QUOTES.map((q) => q.id)).size, CLOSED_QUOTES.length);
  assert.equal(new Set(CLOSED_QUOTES.map((q) => norm(q.text))).size, CLOSED_QUOTES.length);
  assert.ok(CLOSED_QUOTES.every((q) => /^[a-z]+-\d{2}$/.test(q.id)));
  assert.ok(CLOSED_QUOTES.every((q) => q.id.startsWith(`${q.moods[0]}-`)), 'id prefix is the first mood');
});

test('every quote is 6-60 words with valid tags and an accurate length label', () => {
  for (const q of CLOSED_QUOTES) {
    const n = words(q.text);
    assert.ok(n >= 6 && n <= 60, `${q.id} has ${n} words`);
    assert.ok(q.moods.length >= 1 && q.moods.length <= 2, `${q.id} moods`);
    assert.equal(new Set(q.moods).size, q.moods.length, `${q.id} repeats a mood`);
    for (const mood of q.moods) assert.ok((MOODS as readonly string[]).includes(mood), `${q.id} mood ${mood}`);
    assert.ok((INTENTS as readonly string[]).includes(q.intent), `${q.id} intent`);
    assert.equal(q.length, lengthOf(q.text), `${q.id} length label`);
    assert.ok(!/[—–]/.test(q.text) && !q.text.includes('|'), `${q.id} has a stray dash or pipe`);
    assert.ok(/[.?!:]$/.test(q.text.trim()), `${q.id} should end like a sentence`);
  }
});

test('the library is reviewed, large and covers every mood x intent cell', () => {
  assert.ok(CLOSED_QUOTES.length >= 380, `only ${CLOSED_QUOTES.length} quotes`);
  assert.ok(CLOSED_QUOTES.every((q) => q.status === 'reviewed'));
  for (const mood of MOODS) {
    for (const intent of INTENTS) {
      const cell = CLOSED_QUOTES.filter((q) => q.moods[0] === mood && q.intent === intent);
      assert.ok(cell.length >= 8, `${mood}/${intent} has ${cell.length}`);
    }
  }
  for (const length of ['short', 'medium', 'long'] as const) {
    assert.ok(CLOSED_QUOTES.filter((q) => q.length === length).length >= 40, `${length} is under-represented`);
  }
  assert.ok(CLOSED_QUOTES.filter((q) => q.moods.length === 2).length >= 10, 'some quotes carry two moods');
});

test('openings and phrases do not repeat too often', () => {
  const openings = new Map<string, number>();
  const shingles = new Map<string, number>();
  for (const q of CLOSED_QUOTES) {
    const ws = norm(q.text).split(' ');
    const open = ws.slice(0, 2).join(' ');
    openings.set(open, (openings.get(open) ?? 0) + 1);
    const seen = new Set<string>();
    for (let i = 0; i + 4 <= ws.length; i++) seen.add(ws.slice(i, i + 4).join(' '));
    for (const s of seen) shingles.set(s, (shingles.get(s) ?? 0) + 1);
  }
  for (const [open, n] of openings) assert.ok(n <= 6, `"${open}" opens ${n} quotes`);
  for (const [s, n] of shingles) assert.ok(n <= 4, `"${s}" appears in ${n} quotes`);
  const the = CLOSED_QUOTES.filter((q) => /^the\b/i.test(q.text)).length;
  assert.ok(the <= 16, `${the} quotes start with "The"`);
});

test('no famous quote or proverb fragments appear', () => {
  for (const q of CLOSED_QUOTES) {
    const text = ` ${norm(q.text)} `;
    for (const fragment of FAMOUS_FRAGMENTS) assert.ok(!text.includes(` ${fragment} `) && !text.includes(fragment), `${q.id} contains "${fragment}"`);
  }
});

test('push quotes carry an action and everything stays free of risky claims', () => {
  const ACTION = /\b(do|write|send|text|call|ask|put|pick|name|walk|move|set|tell|list|make|open|take|choose|cook|leave|delete|mute|join|reply|plan|find|go|try|start|share|thank|give|decide|save|book|change|visit|pass|use|stretch|play|wash|tidy|drink|stand|count|switch|cross|break|say|eat|move|clear|add|fix|close|celebrate|buy|treat|volunteer|invite|sit|plant|apply|prepare|pack|stand|spend|pull|show|lay|mute|be|tell|check|name|choose|keep|let|look)\b/i;
  for (const q of CLOSED_QUOTES.filter((x) => x.intent === 'push')) assert.ok(ACTION.test(q.text), `${q.id} reads like it has no action`);
  const RISKY = /\b(cure|diagnos|medication|therapy|disorder|depress(ion|ed)|suicid|kill|die|death|god will|god has|jesus|allah|pray(er|ed)? (will|works)|your fault|you deserve this)\b/i;
  for (const q of CLOSED_QUOTES) assert.ok(!RISKY.test(q.text), `${q.id} makes a risky claim`);
});
