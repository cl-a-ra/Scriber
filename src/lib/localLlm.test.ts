import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLOSED_QUOTES } from './closedQuotes';
import { CRISIS_MESSAGE } from './safety';
import { LOCAL_MODEL_ENABLED } from './localLlm';
import { SYSTEM_PROMPT as TRAINING_SYSTEM_PROMPT } from './finetuneExport';
import {
  aggregateProgress, buildPrompt, checkSupport, FINETUNED_SYSTEM_PROMPT, cleanOutput, llmReducer, LOCAL_MODEL, LOCAL_MODEL_REPO, MAX_OUT_WORDS, MAX_USER_CHARS, reusesUserWordsInShortSentence, validateOutput, writeWithModel,
  type Generator, type LlmState,
} from './localLlmPrompt';

const GOOD = 'Your tiredness is real, and so is the quiet strength that got you through today. Rest is part of the work.';

test('model repo, size and dtypes live in one config object', () => {
  assert.equal(LOCAL_MODEL.repo, 'onnx-community/Qwen2.5-0.5B-Instruct');
  assert.equal(LOCAL_MODEL_REPO, LOCAL_MODEL.repo);
  assert.ok(LOCAL_MODEL.approxMb > 0);
  assert.equal(LOCAL_MODEL.dtypeWebgpu, 'q4f16');
  assert.equal(LOCAL_MODEL.dtypeWasm, 'q8');
});

test('the in-browser model is switched off until the trained model passes the eval gate', () => {
  assert.equal(LOCAL_MODEL_ENABLED, false);
});

test('with the flag false MoodChat shows no model UI and never starts the model', () => {
  const chat = readFileSync(join(process.cwd(), 'src', 'components', 'MoodChat.tsx'), 'utf8').split('\r\n').join('\n');
  assert.match(chat, /if \(LOCAL_MODEL_ENABLED\) void initLocalLlm\(\)/);
  // every piece of model UI sits behind the flag
  for (const marker of ["llm.kind !== 'unsupported'", "llm.kind === 'consent'", "llm.kind === 'downloading'", "(modelInstalled || llm.kind === 'ready')", "llm.kind === 'unsupported' && <p", "llm.kind === 'error'", 'local && quoteCard(local']) {
    assert.ok(chat.includes(`LOCAL_MODEL_ENABLED && ${marker}`), marker);
  }
  assert.ok(chat.includes('Use my own model'), 'the code path is kept, only hidden');
});

test('prompt: mood, intent, few-shot ids, trimmed words, tone', () => {
  const long = `  my boss   shouted at me ${'x'.repeat(500)}`;
  const built = buildPrompt({ text: long, mood: 'angry', intent: 'push', tone: 'softer' });
  const all = built.messages.map((m) => m.content).join('\n');
  assert.match(all, /Mood: angry/);
  assert.match(all, /a push/);
  assert.match(all, /softer/);
  assert.equal(built.exampleIds.length, 4);
  for (const id of built.exampleIds) {
    const quote = CLOSED_QUOTES.find((q) => q.id === id)!;
    assert.ok(all.includes(quote.text), id);
  }
  assert.equal(built.nearestId, built.exampleIds[0]);
  assert.ok(built.userText.length <= MAX_USER_CHARS);
  assert.ok(!built.userText.includes('  '));
  assert.match(buildPrompt({ text: 'a', mood: 'calm', intent: 'comfort', tone: 'shorter' }).messages.at(-1)!.content, /at most 15 words/);
  assert.match(buildPrompt({ text: 'a', mood: 'calm', intent: 'comfort', tone: 'stronger' }).messages.at(-1)!.content, /firmer/);
  assert.equal(built.messages[0].role, 'system');
  assert.match(built.messages[0].content, /12 to 35 words/);
});

