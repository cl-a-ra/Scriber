import type { ClosedQuote, Intent, Mood, MoodProfile, QuoteLength } from '../types/moodChat';
import { CLOSED_QUOTES } from './closedQuotes';
import { CLAUSE_OPENINGS, TOPIC_OPENINGS } from './composerTemplates';
import { CRISIS_MESSAGE, detectCrisis } from './safety';
import { adjustSearch, EMPTY_MOOD_PROFILE, rankQuotes, type Adjustment } from './moodMatch';

// Built-in "Write one for me": no AI model, no network. It reflects a few of the user's own
// words back in a warm opening (composerTemplates.ts), then adds a closing line from the
// closed library. Given the same inputs and random function the result is always the same.

/** Most words of the user's text that may be echoed back. */
export const MAX_ECHO_WORDS = 9;
export const MIN_WORDS = 6;
export const MAX_WORDS = 60;
const BUDGET: Record<QuoteLength, number> = { long: 60, medium: 42, short: 30 };

export type ComposeTone = Adjustment | 'default';

export interface ComposeInput {
  text: string;
  mood: Mood;
  intent: Intent;
  length?: QuoteLength;
  profile?: MoodProfile;
  /** Closed-quote ids already shown; the closing line avoids them. */
  seenIds?: readonly string[];
  /** Opening ids already used; "another" avoids them. */
  avoidOpenings?: readonly string[];
  /** Override the closed library (tests). */
  library?: readonly ClosedQuote[];
}

export interface Composed {
  text: string;
  /** 'composed' = their words plus a closing line; 'closed' = plain library quote (nothing safe to echo);
   *  'care' = a caring message instead of a quote (self-harm words): show plainly, no Save, no learning. */
  source: 'composed' | 'closed' | 'care';
  /** The closed quote used as the closing line (or the whole quote). Feeds the learning profile. */
  closedId: string;
  openingId?: string;
  /** What was echoed from the user's text, for transparency and tests. */
  echoed?: string;
  /** Intent and length actually used, so the caller can keep adjusting from here. */
  search: { intent: Intent; length?: QuoteLength };
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);
export const wordCount = (text: string) => words(text).length;

// ---- person swap -------------------------------------------------------------------------

const SWAP: Record<string, string> = {
  i: 'you', me: 'you', my: 'your', mine: 'yours', myself: 'yourself',
  "i'm": "you're", "i've": "you've", "i'll": "you'll", "i'd": "you'd",
};

