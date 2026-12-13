import { INTENTS, MOODS, type ClosedQuote, type Intent, type Mood } from '../types/moodChat';
import { FINETUNE_SITUATIONS } from './finetuneSituations';

// Pure functions behind scripts/export-finetune-jsonl.ts. No file access here so they can be tested.

export const SYSTEM_PROMPT = "You write one short, original quote in the warm, honest voice of a young Ugandan woman. Respond to the person's mood and to the words they share. Write the quote only, with no preamble.";

export interface ChatMessage { role: 'system' | 'user' | 'assistant'; content: string }
export interface ChatExample { messages: ChatMessage[] }
export type ExampleKind = 'mood' | 'situation' | 'softer' | 'stronger' | 'shorter';
export interface TaggedExample { key: string; kind: ExampleKind; mood: Mood; intent: Intent; example: ChatExample }

export type Adjustment = { tone: 'softer' | 'stronger' | 'shorter'; from: string; to: string };

// Hand-checked sibling pairs, same mood. softer = push -> comfort on the same theme, stronger = the reverse,
// shorter = same intent and theme but clearly fewer words. Add a pair only after reading both quotes.
export const ADJUSTMENTS: Adjustment[] = [
  { tone: 'softer', from: 'anxious-10', to: 'anxious-19' },
  { tone: 'softer', from: 'unmotivated-24', to: 'unmotivated-02' },
  { tone: 'softer', from: 'heartbroken-27', to: 'heartbroken-04' },
  { tone: 'softer', from: 'angry-07', to: 'angry-23' },
  { tone: 'softer', from: 'overwhelmed-09', to: 'overwhelmed-18' },
  { tone: 'softer', from: 'proud-07', to: 'proud-19' },
  { tone: 'softer', from: 'proud-06', to: 'proud-05' },
  { tone: 'softer', from: 'hopeful-07', to: 'hopeful-19' },
  { tone: 'softer', from: 'calm-06', to: 'calm-01' },
  { tone: 'softer', from: 'calm-24', to: 'calm-21' },
  { tone: 'stronger', from: 'anxious-19', to: 'anxious-10' },
  { tone: 'stronger', from: 'unmotivated-02', to: 'unmotivated-24' },
  { tone: 'stronger', from: 'heartbroken-04', to: 'heartbroken-27' },
  { tone: 'stronger', from: 'angry-23', to: 'angry-07' },
  { tone: 'stronger', from: 'overwhelmed-18', to: 'overwhelmed-09' },
  { tone: 'stronger', from: 'proud-05', to: 'proud-06' },
  { tone: 'stronger', from: 'hopeful-19', to: 'hopeful-07' },
  { tone: 'stronger', from: 'calm-21', to: 'calm-24' },
  { tone: 'shorter', from: 'calm-09', to: 'calm-06' },
  { tone: 'shorter', from: 'overwhelmed-28', to: 'overwhelmed-10' },
  { tone: 'shorter', from: 'overwhelmed-08', to: 'overwhelmed-06' },
  { tone: 'shorter', from: 'heartbroken-24', to: 'heartbroken-08' },
  { tone: 'shorter', from: 'angry-26', to: 'angry-07' },
  { tone: 'shorter', from: 'anxious-29', to: 'anxious-06' },
  { tone: 'shorter', from: 'proud-25', to: 'proud-06' },
];

/** FNV-1a, 32-bit. Stable across runs and machines. */
export function hashId(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** About one in ten keys goes to validation. The key is a quote id, so one quote never sits in both files. */
export function splitOf(key: string): 'train' | 'val' {
  return hashId(key) % 10 === 0 ? 'val' : 'train';
}

const ASK: Record<Intent, string> = {
  comfort: 'something comforting',
  push: 'something that nudges me to take one small step',
  perspective: 'something that helps me see it differently',
};

const moodWords = (quote: ClosedQuote) => quote.moods.join(' and ');

function chat(user: string, assistant: string): ChatExample {
  return { messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: user }, { role: 'assistant', content: assistant }] };
}

/** Prompt that names only mood and intent. Three wordings, picked by the quote id. */
export function moodPrompt(quote: ClosedQuote): string {
  switch (hashId(quote.id) % 3) {
    case 0: return `Mood: ${quote.moods[0]}\nIntent: ${quote.intent}\nLength: ${quote.length}`;
    case 1: return `Write a ${quote.length} ${quote.intent} quote for someone who feels ${moodWords(quote)}.`;
    default: return `I feel ${moodWords(quote)}. I need ${ASK[quote.intent]}.`;
  }
}