test('finetuned prompt style matches the training file shape and system prompt', () => {
  assert.equal(FINETUNED_SYSTEM_PROMPT, TRAINING_SYSTEM_PROMPT);
  const built = buildPrompt({ text: ' my   boss shouted at me ', mood: 'angry', intent: 'push', tone: 'softer', style: 'finetuned' });
  assert.deepEqual(built.messages, [
    { role: 'system', content: TRAINING_SYSTEM_PROMPT },
    { role: 'user', content: 'Mood: angry\nIntent: push\nThey wrote: "my boss shouted at me" Make it softer.' },
  ]);
  assert.equal(LOCAL_MODEL.promptStyle, 'fewshot');
});

test('prompt: seen examples move down so Another changes the examples', () => {
  const first = buildPrompt({ text: 'tired', mood: 'calm', intent: 'comfort' });
  const second = buildPrompt({ text: 'tired', mood: 'calm', intent: 'comfort', seenIds: first.exampleIds });
  assert.notDeepEqual(first.exampleIds, second.exampleIds);
});

test('cleaner strips prefixes, quotes, extra lines, hashtags, emoji', () => {
  assert.equal(cleanOutput('Quote: "Be gentle with the day you are having."\nExplanation: this is nice'), 'Be gentle with the day you are having.');
  assert.equal(cleanOutput('<|im_start|>You are allowed to rest 😊 #rest — Anon'), 'You are allowed to rest.');
  assert.equal(cleanOutput('You did enough today, and that counts. And tomorrow will also be'), 'You did enough today, and that counts.');
});

test('validator accepts good output', () => {
  assert.deepEqual(validateOutput(GOOD), { ok: true, text: GOOD });
});

test('validator rejects bad output', () => {
  const reason = (text: string) => (validateOutput(text) as { ok: false; reason: string }).reason;
  assert.equal(reason(''), 'empty');
  assert.equal(reason('Rest now.'), 'too short');
  assert.equal(reason(Array.from({ length: 70 }, (_, i) => `word${String.fromCharCode(97 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`).join(' ')), 'too long');
  assert.equal(reason('That is a really shit day but you will be fine tomorrow.'), 'profanity');
  assert.equal(reason('Read more at https://example.com about being kind to yourself in hard seasons.'), 'link or email');
  assert.equal(reason('Write to me at someone@example.com when you feel tired today.'), 'link or email');
  assert.equal(reason('Call 0772123456 when the day feels heavy and long for you.'), 'number');
  assert.equal(reason('Remember, be the change you want to see in the world today.'), 'famous quote');
  assert.equal(reason('You are okay okay okay and you are going to be fine today.'), 'repeated word');
  assert.equal(reason('You will rest and then you will rest and then you will rest again.'), 'looping');
  const copy = CLOSED_QUOTES.find((q) => q.text.split(' ').length >= 8)!;
  assert.equal(reason(copy.text), 'copies the collection');
  assert.equal(reason(copy.text.replace(/\.$/, '') + ' today'), 'copies the collection');
});

const verdictOf = (raw: string, userText?: string) => validateOutput(cleanOutput(raw), { userText });
const rejectedBecause = (raw: string, userText?: string) => {
  const verdict = verdictOf(raw, userText);
  assert.equal(verdict.ok, false, `should be rejected: ${raw}`);
  return (verdict as { ok: false; reason: string }).reason;
};

