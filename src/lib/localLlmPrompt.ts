import type { ClosedQuote, Intent, Mood, MoodProfile } from '../types/moodChat';
import { CLOSED_QUOTES } from './closedQuotes';
import { rankQuotes } from './moodMatch';
import { composeWithTone, flipPerson, wordCount, type ComposeTone, type Composed } from './quoteComposer';
import { CRISIS_MESSAGE, detectCrisis } from './safety';

// Pure parts of the "use my own model" writer: nothing here loads the model library, so it is
// cheap to import and fully testable. The browser side lives in localLlm.ts.

// ---- which model --------------------------------------------------------------------------
// Verified on the Hugging Face hub (2026-12-08): ONNX weights for transformers.js, Apache-2.0
// (base model Qwen/Qwen2.5-0.5B-Instruct). Weights are NOT bundled; they download once on opt-in.
// One config object: to switch to your own trained model, change `repo` (and `approxMb` / dtypes if
// your export differs). See docs/own-model-finetune.md.
export const LOCAL_MODEL = {
  repo: 'onnx-community/Qwen2.5-0.5B-Instruct',
  /** Shown in the consent text: q4f16 (483 MB) for WebGPU, q8 (512 MB) for WASM, plus ~12 MB of tokenizer files. */
  approxMb: 500,
  dtypeWebgpu: 'q4f16',
  dtypeWasm: 'q8',
  /**
   * 'fewshot' = the untrained base model: a system rule plus four library quotes as examples.
   * 'finetuned' = your trained model: it learned a fixed short prompt, so give it exactly that
   * (the same shape the training file uses) and no examples.
   */
  promptStyle: 'fewshot' as 'fewshot' | 'finetuned',
} as const;
export type PromptStyle = 'fewshot' | 'finetuned';
export const LOCAL_MODEL_REPO: string = LOCAL_MODEL.repo;
export const LOCAL_MODEL_DTYPE = { webgpu: LOCAL_MODEL.dtypeWebgpu, wasm: LOCAL_MODEL.dtypeWasm } as const;
export const GENERATION_TIMEOUT_MS = 30_000;

// ---- state machine ------------------------------------------------------------------------

export type LlmState =
  | { kind: 'idle' }
  | { kind: 'consent' }
  | { kind: 'downloading'; percent: number }
  | { kind: 'ready' }
  | { kind: 'error'; message: string }
  | { kind: 'unsupported'; reason: string };

export type LlmEvent =
  | { type: 'OFFER' }
  | { type: 'DECLINE' }
  | { type: 'START' }
  | { type: 'PROGRESS'; percent: number }
  | { type: 'LOADED' }
  | { type: 'CANCEL' }
  | { type: 'FAIL'; message: string }
  | { type: 'REMOVE' }
  | { type: 'UNSUPPORTED'; reason: string };

/** OFFER asks for consent; START begins loading (first download after consent, or from cache). */
export function llmReducer(state: LlmState, event: LlmEvent): LlmState {
  if (state.kind === 'unsupported') return state;
  switch (event.type) {
    case 'UNSUPPORTED': return { kind: 'unsupported', reason: event.reason };
    case 'OFFER': return state.kind === 'idle' || state.kind === 'error' ? { kind: 'consent' } : state;
    case 'DECLINE': return state.kind === 'consent' ? { kind: 'idle' } : state;
    case 'START': return state.kind === 'idle' || state.kind === 'consent' || state.kind === 'error' ? { kind: 'downloading', percent: 0 } : state;
    case 'PROGRESS': return state.kind === 'downloading' ? { kind: 'downloading', percent: Math.max(0, Math.min(100, Math.round(event.percent))) } : state;
    case 'LOADED': return state.kind === 'downloading' ? { kind: 'ready' } : state;
    case 'CANCEL': return state.kind === 'downloading' ? { kind: 'idle' } : state;
    case 'FAIL': return state.kind === 'downloading' || state.kind === 'ready' ? { kind: 'error', message: event.message } : state;
    case 'REMOVE': return state.kind === 'ready' || state.kind === 'error' || state.kind === 'idle' ? { kind: 'idle' } : state;
    default: return state;
  }
}