/** "my boss shouted at me" -> "your boss shouted at you". Lower-cases nothing else. */
export function flipPerson(text: string): string {
  const tokens = text.replace(/[‘’]/g, "'").split(/(\s+)/);
  const out: string[] = [];
  let previous = '';
  for (const token of tokens) {
    if (/^\s*$/.test(token)) { out.push(token); continue; }
    const match = token.match(/^([^A-Za-z']*)([A-Za-z']+)([^A-Za-z']*)$/);
    if (!match) { out.push(token); previous = token.toLowerCase(); continue; }
    const [, lead, core, trail] = match;
    const lower = core.toLowerCase();
    let next = SWAP[lower];
    if (!next && previous === 'you' && lower === 'am') next = 'are';
    if (!next && previous === 'you' && lower === 'was') next = 'were';
    out.push(`${lead}${next ?? core}${trail}`);
    previous = (next ?? lower).toLowerCase();
  }
  return out.join('');
}

// ---- safety ------------------------------------------------------------------------------

const PROFANITY = new Set(['fuck', 'fucking', 'fucked', 'shit', 'shitty', 'bitch', 'bastard', 'damn', 'dammit', 'ass', 'asshole', 'crap', 'dick', 'piss', 'pissed', 'idiot', 'stupid', 'moron', 'slut', 'whore', 'hell', 'bloody']);
// Heavy topics: a cute mirror would be wrong, so we do not echo; a plain gentle quote is used instead.
const SENSITIVE = /\b(suicid\w*|kill(?:ing)? (?:myself|me|him|her|them)|end my life|self[- ]?harm|hurt myself|rape\w*|molest\w*|abus(?:e|ed|ive|er)|assault\w*|died|dead|death|dying|funeral|passed away|miscarriage|hiv|cancer|overdose)\b/i;
const UNSAFE_TOKEN = /(https?:|www\.|@|\d)/i;

// ---- extraction --------------------------------------------------------------------------

const STOP = new Set(('a an the and or but if so then than that this these those of to in on at by for with from as into onto about over under up down out off again just very really too also not no nor ' +
  'is am are was were be been being do does did done doing have has had having will would can could should shall may might must cannot ' +
  'i me my mine myself you your yours yourself we us our ours he him his she her hers they them their theirs it its ' +
  'what when where who whom why how which there here some any all each every more most much many few other another such own same ' +
  'everyone everything someone something anyone anything nobody nothing everybody ' +
  'because while although though until before after during through between among ' +
  'feel feels felt feeling like get gets got getting make makes made want wanted wants need needs ' +
  'today tonight yesterday tomorrow now still even only always never often sometimes already ' +
  'so very quite rather almost maybe perhaps well yeah yes ok okay please thanks').split(/\s+/));
const FILLER = new Set(['and', 'but', 'so', 'then', 'well', 'like', 'just', 'honestly', 'actually', 'basically', 'also', 'yeah']);
const SUBJECTS = new Set(['you', 'your', "you're", "you've", "you'll", "you'd", 'we', 'our', 'he', 'she', 'they', 'his', 'her', 'their', 'it', 'the', 'this', 'that', 'people', 'everyone', 'nobody', 'someone', 'everything', 'nothing']);
const AUX = new Set(['is', 'are', 'was', 'were', 'am', 'be', 'been', 'have', 'has', 'had', 'will', 'would', 'can', 'could', 'should', 'do', 'does', 'did', 'cannot', "can't", "don't", "didn't", "doesn't", "won't", "isn't", "wasn't", "aren't", "you're", "you've", "you'll", "you'd", "it's", "he's", "she's", "they're", "we're", "that's"]);
const IRREGULAR = new Set(['feel', 'feels', 'felt', 'said', 'told', 'left', 'got', 'get', 'gets', 'went', 'go', 'goes', 'made', 'make', 'makes', 'took', 'take', 'takes', 'gave', 'give', 'gives', 'lost', 'lose', 'loses', 'broke', 'break', 'came', 'come', 'comes', 'saw', 'see', 'sees', 'knew', 'know', 'knows', 'thought', 'think', 'thinks', 'kept', 'keep', 'keeps', 'ran', 'run', 'runs', 'found', 'find', 'finds', 'fell', 'fall', 'falls', 'hurt', 'hurts', 'miss', 'misses', 'want', 'wants', 'need', 'needs', 'love', 'loves', 'hate', 'hates', 'ignore', 'ignores', 'shout', 'shouts', 'cry', 'cries', 'cried', 'stay', 'stays', 'forget', 'forgot', 'ask', 'asks', 'try', 'tries', 'tried', 'won', 'passed', 'finished', 'started', 'begin', 'began', 'sleep', 'slept', 'eat', 'ate', 'leave', 'leaves', 'wait', 'waits', 'cannot']);

const tokenize = (text: string) => text.replace(/[‘’]/g, "'").match(/[A-Za-z][A-Za-z']*|\d+/g) ?? [];

/** Capitalised words that are not the first word of a sentence: likely names, never echoed. */
function likelyNames(text: string): Set<string> {
  const names = new Set<string>();
  const cleaned = text.replace(/[‘’]/g, "'");
  const sentences = cleaned.split(/[.!?\n]+/);
  for (const sentence of sentences) {
    const parts = sentence.trim().split(/\s+/).filter(Boolean);
    parts.forEach((part, index) => {
      const core = part.replace(/^[^A-Za-z]+|[^A-Za-z']+$/g, '');
      if (!core || core === 'I' || /^I'/.test(core)) return;
      if (index > 0 && /^[A-Z]/.test(core)) names.add(core.toLowerCase());
      if (core.length > 1 && core === core.toUpperCase() && /[A-Z]{2,}/.test(core)) names.add(core.toLowerCase());
    });
  }
  return names;
}

const isProfane = (token: string) => PROFANITY.has(token.toLowerCase());

function hasVerb(tokens: string[]): boolean {
  return tokens.slice(1).some((token) => AUX.has(token) || IRREGULAR.has(token) || (token.length >= 4 && /(ed|es)$/.test(token)) || (token.length >= 5 && /(ing)$/.test(token)));
}

/** One short, clean clause from the text, with I/my/me turned into you/your, or null. */
export function extractClause(text: string, maxWords = MAX_ECHO_WORDS): string | null {
  if (!text || UNSAFE_TOKEN.test(text) || SENSITIVE.test(text)) return null;
  const names = likelyNames(text);
  const segments = text.replace(/[‘’]/g, "'").split(/[.!?;:\n,]+|\s+(?:and|but|because|then|while|although|though|when|until)\s+/i);
  for (const rawSegment of segments) {
    let tokens = tokenize(rawSegment).map((token) => token.toLowerCase());
    while (tokens.length && FILLER.has(tokens[0])) tokens.shift();
    if (tokens.length < 3) continue;
    if (tokens.some((token) => isProfane(token) || names.has(token))) continue;
    tokens = tokenize(flipPerson(tokens.join(' '))).map((token) => token.toLowerCase());
    if (tokens.length < 3 || tokens.length > maxWords) continue;
    if (!SUBJECTS.has(tokens[0])) continue;
    if (STOP.has(tokens[tokens.length - 1]) && !['you', 'it', 'everyone', 'them', 'her', 'him', 'us', 'there', 'now'].includes(tokens[tokens.length - 1])) continue;
    if (!hasVerb(tokens)) continue;
    // Skip clauses where the user already wrote "you": after the swap it would be ambiguous.
    const originalLower = tokenize(rawSegment).map((token) => token.toLowerCase());
    if (originalLower.includes('you') || originalLower.includes('your')) continue;
    return tokens.join(' ');
  }
  return null;
}

// Only everyday nouns are echoed as a topic, so an unknown or odd word is never repeated back.
const TOPIC_NOUNS = new Set(('boss bosses job jobs work office colleague colleagues coworker coworkers team manager supervisor client customers business shop salary pay money rent fees debt debts bills loan ' +
  'school class classes teacher teachers lecturer exam exams test tests results grades marks university campus assignment assignments homework studies course ' +
  'family mother mum mom father dad parents parent sister sisters brother brothers aunt uncle grandmother grandfather child children kids baby son daughter ' +
  'friend friends neighbour neighbours roommate husband wife boyfriend girlfriend partner relationship marriage wedding ex crush dating ' +
  'home house room landlord village town city taxi boda transport traffic commute church health body weight sleep skin hair ' +
  'future career dream dreams plans plan goal goals deadline deadlines project projects interview application applications deadline phone messages social ' +
  'time life season year pressure expectations responsibilities chores ').split(/\s+/).filter(Boolean));

/** One everyday noun (with "your" if they wrote "my") for the topic openings, or null. */
export function extractTopic(text: string): string | null {
  if (!text || UNSAFE_TOKEN.test(text) || SENSITIVE.test(text)) return null;
  const names = likelyNames(text);
  const tokens = tokenize(text).map((token) => token.toLowerCase());
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!TOPIC_NOUNS.has(token) || isProfane(token) || names.has(token)) continue;
    const owner = ['my', 'our'].includes(tokens[index - 1] ?? '') ? 'your ' : '';
    return `${owner}${token}`;
  }
  return null;
}

// ---- composing ---------------------------------------------------------------------------

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function tidy(text: string): string {
  const spaced = text.replace(/\s+/g, ' ').replace(/\s+([.,!?;:])/g, '$1').replace(/([.,!?;:])\1+/g, '$1').trim();
  const sentenceStart = spaced.replace(/(^|[.!?]\s+)([a-z])/g, (_, lead: string, letter: string) => lead + letter.toUpperCase());
  return /[.!?]$/.test(sentenceStart) ? sentenceStart : `${sentenceStart}.`;
}

const fill = (template: string, slots: { clause?: string; topic?: string }) => {
  let out = template;
  if (slots.clause) out = out.replace(/\{Clause\}/g, cap(slots.clause)).replace(/\{clause\}/g, lowerFirst(slots.clause));
  if (slots.topic) out = out.replace(/\{Topic\}/g, cap(slots.topic)).replace(/\{topic\}/g, lowerFirst(slots.topic));
  return out;
};
const pickFrom = <T>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.max(0, Math.floor(random() * items.length)))];
const valid = (text: string) => !/[{}]/.test(text) && wordCount(text) >= MIN_WORDS && wordCount(text) <= MAX_WORDS;

function plainFallback(input: ComposeInput, search: Composed['search'], random: () => number): Composed | null {
  const ranked = rankQuotes(input.library ?? CLOSED_QUOTES, { mood: input.mood, intent: search.intent, length: search.length, profile: input.profile ?? EMPTY_MOOD_PROFILE, seenIds: input.seenIds });
  if (!ranked.length) return null;
  const pool = ranked.filter((item) => item.score >= ranked[0].score - 5).slice(0, 4);
  const quote = pickFrom(pool, random).quote;
  return { text: quote.text, source: 'closed', closedId: quote.id, search };
}

/**
 * Compose a quote for the user's own words. `random` returns 0..1 and is injectable.
 * Returns a plain closed-library quote when nothing in the text is safe or usable to echo.
 */
export function composeQuote(input: ComposeInput, random: () => number = Math.random): Composed | null {
  const search = { intent: input.intent, ...(input.length ? { length: input.length } : {}) };
  if (detectCrisis(input.text)) return { text: CRISIS_MESSAGE, source: 'care', closedId: '', search };
  const clause = extractClause(input.text);
  const topic = clause ? null : extractTopic(input.text);
  if (!clause && !topic) return plainFallback(input, search, random);

  const avoid = new Set(input.avoidOpenings ?? []);
  const templates = clause ? CLAUSE_OPENINGS[input.mood][input.intent] : TOPIC_OPENINGS[input.mood];
  const prefix = clause ? `${input.mood}-${input.intent}` : `${input.mood}-topic`;
  let options = templates
    .map((template, index) => ({ id: `${prefix}-${index + 1}`, text: tidy(fill(template, { clause: clause ?? undefined, topic: topic ?? undefined })) }))
    .filter((option) => !/[{}]/.test(option.text));
  if (!options.length) return plainFallback(input, search, random);
  const fresh = options.filter((option) => !avoid.has(option.id));
  if (fresh.length) options = fresh;
  if (input.length === 'short') options = [...options].sort((a, b) => wordCount(a.text) - wordCount(b.text)).slice(0, 3);

  const opening = pickFrom(options, random);
  const budget = BUDGET[input.length ?? 'long'] - wordCount(opening.text);
  const ranked = rankQuotes(input.library ?? CLOSED_QUOTES, { mood: input.mood, intent: input.intent, length: input.length, profile: input.profile ?? EMPTY_MOOD_PROFILE, seenIds: input.seenIds });
  const fitting = ranked.filter((item) => wordCount(item.quote.text) <= budget);
  if (!fitting.length) return plainFallback(input, search, random);
  const pool = fitting.filter((item) => item.score >= fitting[0].score - 5).slice(0, 4);
  const closing = pickFrom(pool, random).quote;

  const text = tidy(`${opening.text} ${closing.text}`);
  if (!valid(text)) return plainFallback(input, search, random);
  return { text, source: 'composed', closedId: closing.id, openingId: opening.id, echoed: clause ?? topic ?? undefined, search };
}

/** Same as composeQuote but first applies a tone button (softer / stronger / shorter / another). */
export function composeWithTone(input: ComposeInput, tone: ComposeTone, random: () => number = Math.random): Composed | null {
  if (tone === 'default') return composeQuote(input, random);
  const next = adjustSearch({ intent: input.intent, length: input.length }, tone);
  return composeQuote({ ...input, intent: next.intent, length: next.length }, random);
}