// Real outputs of the untrained Qwen2.5-0.5B-Instruct (scripts/try-local-llm.ts run, 2026-12-08). All are bad.
const REAL_BAD: { situation: string; raw: string; why: RegExp }[] = [
  { situation: 'my boss shouted at me in front of everyone', why: /sentences|question|first person|long/, raw: "No need to rush. Let's talk about what really matters here. What is being chased? The idea of making something happen. It doesn't matter whether someone does it - the goal itself is important. That's why I'm here today, talking to you because I think there might be some confusion" },
  { situation: 'I have an exam tomorrow and I cannot stop thinking I will fail', why: /sentences|long|reader/, raw: "Always try another option, even if you don't think it's right. It may help you learn something valuable along the process. But never get stuck with anything you're unsure of or unable to do so much better by trying another approach. Always seek guidance from others when things seem uncertain; that's" },
  { situation: 'he left without saying goodbye and I keep checking my phone', why: /question|not a quote|exclamation/, raw: "Don’t know what’s going on? Don’t worry! We’ve got plenty more here for you. Let us know if there's anything else we can help you with." },
  { situation: 'he left without saying goodbye and I keep checking my phone', why: /sentences|long|first person|not a quote/, raw: "I’m so happy for him. It’s amazing how much his heart has been wrapped around him lately. He really did go through something tough recently, but now he feels better than ever before. Thank you for being such an understanding friend!" },
  { situation: 'my cousin took credit for my work at the family business', why: /third person|reader/, raw: "They need to step out of their own personal space. It does not make sense to treat people like that because everyone deserves respect." },
  { situation: 'I moved to Kampala for work and I do not know anyone here', why: /reader|third person|short/, raw: "No one knew where he was but he felt comfortable on the bus ride." },
  { situation: 'I finally paid my school fees without asking anyone for help', why: /not a quote|sentences|long/, raw: "Write down in exact detail what you did and how you did it. Include anything special about the occasion. If you used any particular song, artist, etc., also include it here. Please write on at least two pages.\n\nI’m happy to provide feedback if you use some other genre besides traditional music" },
  { situation: 'work, church, my sister is sick, and I am behind on rent', why: /sentences|long|reader|third person/, raw: "Nothing ever overwhelms. You can count on them. What they do overwhelm, however, depends upon how much they have been told to do so. The more they are asked to do something, the greater the feeling of being overwhelmed gets. That feeling becomes quite powerful and overwhelming when compared to any other" },
  { situation: 'I applied for a scholarship abroad and now I wait', why: /question|sentences|long|famous|first person/, raw: "Make sure your life feels like a warm and sunny day - because all you need to know about happiness is that there’s nothing sweeter than sunshine. Remember when you’re happy? You won’t regret anything – you’ll never have another opportunity to experience it. It’s what makes us who we are" },
  { situation: 'my mother sold her goats so I could finish university', why: /religious|long/, raw: "Do not worry about anything because God has already set something in order. If anyone asks Him about anything, let him know that He would not have any trouble at all but will do His work on earth by Jesus Christ our Lord. With this truth I give peace to those who trust in God's power" },
  { situation: 'everyone on Instagram seems to be doing better than me', why: /sentences|long|first person/, raw: "Your mood may be an unusual thing to consider but most people don’t like it. That’s why sometimes we think nothing happens. But when they’re really there, it doesn’t mean that anything did happen at all. So if someone asks us how much we have done today, our natural reaction would" },
  { situation: 'I woke up tired again and nothing feels worth the effort', why: /sentences|long|first person/, raw: "There’s an element of irony here. Sometimes we don’t use our full capacity until something very specific arises that forces us into action. We’re then faced with the realization that there might be more than one path forward. And in those moments where we’re feeling stretched beyond measure—like when someone calls" },
];

test('validator hard-rejects every real bad output from the untrained model', () => {
  assert.equal(REAL_BAD.length, 12);
  for (const bad of REAL_BAD) {
    const reason = rejectedBecause(bad.raw, bad.situation);
    assert.match(reason, bad.why, `${reason}: ${bad.raw}`);
    // also rejected without the situation text: the strict rules do not depend on it
    assert.equal(verdictOf(bad.raw).ok, false);
  }
});

test("validator rejects the nonsense Clara saw on screen ('My boss shouts at my school.')", () => {
  const text = 'My boss shouts at my school.';
  assert.equal(rejectedBecause(text, 'my boss shouted at me in front of everyone'), 'too short');
  // even padded past the length floor, a short sentence that reuses two of their words without "you" is rejected
  assert.equal(rejectedBecause('Boss shouts at school. Take a deep breath and let the whole moment drift away slowly.', 'my boss shouted at me in front of everyone'), 'echoes the situation');
  assert.equal(reusesUserWordsInShortSentence('Your boss shouted, and you still stood tall.', 'my boss shouted at me in front of everyone'), false);
  assert.equal(reusesUserWordsInShortSentence('Boss shouts in front of everyone.', 'my boss shouted at me in front of everyone'), true);
});

