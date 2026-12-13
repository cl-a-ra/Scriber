// Safety check for the mood chat. When someone writes about harming themselves, they get a
// plain, caring message and not a quote: no Save button, nothing fed to the learning profile.

const CRISIS = /\b(suicid\w*|kill(?:ing)? myself|end(?:ing)? (?:my life|it all)|take my (?:own )?life|taking my (?:own )?life|(?:do not|don'?t|dont) want to (?:live|be here|be alive|wake up)|want to die|wanna die|wish i (?:was|were) (?:dead|never born)|better off dead|no reason to live|(?:hurt|harm|cut|cutting|hurting|harming) myself|self[- ]?harm\w*|overdos\w+ on purpose|better off without me|(?:can'?t|cannot|can not) (?:(?:go on|keep going)(?=\s*(?:$|[.,!?;:\-]|anymore|any ?(?:more|longer)|much longer|like this|this way|living|without))|take (?:it|this) anymore)|no point (?:in )?(?:living|going on)|(?:i am|i'm|im) done with (?:life|(?:everything|it all)(?=\s*(?:$|[.,!?;:\-]))))\b/i;

/** True when the text signals thoughts of suicide or self-harm. */
export function detectCrisis(input: string): boolean {
  return CRISIS.test(input.replace(/[‘’]/g, "'"));
}

/** The first box (free-text quote topic): the caring message when it signals crisis, otherwise null. */
export function screenFirstBox(input: string): string | null {
  return detectCrisis(input) ? CRISIS_MESSAGE : null;
}

// No phone numbers on purpose: they change, and a wrong number is worse than none.
export const CRISIS_MESSAGE = 'I am really glad you told me. You matter, and what you are feeling deserves a real person, not a quote. Please reach out now to someone you trust, a family member or a friend, or call a local helpline, and tell them how heavy it is. If you are in danger right now, contact your local emergency services or go to the nearest clinic or hospital. You do not have to carry this alone.';
