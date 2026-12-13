import { INTENTS, MOODS, type ClosedQuote, type Intent, type Mood, type MoodProfile, type MoodSignal, type QuoteLength } from '../types/moodChat';

export const EMPTY_MOOD_PROFILE: MoodProfile = { moods: {}, intents: {}, quotes: {}, updatedAt: '' };

const MOOD_WORDS: Record<Mood, string[]> = {
  calm: ['calm', 'peace', 'peaceful', 'relaxed', 'quiet', 'serene', 'content', 'at ease'],
  anxious: ['anxious', 'anxiety', 'worried', 'worry', 'nervous', 'scared', 'afraid', 'panic', 'fear', 'on edge', 'stressed'],
  unmotivated: ['unmotivated', 'lazy', 'stuck', 'no energy', 'tired', 'bored', 'procrastinat', 'cannot start', "can't start", 'flat', 'pointless'],
  grateful: ['grateful', 'thankful', 'blessed', 'appreciate', 'thank god', 'lucky'],
  heartbroken: ['heartbroken', 'heartbreak', 'breakup', 'broke up', 'dumped', 'cheated', 'miss him', 'miss her', 'miss them', 'my ex', 'grief', 'grieving'],
  hopeful: ['hopeful', 'hope', 'optimistic', 'excited', 'looking forward', 'new beginning', 'better days'],
  angry: ['angry', 'furious', 'mad', 'rage', 'annoyed', 'irritated', 'frustrated', 'resent', 'disrespect'],
  lonely: ['lonely', 'alone', 'isolated', 'no friends', 'left out', 'nobody', 'miss people'],
  proud: ['proud', 'achieved', 'accomplished', 'got the job', 'passed', 'graduat', 'promoted', 'did it', 'won'],
  overwhelmed: ['overwhelmed', 'too much', 'drowning', 'swamped', 'burnt out', 'burned out', 'burnout', 'exhausted', 'cannot cope', "can't cope"],
};

/** Best guess at a mood from free text; null when nothing matches. */
export function detectMood(input: string): Mood | null {
  const text = ` ${input.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ')} `;
  let best: Mood | null = null;
  let bestScore = 0;
  for (const mood of MOODS) {
    const score = MOOD_WORDS[mood].reduce((total, word) => total + (text.includes(word.includes(' ') || word.length > 5 ? word : ` ${word}`) ? 1 : 0), 0);
    if (score > bestScore) { best = mood; bestScore = score; }
  }
  return best;
}

export function isMood(value: unknown): value is Mood {
  return typeof value === 'string' && (MOODS as readonly string[]).includes(value);
}
export function isIntent(value: unknown): value is Intent {
  return typeof value === 'string' && (INTENTS as readonly string[]).includes(value);
}

export interface RankOptions {
  mood: Mood;
  intent: Intent;
  profile?: MoodProfile;
  /** Quote ids already shown this chat; pushed to the end rather than removed. */
  seenIds?: readonly string[];
  /** Prefer this length when given. */
  length?: QuoteLength;
  /** Topics found in what the person wrote (detectTopics); a match lifts a quote a little. */
  topics?: readonly NonNullable<ClosedQuote['topics']>[number][];
}

/** Per matching topic, capped so mood (60-point gap between primary and secondary) and intent still dominate. */
const TOPIC_BONUS = 12;
const TOPIC_BONUS_MAX = 24;

export interface RankedQuote { quote: ClosedQuote; score: number }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function scoreQuote(quote: ClosedQuote, { mood, intent, profile = EMPTY_MOOD_PROFILE, seenIds = [], length, topics }: RankOptions): number {
  let score = 0;
  const moodIndex = quote.moods.indexOf(mood);
  if (moodIndex === 0) score += 100;
  else if (moodIndex > 0) score += 60;
  else score += (profile.moods[mood] ?? 0) > 0 ? 0 : -1000; // off-mood quotes only as a last resort
  if (quote.intent === intent) score += 30;
  // learned affinity: saved intents lift, skipped intents sink (bounded so mood still dominates)
  score += clamp(profile.intents[quote.intent] ?? 0, -5, 5) * 2;
  score += clamp(profile.quotes[quote.id] ?? 0, -3, 3) * 6;
  if (length && quote.length === length) score += 8;
  if (topics?.length && quote.topics?.length) {
    score += Math.min(TOPIC_BONUS_MAX, TOPIC_BONUS * quote.topics.filter((topic) => topics.includes(topic)).length);
  }
  if (seenIds.includes(quote.id)) score -= 500;
  return score;
}

