import type { Intent, Mood } from '../types/moodChat';

// DRAFT TEMPLATES FOR CLARA TO REVIEW (status: draft, see docs/composer-templates-review.md).
// These are the mirroring openings for the built-in "Write one for me" writer. Each one is
// filled with a few of the user's own words, then followed by a closing line from closedQuotes.ts.
//
// Slots (the writer swaps the person around, so "my boss" becomes "your boss"):
//   {Clause}  the user's situation as a short clause, capitalised at the start of a sentence
//   {clause}  the same clause in lower case, for use mid-sentence
//   {Topic}   one or two key words from the user's text ("your boss"), capitalised
//   {topic}   the same, lower case
// Every template must read well whatever the clause is, past or present, so keep the
// reaction general. Keep openings short: the closing line carries the rest.

export const COMPOSER_TEMPLATES_STATUS = 'draft' as const;

type Row = Record<Intent, string[]>;

/** Openings that echo a short clause of what the user said. 6 per mood and intent. */
export const CLAUSE_OPENINGS: Record<Mood, Row> = {
  calm: {
    comfort: [
      '{Clause}. Notice how good that feels, and do not rush past it.',
      'Look at that: {clause}. You are allowed to simply enjoy it.',
      '{Clause}. Let your shoulders drop a little.',
      'It is a gift when {clause}. Receive it softly.',
      'Here is what I heard: {clause}. That sounds like a gentle hour.',
      'Not every day gives you this: {clause}. Rest inside it.',
    ],
    push: [
      '{Clause}. Good, now spend that calm on one small thing you have been avoiding.',
      'With a clear head, and since {clause}, this is a good time to choose.',
      '{Clause}. Use this stillness to start something.',
      'When {clause}, you can finally think straight. So think.',
      'Calm like this is rare: {clause}. Do not waste it scrolling.',
      'You said {clause}. That is a steady place to take a first step from.',
    ],
    perspective: [
      '{Clause}. Peace does not need a reason to be real.',
      '{Clause}, and nothing has to be fixed right now.',
      'Notice it: {clause}. Ordinary moments are not small.',
      'It is easy to miss when {clause}, because nothing is shouting for you.',
      '{Clause}. Quiet is not the same as empty.',
      'You described it plainly: {clause}. Plain things are often the truest.',
    ],
  },
  anxious: {
    comfort: [
      '{Clause}. No wonder your chest is tight.',
      'Of course you are on edge: {clause}.',
      'Hear this: {clause}. Your worry is not silly.',
      '{Clause}, and your body noticed before you did. Be soft with it.',
      'It is a lot to hold when {clause}. You are allowed to put some of it down.',
      'You told me {clause}. I hear how loud that is inside.',
    ],
    push: [
      '{Clause}. Fine. Pick one thing you can do in the next ten minutes.',
      'Yes, {clause}. Shaky is allowed, so move anyway, just a little.',
      '{Clause}. Do not solve all of it, only the next small bit.',
      'When {clause}, the mind spins faster than the feet. Let your feet go first.',
      'You said {clause}. Write down what is actually yours to handle today.',
      '{Clause}. Breathe out slowly, then take one step.',
    ],
    perspective: [
      '{Clause}. Your mind is rehearsing, and rehearsal is not the real show.',
      'It feels certain that {clause}, but feeling certain is not knowing.',
      '{Clause}. That is the story right now, not the ending.',
      'Worry says {clause}. Worry also exaggerates.',
      'Look at it from a step back: {clause}. It is one moment, not your whole life.',
      '{Clause}, and you have walked through hard days before.',
    ],
  },
  unmotivated: {
    comfort: [
      '{Clause}. That sounds draining, and you are not lazy for feeling it.',
      'Some days are heavy: {clause}. Be kind to yourself about it.',
      '{Clause}. It makes sense that the energy is low.',
      'It is hard to want anything when {clause}. That is human, not a flaw.',
      'You told me {clause}. You do not have to fix it all today.',
      '{Clause}, and still you showed up here. That counts.',
    ],
    push: [
      '{Clause}. Do the smallest version of the thing anyway.',
      'Yes, {clause}. Ten minutes, a messy start, that is all I am asking.',
      '{Clause}. Do not wait to feel ready. Begin badly.',
      'When {clause}, motivation hides. Start, and it usually follows you in.',
      'You said {clause}. Pick one tiny task and finish only that.',
      '{Clause}. Stand up, drink water, open the thing.',
    ],
    perspective: [
      '{Clause}. Flat days are weather, not who you are.',
      'It looks like {clause}. That can mean you are tired, not finished.',
      '{Clause}. Maybe you are not unmotivated, maybe you are unsure.',
      'Ask what is underneath when {clause}. Often it is rest, food or fear.',
      '{Clause}, and the dream is still there, only waiting.',
      'Notice it: {clause}. A slow season is still a season.',
    ],
  },
  grateful: {
    comfort: [
      '{Clause}. Let that warmth stay a little longer.',
      'How lovely that {clause}. You are allowed to enjoy it fully.',
      '{Clause}. Say thank you slowly, and mean it.',
      'It is good to pause when {clause}. This is worth holding.',
      'You told me {clause}. I am glad you noticed.',
      '{Clause}. Keep this one in a safe pocket.',
    ],
    push: [
      '{Clause}. Now let it move you to do something kind with it.',
      'Since {clause}, tell the person who helped. Today, not someday.',
      '{Clause}. Use this good feeling as fuel for the next step.',
      'When {clause}, your hands are full of good. Share some of it.',
      'You said {clause}. Write it down so you can find it on a hard day.',
      '{Clause}. Gratitude is lovely, and it is even better when it acts.',
    ],
    perspective: [
      '{Clause}. Good things are real even when hard things are too.',
      'It is quietly powerful that {clause}. Small mercies add up.',
      '{Clause}. Notice that you can hold thanks and tiredness together.',
      'Look at it: {clause}. You did not get here alone.',
      '{Clause}, and that is worth more than it looks.',
      'You described it simply: {clause}. Simple blessings are still blessings.',
    ],
  },
  heartbroken: {
    comfort: [
      '{Clause}. I am so sorry. That kind of hurt is real.',
      'It makes sense that this aches: {clause}.',
      '{Clause}. You do not have to be strong right now.',
      'When {clause}, tears are not weakness. They are love with nowhere to go.',
      'You told me {clause}. Take your time with it.',
      '{Clause}. Be gentle with the heart that is still learning to cope.',
    ],
    push: [
      '{Clause}. Eat something, drink water, and sleep if you can. Start there.',
      'Yes, {clause}. Message one friend who will simply sit with you.',
      '{Clause}. Do not decide your whole future tonight. Decide tonight.',
      'When {clause}, the body needs care first. Give it that.',
      'You said {clause}. Put the phone down, step outside, and breathe.',
      '{Clause}. Grieve it properly, then let one small good thing in.',
    ],
    perspective: [
      '{Clause}. That hurts because it mattered, not because you were foolish.',
      'It feels endless that {clause}, but pain like this does shift with time.',
      '{Clause}. Losing someone does not cancel what you gave.',
      'Look gently at it: {clause}. You are still whole, only bruised.',
      '{Clause}, and your worth did not leave with them.',
      'You said {clause}. Love that ends is still love that happened.',
    ],
  },
  hopeful: {
    comfort: [
      '{Clause}. Hold that little light carefully, it is yours.',
      'How good that {clause}. You are allowed to believe in it.',
      '{Clause}. Let yourself feel the lift.',
      'It is tender to hope when {clause}. Be proud of the courage in that.',
      'You told me {clause}. I hope it comes true, softly and surely.',
      '{Clause}. Breathe it in, this is a good feeling.',
    ],
    push: [
      '{Clause}. Now give that hope a first step today.',
      'Since {clause}, write down the one thing you can do this week.',
      '{Clause}. Hope is best when it has shoes on.',
      'When {clause}, do not wait for permission. Begin.',
      'You said {clause}. Tell one person, so it becomes real.',
      '{Clause}. Make the call, send the message, take the step.',
    ],
    perspective: [
      '{Clause}. Hope is not naive, it is a choice made with open eyes.',
      'It is brave that {clause}, because you know it might be hard.',
      '{Clause}. Not knowing the ending is exactly what leaves room for good.',
      'Look at it: {clause}. Things have changed for you before.',
      '{Clause}, and that is how every good thing starts.',
      'You described it with hope: {clause}. Keep that voice close.',
    ],
  },
  angry: {
    comfort: [
      '{Clause}. Of course you are angry. That was not fair.',
      'It makes sense that you are upset: {clause}.',
      '{Clause}. Your anger is telling you something matters.',
      'When {clause}, anyone would be furious. You are not too much.',
      'You told me {clause}. I hear you, and you can be angry here.',
      '{Clause}. Let the heat out slowly. You are safe.',
    ],
    push: [
      '{Clause}. Do not send that message tonight. Walk first.',
      'Yes, {clause}. Use that fire, but aim it at something useful.',
      '{Clause}. Breathe, then decide what you actually want.',
      'When {clause}, the first reaction is rarely the best one. Wait an hour.',
      'You said {clause}. Name what you need, calmly, and ask for it.',
      '{Clause}. Move your body, then speak.',
    ],
    perspective: [
      '{Clause}. Anger is often hurt wearing armour.',
      'It stings that {clause}. Ask what boundary was crossed.',
      '{Clause}. Their behaviour says more about them than about you.',
      'Look at it: {clause}. You can be right and still choose how to respond.',
      '{Clause}, and your feelings are valid even if the moment passes.',
      'You said {clause}. Notice what you want most: respect, rest or an apology.',
    ],
  },
  lonely: {
    comfort: [
      '{Clause}. I am here with you right now.',
      'It is heavy when {clause}. Your feelings make sense.',
      '{Clause}. You are not strange for needing people.',
      'When {clause}, the quiet can feel loud. I am glad you said it.',
      'You told me {clause}. You do not have to carry that alone tonight.',
      '{Clause}. Wrap yourself in something warm and stay with me a while.',
    ],
    push: [
      '{Clause}. Send one message to one person, even a small hello.',
      'Yes, {clause}. Step outside, greet one neighbour, let it be small.',
      '{Clause}. Reach first. Most people are glad when you do.',
      'When {clause}, call someone instead of scrolling. Just two minutes.',
      'You said {clause}. Say yes to the next small invitation.',
      '{Clause}. Go where people are, even if you only sit nearby.',
    ],
    perspective: [
      '{Clause}. Lonely is a feeling, not a fact about you.',
      'It hurts that {clause}, and it often means you want closeness, which is healthy.',
      '{Clause}. Being alone and being unloved are not the same thing.',
      'Look at it: {clause}. Many people around you feel it too and hide it.',
      '{Clause}, and that does not mean nobody cares.',
      'You said {clause}. This season is not the whole story.',
    ],
  },
  proud: {
    comfort: [
      '{Clause}. Let yourself feel it fully, you earned it.',
      'How wonderful that {clause}. Smile, you have every right.',
      '{Clause}. Do not shrink this. Enjoy it.',
      'It took work to get here: {clause}. Take a proud breath.',
      'You told me {clause}. I am proud of you too.',
      '{Clause}. Sit with this one for a while.',
    ],
    push: [
      '{Clause}. Great, now write down what made it work.',
      'Since {clause}, aim a little higher. You can.',
      '{Clause}. Celebrate tonight, then choose your next goal.',
      'When {clause}, you have proof you can do hard things. Use it.',
      'You said {clause}. Tell someone who cheered for you.',
      '{Clause}. Keep the momentum, take the next small step.',
    ],
    perspective: [
      '{Clause}. Notice the person who showed up for this.',
      'It matters that {clause}, even if nobody clapped.',
      '{Clause}. Pride is not arrogance, it is honesty about your effort.',
      'Look at it: {clause}. The old you would hardly believe it.',
      '{Clause}, and it came from many small days, not one.',
      'You described it: {clause}. That is a win, whatever size it is.',
    ],
  },
  overwhelmed: {
    comfort: [
      '{Clause}. No wonder you are exhausted.',
      'It is too much when {clause}. You are not failing, you are full.',
      '{Clause}. Put one thing down, just for tonight.',
      'When {clause}, your mind is carrying a whole market. Breathe.',
      'You told me {clause}. You are allowed to pause.',
      '{Clause}. Be kind to the person doing all of this.',
    ],
    push: [
      '{Clause}. Write it all down, then circle only the first thing.',
      'Yes, {clause}. Do one thing, the smallest, and ignore the rest for now.',
      '{Clause}. Ask someone for help with one piece.',
      'When {clause}, shrink the day. What must happen before sleep?',
      'You said {clause}. Set a timer for ten minutes and start one task.',
      '{Clause}. Not everything today. Just the next thing.',
    ],
    perspective: [
      '{Clause}. A full plate does not mean you are doing it wrong.',
      'It feels endless that {clause}, but the list is longer than the real emergencies.',
      '{Clause}. Not everything on your list is yours to carry.',
      'Look at it: {clause}. Things feel biggest when you are tired.',
      '{Clause}, and tomorrow you can sort it with fresher eyes.',
      'You said {clause}. Overwhelm is a signal to simplify, not to quit.',
    ],
  },
};

