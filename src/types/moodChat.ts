import type { Topic } from '../lib/quoteTopics';

export const MOODS =['calm', 'anxious', 'unmotivated', 'grateful', 'heartbroken', 'hopeful', 'angry', 'lonely', 'proud', 'overwhelmed'] as const;
export type Mood = (typeof MOODS)[number];

export const INTENTS = ['comfort', 'push', 'perspective'] as const;
export type Intent = (typeof INTENTS)[number];

export const QUOTE_LENGTHS = ['short', 'medium', 'long'] as const;
export type QuoteLength = (typeof QUOTE_LENGTHS)[number];

export type ClosedQuoteStatus = 'draft' | 'reviewed' | 'approved';

export interface ClosedQuote {
  id: string;
  text: string;
  moods: Mood[];
  intent: Intent;
  length: QuoteLength;
  status: ClosedQuoteStatus;
  /** Everyday topics this quote speaks to (1-3); absent means generic. See src/lib/quoteTopics.ts. */
  topics?: Topic[];
}

export type MoodSignalAction = 'saved' | 'skipped';

export interface MoodSignal {
  quoteId: string;
  mood: Mood;
  intent: Intent;
  action: MoodSignalAction;
  at: string;
}

/** Aggregated learning data. Kept small so it fits in one private document. */
export interface MoodProfile {
  moods: Partial<Record<Mood, number>>;
  intents: Partial<Record<Intent, number>>;
  quotes: Record<string, number>;
  updatedAt: string;
}

export interface OpenQuoteRequest {
  text: string;
  mood?: Mood;
  intent?: Intent;
  tone?: 'softer' | 'stronger' | 'shorter' | 'default';
}

export interface OpenQuoteResult {
  text: string;
}