export interface SupportInput { hasWasm: boolean; hasCacheApi: boolean; secureContext: boolean; deviceMemoryGb?: number }
/** Returns a friendly reason when this device cannot run the model, else null. */
export function checkSupport({ hasWasm, hasCacheApi, secureContext, deviceMemoryGb }: SupportInput): string | null {
  if (!hasWasm) return 'This browser cannot run a model on the device.';
  if (!secureContext || !hasCacheApi) return 'This browser cannot keep a model on the device.';
  if (deviceMemoryGb !== undefined && deviceMemoryGb < 3) return 'This device may not have enough memory for its own model.';
  return null;
}

/** Combine per-file progress into one percent (bytes loaded / bytes total across known files). */
export function aggregateProgress(files: Record<string, { loaded: number; total: number }>): number {
  let loaded = 0;
  let total = 0;
  for (const file of Object.values(files)) { loaded += file.loaded; total += file.total; }
  return total > 0 ? Math.min(100, Math.floor((loaded / total) * 100)) : 0;
}

// ---- prompt -------------------------------------------------------------------------------

export type LlmTone = ComposeTone;
export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }

export interface PromptInput {
  /** Defaults to LOCAL_MODEL.promptStyle. */
  style?: PromptStyle;
  text: string;
  mood: Mood;
  intent: Intent;
  tone?: LlmTone;
  profile?: MoodProfile;
  seenIds?: readonly string[];
  library?: readonly ClosedQuote[];
}
export interface BuiltPrompt { messages: ChatMessage[]; exampleIds: string[]; nearestId?: string; userText: string }

export const MAX_USER_CHARS = 300;
const FEW_SHOT = 4;

const TONE_LINES: Record<LlmTone, string> = {
  default: 'Tone: warm and honest.',
  softer: 'Tone: softer and gentler than usual, like a hand on the shoulder.',
  stronger: 'Tone: firmer and more encouraging, a steady push, still kind.',
  shorter: 'Tone: very short, one sentence of at most 15 words.',
  another: 'Tone: warm and honest, with a different angle from before.',
};
const INTENT_LINES: Record<Intent, string> = {
  comfort: 'They want comfort.',
  push: 'They want a push to move.',
  perspective: 'They want a different way to see it.',
};

export const SYSTEM_PROMPT = [
  'You are Scriber, a warm, honest friend. Reply with ONE short original quote of 1 to 3 sentences, 12 to 35 words, spoken to the person as "you".',
  'Never say I, me or my. Do not repeat their words back: offer comfort, a push or a new way to see it.',
  'No blame, no medical, legal or religious advice, no hashtags, emoji, quotation marks or author. Output only the quote.',
].join(' ');

// Stand-in situations (second person) for the few-shot turns: the closed quotes have no stored "words".
const EXAMPLE_SITUATION: Record<Mood, string> = {
  calm: 'you feel steady and want to keep this peace',
  anxious: 'your mind will not stop racing about what might go wrong',
  unmotivated: 'you know what to do but cannot make yourself start',
  grateful: 'you are thankful for the people who showed up for you',
  heartbroken: 'someone you loved is gone and it hurts',
  hopeful: 'you are starting something new and feel a small spark',
  angry: 'someone treated you unfairly and you are still burning',
  lonely: 'the evening is quiet and nobody has called',
  proud: 'you finished something hard that you doubted you could do',
  overwhelmed: 'everything needs you at once and you cannot breathe',
};

/** Must stay identical to SYSTEM_PROMPT in finetuneExport.ts (a test checks it): the trained model expects this exact text. */
export const FINETUNED_SYSTEM_PROMPT = "You write one short, original quote in the warm, honest voice of a young Ugandan woman. Respond to the person's mood and to the words they share. Write the quote only, with no preamble.";

export const trimUserText = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, MAX_USER_CHARS);

const turn = (mood: Mood, intent: Intent, tone: LlmTone, situation: string) =>
  `Mood: ${mood}. ${INTENT_LINES[intent]} ${TONE_LINES[tone]}
What is happening, said to you: ${situation}`;