/** Prompt that carries a short invented situation as well. */
export function situationPrompt(quote: ClosedQuote, situation: string): string {
  switch (hashId(`${quote.id}|${situation}`) % 3) {
    case 0: return `Mood: ${quote.moods[0]}\nIntent: ${quote.intent}\nThey wrote: "${situation}"`;
    case 1: return `${situation} I need ${ASK[quote.intent]}.`;
    default: return `I feel ${quote.moods[0]}. ${situation} Please give me ${ASK[quote.intent]}.`;
  }
}

export function adjustmentPrompt(from: ClosedQuote, tone: Adjustment['tone']): string {
  return `Here is a quote for someone who feels ${from.moods[0]}: "${from.text}"\nMake it ${tone}.`;
}

export function reviewedOnly(quotes: readonly ClosedQuote[]): ClosedQuote[] {
  return quotes.filter((quote) => quote.status === 'reviewed');
}

/** Builds every example. Throws when an adjustment pair is broken so a bad edit cannot ship silently. */
export function buildExamples(allQuotes: readonly ClosedQuote[], situations: Record<Mood, string[]> = FINETUNE_SITUATIONS, adjustments: readonly Adjustment[] = ADJUSTMENTS): TaggedExample[] {
  const quotes = reviewedOnly(allQuotes);
  const byId = new Map(quotes.map((quote) => [quote.id, quote]));
  const out: TaggedExample[] = [];

  for (const quote of quotes) {
    out.push({ key: quote.id, kind: 'mood', mood: quote.moods[0], intent: quote.intent, example: chat(moodPrompt(quote), quote.text) });
  }

  for (const mood of MOODS) {
    const list = situations[mood] ?? [];
    list.forEach((situation, i) => {
      INTENTS.forEach((intent, j) => {
        const cell = quotes.filter((quote) => quote.moods[0] === mood && quote.intent === intent);
        if (!cell.length) return;
        const quote = cell[(i + j * 5) % cell.length];
        out.push({ key: quote.id, kind: 'situation', mood, intent, example: chat(situationPrompt(quote, situation), quote.text) });
      });
    });
  }

  for (const { tone, from, to } of adjustments) {
    const a = byId.get(from);
    const b = byId.get(to);
    if (!a || !b) throw new Error(`adjustment ${tone} ${from} -> ${to}: quote missing or not reviewed`);
    out.push({ key: b.id, kind: tone, mood: b.moods[0], intent: b.intent, example: chat(adjustmentPrompt(a, tone), b.text) });
  }
  return out;
}

export function splitExamples(examples: readonly TaggedExample[]): { train: TaggedExample[]; val: TaggedExample[] } {
  const train: TaggedExample[] = [];
  const val: TaggedExample[] = [];
  for (const item of examples) (splitOf(item.key) === 'val' ? val : train).push(item);
  return { train, val };
}

export const toJsonl = (items: readonly TaggedExample[]): string => (items.length ? `${items.map((item) => JSON.stringify(item.example)).join('\n')}\n` : '');

/** Rough token estimate: about four characters per token for English. Use the real tokenizer before training. */
export const estimateTokens = (example: ChatExample): number => Math.ceil(example.messages.reduce((total, message) => total + message.content.length + 4, 0) / 4);

export interface DatasetStats {
  examples: number;
  byKind: Record<string, number>;
  byMood: Record<string, number>;
  byIntent: Record<string, number>;
  tokens: { total: number; average: number; max: number };
}

export function datasetStats(items: readonly TaggedExample[]): DatasetStats {
  const bump = (record: Record<string, number>, key: string) => { record[key] = (record[key] ?? 0) + 1; };
  const stats: DatasetStats = { examples: items.length, byKind: {}, byMood: {}, byIntent: {}, tokens: { total: 0, average: 0, max: 0 } };
  for (const item of items) {
    bump(stats.byKind, item.kind);
    bump(stats.byMood, item.mood);
    bump(stats.byIntent, item.intent);
    const tokens = estimateTokens(item.example);
    stats.tokens.total += tokens;
    stats.tokens.max = Math.max(stats.tokens.max, tokens);
  }
  stats.tokens.average = items.length ? Math.round(stats.tokens.total / items.length) : 0;
  return stats;
}

export function formatStats(label: string, stats: DatasetStats): string {
  const rows = (record: Record<string, number>) => Object.entries(record).sort(([a], [b]) => a.localeCompare(b)).map(([key, n]) => `${key} ${n}`).join(', ');
  return [
    `${label}: ${stats.examples} examples, about ${stats.tokens.total} tokens (average ${stats.tokens.average}, longest ${stats.tokens.max})`,
    `  kinds: ${rows(stats.byKind)}`,
    `  moods: ${rows(stats.byMood)}`,
    `  intents: ${rows(stats.byIntent)}`,
  ].join('\n');
}