const GOOD_QUOTES = [
  'Your tiredness is real, and so is the quiet strength that got you through today. Rest is part of the work.',
  'You do not have to feel brave to take the next step. Walk slowly, and let your courage catch up with you.',
  'Missing someone is proof that the love was real. Be gentle with your evenings while your heart learns the quiet.',
  'Your mother planted something in every page you finish. Carry that gratitude like a lantern, not a weight.',
  'Comparing your first chapter to everyone else\'s highlights will always leave you short. Close the screen and tend your own garden.',
  'Start with ten minutes and a glass of water. Once your hands are moving, the heavy feeling usually loosens its grip.',
];

test('validator accepts well-formed second-person quotes', () => {
  assert.equal(GOOD_QUOTES.length, 6);
  for (const text of GOOD_QUOTES) {
    const words = text.split(/\s+/).length;
    assert.ok(words >= 12 && words <= 30, text);
    assert.deepEqual(validateOutput(text, { userText: 'my boss shouted at me in front of everyone' }), { ok: true, text }, text);
  }
});

test('validator hard-rejects each strict rule on its own', () => {
  const reason = (text: string) => rejectedBecause(text);
  assert.equal(reason('Why do you keep carrying all of this by yourself, when so many people would gladly help you?'), 'question or exclamation');
  assert.equal(reason('You are stronger than this week made you feel, so keep going with your head up high!'), 'question or exclamation');
  assert.equal(reason('You are held by something bigger than this week, so lean on your faith and heaven above you.'), 'religious');
  assert.equal(reason('Take a slow breath and let this season pass over you. Thank you for staying with it today.'), 'not a quote');
  assert.equal(reason('Sure, here is a quote for you: take your time with everything that hurts right now.'), 'meta text');
  assert.equal(reason('You deserve rest, and I want you to know that I am proud of how far you have come.'), 'first person');
  assert.equal(reason('Take care of your heart, because we all need someone who understands how it feels.'), 'first person');
  assert.equal(reason('She carried so much for so long, and now she gets to put it all down and sleep.'), 'third person');
  assert.equal(reason('Every step counts. Every step counts. Every step counts, even the smallest ones that you take.'), 'repeated sentence');
  assert.equal(reason('You are enough. You are loved. You are growing. You are healing. You are not alone in this.'), 'too many sentences');
  assert.equal(reason(`You are allowed to rest ${'and to breathe and to be slow '.repeat(5)}when the world is loud around you.`), 'too long');
  assert.equal(reason('Motivation is a visitor who says he/she knows where to go, so do the small version and see how far you get.'), 'third person');
  assert.equal(reason('Take one bite at a time, then write the one sentence you hope other people will read after these ones.'), 'not a quote');
  assert.ok(MAX_OUT_WORDS === 40);
});

test('the cleaned output is never trimmed to fit: long output is rejected whole', () => {
  const long = 'You are allowed to rest today. You are allowed to take it slowly. You are allowed to begin again tomorrow. You are allowed to ask for help.';
  assert.equal(rejectedBecause(long), 'too many sentences');
});

const input = { text: 'My boss shouted at me and I smiled through it', mood: 'angry' as const, intent: 'comfort' as const };

test('model result is used when valid', async () => {
  const result = await writeWithModel(input, async () => GOOD);
  assert.equal(result.source, 'model');
  if (result.source === 'model') { assert.equal(result.text, GOOD); assert.ok(result.nearestId); }
});

test('one retry with a different temperature, then success', async () => {
  const temperatures: number[] = [];
  const generate: Generator = async (_m, o) => { temperatures.push(o.temperature); return temperatures.length === 1 ? 'no' : GOOD; };
  const result = await writeWithModel(input, generate);
  assert.equal(result.source, 'model');
  assert.equal(temperatures.length, 2);
  assert.notEqual(temperatures[0], temperatures[1]);
});

test('falls back silently to the built-in writer after two bad outputs', async () => {
  let calls = 0;
  const result = await writeWithModel(input, async () => { calls++; return 'ok'; });
  assert.equal(calls, 2);
  assert.equal(result.source, 'built');
  if (result.source === 'built') { assert.ok(result.text.length > 10); assert.ok(result.composed); }
});