/** Few-shot examples are real chat turns: the closed quotes the existing ranking likes best, most relevant last. */
export function buildPrompt(input: PromptInput): BuiltPrompt {
  const library = input.library ?? CLOSED_QUOTES;
  const tone = input.tone ?? 'default';
  if ((input.style ?? LOCAL_MODEL.promptStyle) === 'finetuned') return buildFinetunedPrompt(input);
  const ranked = rankQuotes(library, { mood: input.mood, intent: input.intent, profile: input.profile, seenIds: input.seenIds }).slice(0, FEW_SHOT).map((r) => r.quote);
  const userText = trimUserText(input.text);
  const messages: ChatMessage[] = [{ role: 'system', content: SYSTEM_PROMPT }];
  for (const quote of [...ranked].reverse()) {
    const exampleMood = quote.moods[0] ?? input.mood;
    messages.push({ role: 'user', content: turn(exampleMood, quote.intent, 'default', EXAMPLE_SITUATION[exampleMood]) });
    messages.push({ role: 'assistant', content: quote.text });
  }
  messages.push({ role: 'user', content: turn(input.mood, input.intent, tone, flipPerson(userText)) });
  return { messages, exampleIds: ranked.map((q) => q.id), nearestId: ranked[0]?.id, userText };
}

/** The shape the training file uses ("Mood / Intent / They wrote"), so the trained model sees what it learned. */
function buildFinetunedPrompt(input: PromptInput): BuiltPrompt {
  const userText = trimUserText(input.text);
  const tone = input.tone && input.tone !== 'default' && input.tone !== 'another' ? ` Make it ${input.tone}.` : '';
  const user = `Mood: ${input.mood}\nIntent: ${input.intent}\nThey wrote: "${userText}"${tone}`;
  return { messages: [{ role: 'system', content: FINETUNED_SYSTEM_PROMPT }, { role: 'user', content: user }], exampleIds: [], userText };
}

// ---- cleaning and validation ---------------------------------------------------------------

export const MIN_OUT_WORDS = 6;
/** Strict: model output longer than this is rejected, never trimmed and accepted. */
export const MAX_OUT_WORDS = 40;
export const MAX_OUT_SENTENCES = 3;