/**
 * Openings that echo one key word (a common noun such as "your boss" or "exams"), for text with
 * no clean clause. 3 per mood. Written to read well for singular and plural words alike.
 */
export const TOPIC_OPENINGS: Record<Mood, string[]> = {
  calm: [
    'With {topic} in the picture, this quiet looks like a good place to rest.',
    'Even with {topic} around, you found a soft moment. Keep it.',
    'Thinking about {topic}, you still found some calm. Let it stay.',
  ],
  anxious: [
    'With {topic} on your mind, it makes sense that you feel on edge.',
    'Worrying about {topic} is a sign that you care, not a sign you are weak.',
    'It is hard when {topic} keeps circling in your head. Breathe with me.',
  ],
  unmotivated: [
    'With {topic} sitting there, no wonder it is hard to start.',
    'The energy is low and {topic} still needs you. That happens to everyone.',
    'It is tiring to think about {topic} when you feel flat.',
  ],
  grateful: [
    'Thank you for sharing {topic}. It sounds like something worth holding.',
    'When it comes to {topic}, that warmth shows. Let it sink in.',
    'Be glad about {topic}, out loud if you can.',
  ],
  heartbroken: [
    'I am sorry about {topic}. That kind of hurt is real.',
    'Go gently with yourself when you think of {topic}.',
    'It makes sense that thoughts of {topic} ache. It mattered.',
  ],
  hopeful: [
    'With {topic} ahead of you, it is good that you still have hope.',
    'Hoping about {topic} takes courage, and you have it.',
    'There is something brave in looking at {topic} with hope.',
  ],
  angry: [
    'With {topic} in the way, of course you are angry.',
    'Your anger about {topic} is telling you something mattered.',
    'It is fair to be upset about {topic}. Say it here.',
  ],
  lonely: [
    'With {topic} on your mind, the room can feel very quiet. I am here.',
    'Feeling alone around {topic} is heavy. You do not have to hold it by yourself.',
    'It hurts to feel apart from people over {topic}.',
  ],
  proud: [
    'It is good to feel proud about {topic}. Own it.',
    'Whatever the story with {topic}, you showed up for it, and that counts.',
    'Thinking about {topic}, take a proud breath. You have earned it.',
  ],
  overwhelmed: [
    'With {topic} on top of everything, no wonder you are full.',
    'Carrying {topic} as well as everything else would tire anyone.',
    'It is a lot to deal with {topic} on a busy day.',
  ],
};
