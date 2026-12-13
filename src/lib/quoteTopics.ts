// Everyday topics for matching what a person typed to the reviewed closed quotes.
// Pure keyword matching: no model, no network, and the text is never stored or logged.

export const TOPICS = [
  'work', 'school', 'money', 'family', 'romance', 'friends', 'future',
  'rest', 'comparison', 'waiting', 'fairness', 'change', 'bigday', 'selfworth',
] as const;
export type Topic = (typeof TOPICS)[number];

/**
 * Words and stems people use, suited to everyday Ugandan English.
 * A word of 5+ letters matches any token that starts with it ("interview" matches "interviews").
 * A shorter word, or one ending in "$", must match the whole token. A phrase (with a space) matches as written.
 */
export const TOPIC_WORDS: Record<Topic, string[]> = {
  work: ['work', 'job', 'boss', 'colleague', 'coworker', 'co-worker', 'office', 'salary', 'promotion', 'promoted', 'career', 'shift$', 'deadline', 'client', 'customer', 'employ', 'hustle', 'business', 'manager', 'supervisor', 'workplace', 'intern', 'fired', 'resign', 'overtime', 'task'],
  school: ['school', 'fees', 'exam', 'campus', 'universit', 'class$', 'classes', 'lecture', 'lecturer', 'course$', 'coursework', 'assignment', 'student', 'study', 'studying', 'grade', 'degree', 'semester', 'term$', 'uace', 'uce', 'ple$', 'dissertation', 'thesis', 'teacher', 'revision', 'retake', 'graduat', 'homework', 'tuition', 'makerere'],
  money: ['money', 'rent', 'broke', 'debt', 'loan', 'cash', 'pay$', 'paid', 'afford', 'poor', 'expensive', 'budget', 'saving', 'savings', 'shillings', 'ugx', 'bills', 'sacco', 'mobile money', 'momo', 'airtime', 'bank', 'income', 'finances', 'financial', 'sold', 'borrow'],
  family: ['family', 'mother', 'mum$', 'mom$', 'mama', 'mummy', 'father', 'dad$', 'daddy', 'papa', 'parent', 'sister', 'brother', 'auntie', 'aunt$', 'uncle', 'cousin', 'grandma', 'grandmother', 'grandpa', 'grandfather', 'jajja', 'siblings', 'relatives', 'in-law', 'home$', 'village', 'child', 'children', 'daughter', 'son$', 'baby', 'sacrific', 'goats', 'clan'],
  romance: ['boyfriend', 'girlfriend', 'partner', 'husband', 'wife', 'fianc', 'relationship', 'dating', 'crush', 'my ex', 'ex$', 'love$', 'loved', 'loving', 'marriage', 'married', 'marry', 'wedding', 'breakup', 'broke up', 'cheat', 'situationship', 'boo$', 'dump', 'him$', 'proposal'],
  friends: ['friend', 'friends', 'bestie', 'roommate', 'neighbour', 'neighbor', 'circle', 'gossip', 'lonely', 'alone', 'left out', 'invite', 'group chat', 'squad', 'people'],
  future: ['future', 'someday', 'one day', 'dream', 'goal', 'plan', 'plans', 'ambition', 'purpose', 'direction', 'where i am going', 'next year', 'five years', 'lost$', 'stuck', 'path$', 'passion', 'vision', 'start over', 'new beginning'],
  rest: ['tired', 'sleep', 'insomnia', 'rest$', 'resting', 'exhaust', 'burnout', 'burnt', 'burned out', 'headache', 'sick', 'unwell', 'ill$', 'body', 'health', 'energy', 'fatigue', 'weak', 'hospital', 'cannot sleep', 'overworked', 'break$'],
  comparison: ['compare', 'comparing', 'comparison', 'instagram', 'tiktok', 'facebook', 'whatsapp status', 'social media', 'followers', 'likes$', 'behind', 'everyone else', 'others', 'peers', 'my age', 'ahead of me', 'jealous', 'envy', 'envious', 'influencer', 'online', 'posts', 'status$'],
  waiting: ['waiting', 'wait$', 'waited', 'delay', 'delayed', 'still no', 'no reply', 'no response', 'no answer', 'yet to', 'results', 'pending', 'any day', 'slow', 'when will', 'how long', 'taking forever', 'late$', 'patience', 'patient'],
  fairness: ['credit', 'unfair', 'not fair', 'cheated', 'lied', 'lie$', 'betray', 'disrespect', 'insult', 'blame', 'took my', 'stole', 'steal', 'used me', 'manipulat', 'ungrateful', 'taken for granted', 'bully', 'rude', 'humiliat', 'mocked', 'unappreciated', 'undervalued', 'exploit', 'abuse', 'gossip', 'backstab', 'treated me'],
  change: ['change', 'changing', 'move$', 'moving', 'moved', 'relocat', 'new city', 'new place', 'new job', 'transition', 'leaving', 'goodbye', 'starting over', 'kampala', 'abroad', 'new school', 'begin again', 'adjust', 'different now', 'uncertain', 'unknown', 'ending'],
  bigday: ['interview', 'presentation', 'pitch$', 'exam', 'test$', 'tomorrow', 'big day', 'audition', 'speech', 'defence', 'defense', 'results day', 'appointment', 'meeting', 'deadline', 'tonight', 'next week', 'performance', 'competition', 'trial', 'first day', 'launch', 'nervous', 'butterflies', 'on stage', 'application', 'apply', 'scholarship', 'visa'],
  selfworth: ['not enough', 'worthless', 'useless', 'failure', 'failed', 'fail$', 'ashamed', 'shame', 'embarrass', 'ugly', 'stupid', 'dumb', 'not good enough', 'hate myself', 'self-esteem', 'confidence', 'insecure', 'doubt', 'imposter', 'impostor', 'mistake', 'regret', 'guilt', 'guilty', 'weak', 'unworthy', 'rejected', 'rejection'],
};