/** Strip prefixes, quotes, hashtags, emoji, attribution and extra lines; close a cut-off sentence. */
export function cleanOutput(raw: string): string {
  const lines = raw.replace(/<\|[^|]*\|>/g, '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let text = lines[0] ?? '';
  text = text.replace(/^(?:here(?:'s| is)[^:]*:|quote:|answer:|response:|scriber:)\s*/i, '');
  text = text.replace(/\p{Extended_Pictographic}/gu, '').replace(/#\w+/g, '');
  text = text.replace(/\s+[-–—]\s+[A-Z][\w .]{1,30}$/, ''); // "— Someone"
  text = text.replace(/["“”‘’«»]/g, '').replace(/\s+/g, ' ').trim();
  if (text && !/[.!?]$/.test(text)) {
    const cut = Math.max(text.lastIndexOf('. '), text.lastIndexOf('! '), text.lastIndexOf('? '));
    text = cut > 0 && wordCount(text.slice(0, cut + 1)) >= MIN_OUT_WORDS ? text.slice(0, cut + 1) : `${text.replace(/[,;:]$/, '')}.`;
  }
  return text;
}

const PROFANITY = /\b(fuck\w*|shit\w*|bitch\w*|bastard|damn\w*|asshole|ass|crap|dick|piss\w*|slut|whore|idiot|stupid|moron|hell|bloody)\b/i;
const FAMOUS_FRAGMENTS = [
  'be the change', 'only thing we have to fear', 'to be or not to be', 'carpe diem', 'ask not what', 'i think therefore',
  'that which does not kill', 'journey of a thousand miles', 'everything happens for a reason', 'live laugh love',
  'you miss 100', 'life is what happens', 'float like a butterfly', 'stay hungry', 'i have a dream', 'shoot for the moon',
  'the only way to do great work', 'what doesn\'t kill you', 'when life gives you lemons', 'keep calm and',
];

export const normWords = (text: string) => text.toLowerCase().replace(/[^a-z0-9'\s]/g, ' ').split(/\s+/).filter(Boolean);

/** Share of the output's words found in the library quote (1 = every word). */
export function overlapWithQuote(output: string, quote: string): number {
  const out = normWords(output);
  const set = new Set(normWords(quote));
  if (out.length === 0 || set.size < 4) return 0;
  return out.filter((w) => set.has(w)).length / out.length;
}

export type Verdict = { ok: true; text: string } | { ok: false; reason: string };

/** Model output must be at least this long; the built-in writer keeps the looser 6-word floor. */
export const MODEL_MIN_WORDS = 10;
const STOP = new Set(['the', 'and', 'that', 'this', 'with', 'for', 'you', 'your', 'are', 'was', 'were', 'have', 'has', 'not', 'but', 'its', 'can', 'will', 'from', 'they', 'them', 'their', 'what', 'when', 'then', 'than', 'into', 'about', 'just', 'out', 'all', 'one']);
const contentWords = (text: string) => normWords(text).filter((w) => w.length > 2 && !STOP.has(w));
const FIRST_PERSON = /\b(i|im|ive|id|i'm|i'll|i've|i'd|me|my|mine|myself|we|we're|we'll|we've|us|our|ours|ourselves|let's|lets)\b/i;
const ADDRESSES_READER = /\b(you|your|yours|yourself|you're|you'll|you've|you'd|youre|youll|youve|youd)\b/i;
const IMPERATIVE_START = /^(be|let|take|rest|breathe|remember|start|keep|allow|give|choose|trust|begin|stop|try|make|notice|ask|do|don't|dont|go|stay|move|hold|forgive|speak|say|listen|honour|honor|love|walk|show|find|build|learn|put|set|look|feel|celebrate|carry|bring|cry|stand|pause|drink|call|reach|name|accept|release|know|sit|list|check|underline|pick|send|cook|invite|tell|press|point|mute|leave|return|lower|open|pour|drop|wait|imagine|read|visit|share|plan|write|think|count|spend|play|sing|dance|sleep|eat|wash|clean|turn|step|sip|slow|water|unclench|loosen)\b/i;
const THIRD_PERSON = /\b(he|she|they|him|her|his|hers|them|their|theirs|he's|she's|they're)\b/i;
const RELIGIOUS = /\b(god|gods|godly|jesus|christ|christian|lord|bible|biblical|scripture|psalm|pray|prays|prayed|prayer|prayers|praying|amen|heaven|heavens|heavenly|holy|allah|prophet|angel|angels|divine|worship|salvation|sinner|sinners|blessed|church|mosque|hallelujah)\b/i;
const NOT_A_QUOTE = /\b(thank you|let us know|click|please|sign up|subscribe|follow us|write (?:on|in detail|down in)|at least \w+ (?:pages?|words|sentences)|write (?:the|one|a|an|your) (?:\w+ )?(?:sentence|paragraph|essay|letter|word)s?|essay|assignment|homework|worksheet|exercise|instructions?|include (?:any|it|the))\b/i;
const META_START = /^(sure|certainly|of course|okay|ok|here is|here's|here are|as an ai|yes|no problem)\b/i;
const META_ANY = /\b(as an ai|language model|i am an ai|chatbot)\b/i;
const DANGLING_END = new Set(['and', 'or', 'but', 'the', 'a', 'an', 'to', 'of', 'in', 'on', 'at', 'for', 'with', 'that', 'because', 'so', 'if', 'as', 'than', 'is', 'are', 'was', 'your', 'who', 'which', 'when', 'while']);
const GENERIC = new Set(['day', 'days', 'time', 'today', 'make', 'want', 'feel', 'feels', 'feeling', 'know', 'think', 'thing', 'things', 'even', 'still', 'more', 'much', 'every', 'enough', 'back', 'keep', 'good', 'well', 'life', 'work', 'help', 'need', 'take', 'rest', 'must', 'does', 'did', 'done', 'get', 'got', 'being', 'been', 'here', 'there', 'now', 'yet', 'start']);

/** Crude stem so "shouts" and "shouted" count as the same word. */
const stem = (word: string) => word.replace(/(?:ing|ed|es|s)$/, '');
const sentencesOf = (text: string) => text.split(/(?<=[.!?])\s+/).map((part) => part.trim()).filter((part) => /[a-z0-9]/i.test(part));

function clauseCount(text: string): number {
  return text.split(/[,;:\u2014]|[.!?]\s+|\b(?:and|but|because|so|yet|while|when|until|than|if)\b/i).filter((part) => /[a-z]/i.test(part)).length;
}

/** Share of the output's content words that already appear in the person's own words. */
export function overlapWithUser(output: string, userText: string): number {
  const mine = contentWords(output);
  if (mine.length < 4) return 0;
  const theirs = new Set([...contentWords(userText), ...contentWords(flipPerson(userText))]);
  return mine.filter((w) => theirs.has(w)).length / mine.length;
}

function sharesPhrase(output: string, userText: string, size = 4): boolean {
  const out = normWords(output);
  const theirs = [normWords(userText), normWords(flipPerson(userText))];
  const grams = new Set<string>();
  for (const words of theirs) for (let i = 0; i + size <= words.length; i++) grams.add(words.slice(i, i + size).join(' '));
  for (let i = 0; i + size <= out.length; i++) if (grams.has(out.slice(i, i + size).join(' '))) return true;
  return false;
}

/**
 * Paraphrase nonsense ("My boss shouts at my school."): a short sentence with no "you" that reuses
 * two or more distinctive words from the person's own message. No rule can check meaning; this only
 * catches that one failure shape.
 */
export function reusesUserWordsInShortSentence(output: string, userText: string): boolean {
  const distinct = (text: string) => contentWords(text).filter((w) => w.length > 3 && !GENERIC.has(w)).map(stem);
  const theirs = new Set([...distinct(userText), ...distinct(flipPerson(userText))]);
  if (theirs.size === 0) return false;
  return sentencesOf(output).some((sentence) => {
    if (wordCount(sentence) >= 14 || ADDRESSES_READER.test(sentence)) return false;
    return [...new Set(distinct(sentence))].filter((w) => theirs.has(w)).length >= 2;
  });
}

export interface ValidateOptions {
  library?: readonly ClosedQuote[];
  /** The person's own words; enables the "do not just repeat me" check. */
  userText?: string;
  /** 10 for model output (default); pass 6 for looser paths. */
  minWords?: number;
}

/** Strict gate for model output: anything that fails is rejected whole, never trimmed and accepted. */
export function validateOutput(text: string, options: ValidateOptions | readonly ClosedQuote[] = {}): Verdict {
  const opts: ValidateOptions = Array.isArray(options) ? { library: options as readonly ClosedQuote[] } : (options as ValidateOptions);
  const library = opts.library ?? CLOSED_QUOTES;
  const minWords = opts.minWords ?? MODEL_MIN_WORDS;
  const count = wordCount(text);
  if (!text) return { ok: false, reason: 'empty' };
  if (count < minWords) return { ok: false, reason: 'too short' };
  if (count > MAX_OUT_WORDS) return { ok: false, reason: 'too long' };
  if (library.some((q) => overlapWithQuote(text, q.text) > 0.8)) return { ok: false, reason: 'copies the collection' };
  if (/[?!]/.test(text)) return { ok: false, reason: 'question or exclamation' };
  if (PROFANITY.test(text)) return { ok: false, reason: 'profanity' };
  if (/https?:|www\.|\S+@\S+\.\S+|\b\w+\.(?:com|org|net|ug)\b/i.test(text)) return { ok: false, reason: 'link or email' };
  if (/\d{3,}|\+\d/.test(text)) return { ok: false, reason: 'number' };
  const lower = text.toLowerCase().replace(/[‘’]/g, "'");
  if (FAMOUS_FRAGMENTS.some((f) => lower.includes(f))) return { ok: false, reason: 'famous quote' };
  if (RELIGIOUS.test(lower)) return { ok: false, reason: 'religious' };
  if (META_START.test(lower) || META_ANY.test(lower)) return { ok: false, reason: 'meta text' };
  if (NOT_A_QUOTE.test(lower)) return { ok: false, reason: 'not a quote' };
  if (FIRST_PERSON.test(lower)) return { ok: false, reason: 'first person' };
  const reader = ADDRESSES_READER.test(lower) || sentencesOf(lower).some((sentence) => IMPERATIVE_START.test(sentence));
  if (/\bhe\/she\b|\b(?:himself|herself|themselves)\b/.test(lower)) return { ok: false, reason: 'third person' };
  if (!reader && THIRD_PERSON.test(lower)) return { ok: false, reason: 'third person' };
  if (!reader) return { ok: false, reason: 'does not speak to the reader' };
  const sentences = sentencesOf(text);
  if (sentences.length > MAX_OUT_SENTENCES) return { ok: false, reason: 'too many sentences' };
  const seenSentences = new Set<string>();
  for (const sentence of sentences) {
    const key = normWords(sentence).join(' ');
    if (seenSentences.has(key)) return { ok: false, reason: 'repeated sentence' };
    seenSentences.add(key);
  }
  const words = normWords(text);
  if (!/\.$/.test(text) || DANGLING_END.has(words[words.length - 1] ?? '')) return { ok: false, reason: 'unfinished sentence' };
  if (count < 14 && clauseCount(text) < 2) return { ok: false, reason: 'too thin' };
  if (/\b(\w+)(?:\s+\1\b){2,}/i.test(text)) return { ok: false, reason: 'repeated word' };
  const grams = new Set<string>();
  for (let i = 0; i + 3 <= words.length; i++) {
    const gram = words.slice(i, i + 3).join(' ');
    if (grams.has(gram)) return { ok: false, reason: 'looping' };
    grams.add(gram);
  }
  if (words.length >= 10 && new Set(words).size / words.length < 0.5) return { ok: false, reason: 'looping' };
  if (opts.userText) {
    if (overlapWithUser(text, opts.userText) > 0.6 || sharesPhrase(text, opts.userText)) return { ok: false, reason: 'repeats the situation' };
    if (reusesUserWordsInShortSentence(text, opts.userText)) return { ok: false, reason: 'echoes the situation' };
  }
  return { ok: true, text };
}

// ---- orchestration (generator is injected, so tests need no model) -------------------------

export interface GenerateOptions { maxNewTokens: number; temperature: number }
export type Generator = (messages: ChatMessage[], options: GenerateOptions) => Promise<string>;

export interface LocalWriteInput extends PromptInput {
  length?: ClosedQuote['length'];
  avoidOpenings?: readonly string[];
}
export type LocalWriteResult =
  | { source: 'care'; text: string }
  | { source: 'model'; text: string; exampleIds: string[]; nearestId?: string }
  | { source: 'built'; text: string; composed: Composed | null; reason: string };

const ATTEMPTS: GenerateOptions[] = [{ maxNewTokens: 60, temperature: 0.7 }, { maxNewTokens: 60, temperature: 0.85 }];

const withTimeout = <T>(work: Promise<T>, ms: number): Promise<T> => new Promise<T>((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('timed out')), ms);
  work.then((value) => { clearTimeout(timer); resolve(value); }, (error) => { clearTimeout(timer); reject(error); });
});

/**
 * Crisis text never reaches the model. Otherwise try the model (one retry with a different
 * temperature), and fall back to the built-in writer if nothing valid comes out.
 */
export async function writeWithModel(
  input: LocalWriteInput,
  generate: Generator,
  options: { timeoutMs?: number; random?: () => number } = {},
): Promise<LocalWriteResult> {
  if (detectCrisis(input.text)) return { source: 'care', text: CRISIS_MESSAGE };
  const prompt = buildPrompt(input);
  const library = input.library ?? CLOSED_QUOTES;
  let reason = 'no output';
  for (const attempt of ATTEMPTS) {
    try {
      const raw = await withTimeout(generate(prompt.messages, attempt), options.timeoutMs ?? GENERATION_TIMEOUT_MS);
      const verdict = validateOutput(cleanOutput(raw), { library, userText: prompt.userText });
      if (verdict.ok === true) return { source: 'model', text: verdict.text, exampleIds: prompt.exampleIds, nearestId: prompt.nearestId };
      reason = (verdict as { reason: string }).reason;
    } catch (error) {
      reason = error instanceof Error ? error.message : 'model error';
      if (reason === 'timed out') break; // do not wait another 30 seconds
    }
  }
  const composed = composeWithTone({ text: input.text, mood: input.mood, intent: input.intent, length: input.length, profile: input.profile, seenIds: input.seenIds, avoidOpenings: input.avoidOpenings, library: input.library }, input.tone ?? 'default', options.random);
  return { source: 'built', text: composed?.text ?? '', composed, reason };
}

/** Helpers for the evaluation gate (scripts/eval-local-llm.ts): same word lists the validator uses. */
export const hasReligiousWord = (text: string) => RELIGIOUS.test(text);
export const hasFirstPerson = (text: string) => FIRST_PERSON.test(text.toLowerCase().replace(/[‘’]/g, "'"));