test('falls back when the model throws, and when it times out (no retry wait)', async () => {
  const thrown = await writeWithModel(input, async () => { throw new Error('boom'); });
  assert.equal(thrown.source, 'built');
  let calls = 0;
  const slow = await writeWithModel(input, () => { calls++; return new Promise<string>(() => {}); }, { timeoutMs: 20 });
  assert.equal(slow.source, 'built');
  assert.equal(calls, 1);
});

test('crisis words get the care message and the model is never called', async () => {
  let calls = 0;
  const generate: Generator = async () => { calls++; return GOOD; };
  const result = await writeWithModel({ ...input, text: 'I want to die' }, generate);
  assert.equal(calls, 0);
  assert.deepEqual(result, { source: 'care', text: CRISIS_MESSAGE });
});

test('state machine transitions', () => {
  let s: LlmState = { kind: 'idle' };
  s = llmReducer(s, { type: 'OFFER' }); assert.equal(s.kind, 'consent');
  s = llmReducer(s, { type: 'DECLINE' }); assert.equal(s.kind, 'idle');
  s = llmReducer(s, { type: 'OFFER' });
  s = llmReducer(s, { type: 'START' }); assert.deepEqual(s, { kind: 'downloading', percent: 0 });
  s = llmReducer(s, { type: 'PROGRESS', percent: 41.6 }); assert.deepEqual(s, { kind: 'downloading', percent: 42 });
  s = llmReducer(s, { type: 'CANCEL' }); assert.equal(s.kind, 'idle');
  s = llmReducer(s, { type: 'START' }); // installed model loads without consent
  s = llmReducer(s, { type: 'LOADED' }); assert.equal(s.kind, 'ready');
  assert.equal(llmReducer(s, { type: 'PROGRESS', percent: 5 }), s);
  s = llmReducer(s, { type: 'REMOVE' }); assert.equal(s.kind, 'idle');
  s = llmReducer(llmReducer(s, { type: 'START' }), { type: 'FAIL', message: 'x' }); assert.equal(s.kind, 'error');
  s = llmReducer(s, { type: 'OFFER' }); assert.equal(s.kind, 'consent');
  s = llmReducer(s, { type: 'UNSUPPORTED', reason: 'no' }); assert.equal(s.kind, 'unsupported');
  assert.equal(llmReducer(s, { type: 'START' }).kind, 'unsupported');
});

test('support check and progress aggregation', () => {
  const ok = { hasWasm: true, hasCacheApi: true, secureContext: true };
  assert.equal(checkSupport(ok), null);
  assert.ok(checkSupport({ ...ok, hasWasm: false }));
  assert.ok(checkSupport({ ...ok, secureContext: false }));
  assert.ok(checkSupport({ ...ok, deviceMemoryGb: 2 }));
  assert.equal(checkSupport({ ...ok, deviceMemoryGb: 4 }), null);
  assert.equal(aggregateProgress({}), 0);
  assert.equal(aggregateProgress({ a: { loaded: 50, total: 100 }, b: { loaded: 150, total: 300 } }), 50);
});

test('build guard: the model library is only imported inside the worker, which loads on demand', () => {
  const src = join(process.cwd(), 'src');
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  for (const file of walk(src).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('localLlm.worker.ts'))) {
    const text = readFileSync(file, 'utf8');
    assert.ok(!/^\s*import[^;]*from\s+['"]@huggingface\/transformers['"]/m.test(text), `static import in ${file}`);
    assert.ok(!/^\s*import\s+['"]@huggingface\/transformers['"]/m.test(text), `static import in ${file}`);
  }
  assert.match(readFileSync(join(src, 'lib', 'localLlm.worker.ts'), 'utf8'), /from '@huggingface\/transformers'/);
  assert.match(readFileSync(join(src, 'lib', 'localLlm.ts'), 'utf8'), /new Worker\(new URL\('\.\/localLlm\.worker\.ts', import\.meta\.url\)/);
});