export function rankQuotes(quotes: readonly ClosedQuote[], options: RankOptions): RankedQuote[] {
  return quotes
    .map((quote) => ({ quote, score: scoreQuote(quote, options) }))
    .sort((a, b) => b.score - a.score || a.quote.id.localeCompare(b.quote.id));
}

/**
 * Pick from the best-scoring few so the same quote is not always first.
 * `random` is injectable for tests (returns 0..1).
 */
export function pickQuote(quotes: readonly ClosedQuote[], options: RankOptions, random: () => number = Math.random): ClosedQuote | null {
  const ranked = rankQuotes(quotes, options);
  if (!ranked.length) return null;
  const top = ranked[0].score;
  const pool = ranked.filter((item) => item.score >= top - 5).slice(0, 4);
  return pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))].quote;
}

export type Adjustment = 'softer' | 'stronger' | 'shorter' | 'another';

const SOFTER: Record<Intent, Intent> = { push: 'perspective', perspective: 'comfort', comfort: 'comfort' };
const STRONGER: Record<Intent, Intent> = { comfort: 'perspective', perspective: 'push', push: 'push' };
const SHORTER: Record<QuoteLength, QuoteLength> = { long: 'medium', medium: 'short', short: 'short' };

/** Next search settings after a button press on the current quote. */
export function adjustSearch(current: { intent: Intent; length?: QuoteLength }, action: Adjustment): { intent: Intent; length?: QuoteLength } {
  if (action === 'softer') return { intent: SOFTER[current.intent], length: current.length };
  if (action === 'stronger') return { intent: STRONGER[current.intent], length: current.length };
  if (action === 'shorter') return { intent: current.intent, length: SHORTER[current.length ?? 'long'] };
  return { ...current };
}

const PROFILE_LIMIT = 300;

/** Pure update of the learning profile after a quote is saved or skipped. */
export function applySignal(profile: MoodProfile, signal: MoodSignal): MoodProfile {
  const delta = signal.action === 'saved' ? 1 : -0.5;
  const quotes = signal.quoteId
    ? { ...profile.quotes, [signal.quoteId]: (profile.quotes[signal.quoteId] ?? 0) + (signal.action === 'saved' ? 1 : -1) }
    : { ...profile.quotes }; // open (generated) quotes have no id: they still teach mood and intent
  const entries = Object.entries(quotes);
  if (entries.length > PROFILE_LIMIT) {
    entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
  }
  return {
    moods: { ...profile.moods, [signal.mood]: (profile.moods[signal.mood] ?? 0) + delta },
    intents: { ...profile.intents, [signal.intent]: (profile.intents[signal.intent] ?? 0) + delta },
    quotes: Object.fromEntries(entries.slice(0, PROFILE_LIMIT)),
    updatedAt: signal.at,
  };
}

/** Validate untrusted stored data (localStorage / Firestore) into a profile. */
export function parseMoodProfile(value: unknown): MoodProfile {
  if (!value || typeof value !== 'object') return { ...EMPTY_MOOD_PROFILE };
  const data = value as Record<string, unknown>;
  const numbers = (source: unknown, allowed: (key: string) => boolean) => {
    const out: Record<string, number> = {};
    if (source && typeof source === 'object') {
      for (const [key, count] of Object.entries(source)) {
        if (allowed(key) && typeof count === 'number' && Number.isFinite(count)) out[key] = clamp(count, -1000, 1000);
      }
    }
    return out;
  };
  return {
    moods: numbers(data.moods, isMood),
    intents: numbers(data.intents, isIntent),
    quotes: Object.fromEntries(Object.entries(numbers(data.quotes, (key) => /^[a-z]+-\d{2}$/.test(key))).slice(0, PROFILE_LIMIT)),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt.slice(0, 40) : '',
  };
}