const normalise = (input: string) => input.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9'\- ]+/g, ' ').replace(/\s+/g, ' ').trim();

interface Matcher { topic: Topic; exact: Set<string>; prefixes: string[]; phrases: string[] }

function buildMatchers(): Matcher[] {
  return TOPICS.map((topic) => {
    const exact = new Set<string>();
    const prefixes: string[] = [];
    const phrases: string[] = [];
    for (const raw of TOPIC_WORDS[topic]) {
      if (raw.endsWith('$')) exact.add(raw.slice(0, -1));
      else if (raw.includes(' ')) phrases.push(raw);
      else if (raw.length >= 5) prefixes.push(raw);
      else exact.add(raw);
    }
    return { topic, exact, prefixes, phrases };
  });
}
const MATCHERS = buildMatchers();

/** Number of keyword hits per topic in the text (0 when none). */
export function topicHits(input: string): Partial<Record<Topic, number>> {
  const text = normalise(input);
  if (!text) return {};
  const tokens = text.split(' ');
  const padded = ` ${text} `;
  const hits: Partial<Record<Topic, number>> = {};
  for (const { topic, exact, prefixes, phrases } of MATCHERS) {
    let count = 0;
    for (const token of tokens) {
      if (exact.has(token) || prefixes.some((prefix) => token.startsWith(prefix))) count += 1;
    }
    for (const phrase of phrases) if (padded.includes(` ${phrase} `) || padded.includes(` ${phrase}`)) count += 1;
    if (count) hits[topic] = count;
  }
  return hits;
}

/**
 * Topics found in what the person wrote, strongest first (at most `limit`).
 * Case-insensitive, stem based. The text is only read, never stored or logged.
 */
export function detectTopics(input: string, limit = 3): Topic[] {
  const hits = topicHits(input);
  const order = new Map(TOPICS.map((topic, index) => [topic, index] as const));
  return (Object.keys(hits) as Topic[])
    .sort((a, b) => (hits[b] ?? 0) - (hits[a] ?? 0) || (order.get(a) ?? 0) - (order.get(b) ?? 0))
    .slice(0, limit);
}

export function isTopic(value: unknown): value is Topic {
  return typeof value === 'string' && (TOPICS as readonly string[]).includes(value);
}
