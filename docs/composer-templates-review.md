# Built-in writer: draft opening templates for Clara to review

The built-in "Write one for me" writer has no AI. It reflects a few of the user's own words in one of these openings, then adds a closing line from `docs/closed-quotes-review.md`. All strings are status: draft. Edit or delete them in `src/lib/composerTemplates.ts`, then run `npm run docs:composer`.

Slots: `{Clause}` / `{clause}` = a short clause of the user's words with I/my/me turned into you/your (at most 9 words); `{Topic}` / `{topic}` = one everyday noun such as "your boss" or "exams". Each template must read well whatever the words are, past or present.

## Clause openings (180)

| id | mood | intent | template |
| --- | --- | --- | --- |
| calm-comfort-1 | calm | comfort | {Clause}. Notice how good that feels, and do not rush past it. |
| calm-comfort-2 | calm | comfort | Look at that: {clause}. You are allowed to simply enjoy it. |
| calm-comfort-3 | calm | comfort | {Clause}. Let your shoulders drop a little. |
| calm-comfort-4 | calm | comfort | It is a gift when {clause}. Receive it softly. |
| calm-comfort-5 | calm | comfort | Here is what I heard: {clause}. That sounds like a gentle hour. |
| calm-comfort-6 | calm | comfort | Not every day gives you this: {clause}. Rest inside it. |
| calm-push-1 | calm | push | {Clause}. Good, now spend that calm on one small thing you have been avoiding. |
| calm-push-2 | calm | push | With a clear head, and since {clause}, this is a good time to choose. |
| calm-push-3 | calm | push | {Clause}. Use this stillness to start something. |
| calm-push-4 | calm | push | When {clause}, you can finally think straight. So think. |
| calm-push-5 | calm | push | Calm like this is rare: {clause}. Do not waste it scrolling. |
| calm-push-6 | calm | push | You said {clause}. That is a steady place to take a first step from. |
| calm-perspective-1 | calm | perspective | {Clause}. Peace does not need a reason to be real. |
| calm-perspective-2 | calm | perspective | {Clause}, and nothing has to be fixed right now. |
| calm-perspective-3 | calm | perspective | Notice it: {clause}. Ordinary moments are not small. |
| calm-perspective-4 | calm | perspective | It is easy to miss when {clause}, because nothing is shouting for you. |
| calm-perspective-5 | calm | perspective | {Clause}. Quiet is not the same as empty. |
| calm-perspective-6 | calm | perspective | You described it plainly: {clause}. Plain things are often the truest. |
| anxious-comfort-1 | anxious | comfort | {Clause}. No wonder your chest is tight. |
| anxious-comfort-2 | anxious | comfort | Of course you are on edge: {clause}. |
| anxious-comfort-3 | anxious | comfort | Hear this: {clause}. Your worry is not silly. |
| anxious-comfort-4 | anxious | comfort | {Clause}, and your body noticed before you did. Be soft with it. |
| anxious-comfort-5 | anxious | comfort | It is a lot to hold when {clause}. You are allowed to put some of it down. |
| anxious-comfort-6 | anxious | comfort | You told me {clause}. I hear how loud that is inside. |
| anxious-push-1 | anxious | push | {Clause}. Fine. Pick one thing you can do in the next ten minutes. |
| anxious-push-2 | anxious | push | Yes, {clause}. Shaky is allowed, so move anyway, just a little. |
| anxious-push-3 | anxious | push | {Clause}. Do not solve all of it, only the next small bit. |
| anxious-push-4 | anxious | push | When {clause}, the mind spins faster than the feet. Let your feet go first. |
| anxious-push-5 | anxious | push | You said {clause}. Write down what is actually yours to handle today. |
| anxious-push-6 | anxious | push | {Clause}. Breathe out slowly, then take one step. |
| anxious-perspective-1 | anxious | perspective | {Clause}. Your mind is rehearsing, and rehearsal is not the real show. |
| anxious-perspective-2 | anxious | perspective | It feels certain that {clause}, but feeling certain is not knowing. |
| anxious-perspective-3 | anxious | perspective | {Clause}. That is the story right now, not the ending. |
| anxious-perspective-4 | anxious | perspective | Worry says {clause}. Worry also exaggerates. |
| anxious-perspective-5 | anxious | perspective | Look at it from a step back: {clause}. It is one moment, not your whole life. |
| anxious-perspective-6 | anxious | perspective | {Clause}, and you have walked through hard days before. |
| unmotivated-comfort-1 | unmotivated | comfort | {Clause}. That sounds draining, and you are not lazy for feeling it. |
| unmotivated-comfort-2 | unmotivated | comfort | Some days are heavy: {clause}. Be kind to yourself about it. |
| unmotivated-comfort-3 | unmotivated | comfort | {Clause}. It makes sense that the energy is low. |
| unmotivated-comfort-4 | unmotivated | comfort | It is hard to want anything when {clause}. That is human, not a flaw. |
| unmotivated-comfort-5 | unmotivated | comfort | You told me {clause}. You do not have to fix it all today. |
| unmotivated-comfort-6 | unmotivated | comfort | {Clause}, and still you showed up here. That counts. |
| unmotivated-push-1 | unmotivated | push | {Clause}. Do the smallest version of the thing anyway. |
| unmotivated-push-2 | unmotivated | push | Yes, {clause}. Ten minutes, a messy start, that is all I am asking. |
| unmotivated-push-3 | unmotivated | push | {Clause}. Do not wait to feel ready. Begin badly. |
| unmotivated-push-4 | unmotivated | push | When {clause}, motivation hides. Start, and it usually follows you in. |
| unmotivated-push-5 | unmotivated | push | You said {clause}. Pick one tiny task and finish only that. |
| unmotivated-push-6 | unmotivated | push | {Clause}. Stand up, drink water, open the thing. |
| unmotivated-perspective-1 | unmotivated | perspective | {Clause}. Flat days are weather, not who you are. |
| unmotivated-perspective-2 | unmotivated | perspective | It looks like {clause}. That can mean you are tired, not finished. |
| unmotivated-perspective-3 | unmotivated | perspective | {Clause}. Maybe you are not unmotivated, maybe you are unsure. |
| unmotivated-perspective-4 | unmotivated | perspective | Ask what is underneath when {clause}. Often it is rest, food or fear. |
| unmotivated-perspective-5 | unmotivated | perspective | {Clause}, and the dream is still there, only waiting. |
| unmotivated-perspective-6 | unmotivated | perspective | Notice it: {clause}. A slow season is still a season. |
| grateful-comfort-1 | grateful | comfort | {Clause}. Let that warmth stay a little longer. |
| grateful-comfort-2 | grateful | comfort | How lovely that {clause}. You are allowed to enjoy it fully. |
| grateful-comfort-3 | grateful | comfort | {Clause}. Say thank you slowly, and mean it. |
| grateful-comfort-4 | grateful | comfort | It is good to pause when {clause}. This is worth holding. |
| grateful-comfort-5 | grateful | comfort | You told me {clause}. I am glad you noticed. |
| grateful-comfort-6 | grateful | comfort | {Clause}. Keep this one in a safe pocket. |
| grateful-push-1 | grateful | push | {Clause}. Now let it move you to do something kind with it. |
| grateful-push-2 | grateful | push | Since {clause}, tell the person who helped. Today, not someday. |
| grateful-push-3 | grateful | push | {Clause}. Use this good feeling as fuel for the next step. |
| grateful-push-4 | grateful | push | When {clause}, your hands are full of good. Share some of it. |
| grateful-push-5 | grateful | push | You said {clause}. Write it down so you can find it on a hard day. |
| grateful-push-6 | grateful | push | {Clause}. Gratitude is lovely, and it is even better when it acts. |
| grateful-perspective-1 | grateful | perspective | {Clause}. Good things are real even when hard things are too. |
| grateful-perspective-2 | grateful | perspective | It is quietly powerful that {clause}. Small mercies add up. |
| grateful-perspective-3 | grateful | perspective | {Clause}. Notice that you can hold thanks and tiredness together. |
| grateful-perspective-4 | grateful | perspective | Look at it: {clause}. You did not get here alone. |
| grateful-perspective-5 | grateful | perspective | {Clause}, and that is worth more than it looks. |
| grateful-perspective-6 | grateful | perspective | You described it simply: {clause}. Simple blessings are still blessings. |
| heartbroken-comfort-1 | heartbroken | comfort | {Clause}. I am so sorry. That kind of hurt is real. |
| heartbroken-comfort-2 | heartbroken | comfort | It makes sense that this aches: {clause}. |
| heartbroken-comfort-3 | heartbroken | comfort | {Clause}. You do not have to be strong right now. |
| heartbroken-comfort-4 | heartbroken | comfort | When {clause}, tears are not weakness. They are love with nowhere to go. |
| heartbroken-comfort-5 | heartbroken | comfort | You told me {clause}. Take your time with it. |
| heartbroken-comfort-6 | heartbroken | comfort | {Clause}. Be gentle with the heart that is still learning to cope. |
| heartbroken-push-1 | heartbroken | push | {Clause}. Eat something, drink water, and sleep if you can. Start there. |
| heartbroken-push-2 | heartbroken | push | Yes, {clause}. Message one friend who will simply sit with you. |
| heartbroken-push-3 | heartbroken | push | {Clause}. Do not decide your whole future tonight. Decide tonight. |
| heartbroken-push-4 | heartbroken | push | When {clause}, the body needs care first. Give it that. |
| heartbroken-push-5 | heartbroken | push | You said {clause}. Put the phone down, step outside, and breathe. |
| heartbroken-push-6 | heartbroken | push | {Clause}. Grieve it properly, then let one small good thing in. |
| heartbroken-perspective-1 | heartbroken | perspective | {Clause}. That hurts because it mattered, not because you were foolish. |
| heartbroken-perspective-2 | heartbroken | perspective | It feels endless that {clause}, but pain like this does shift with time. |
| heartbroken-perspective-3 | heartbroken | perspective | {Clause}. Losing someone does not cancel what you gave. |
| heartbroken-perspective-4 | heartbroken | perspective | Look gently at it: {clause}. You are still whole, only bruised. |
| heartbroken-perspective-5 | heartbroken | perspective | {Clause}, and your worth did not leave with them. |
| heartbroken-perspective-6 | heartbroken | perspective | You said {clause}. Love that ends is still love that happened. |
| hopeful-comfort-1 | hopeful | comfort | {Clause}. Hold that little light carefully, it is yours. |
| hopeful-comfort-2 | hopeful | comfort | How good that {clause}. You are allowed to believe in it. |
| hopeful-comfort-3 | hopeful | comfort | {Clause}. Let yourself feel the lift. |
| hopeful-comfort-4 | hopeful | comfort | It is tender to hope when {clause}. Be proud of the courage in that. |
| hopeful-comfort-5 | hopeful | comfort | You told me {clause}. I hope it comes true, softly and surely. |
| hopeful-comfort-6 | hopeful | comfort | {Clause}. Breathe it in, this is a good feeling. |
| hopeful-push-1 | hopeful | push | {Clause}. Now give that hope a first step today. |
| hopeful-push-2 | hopeful | push | Since {clause}, write down the one thing you can do this week. |
| hopeful-push-3 | hopeful | push | {Clause}. Hope is best when it has shoes on. |
| hopeful-push-4 | hopeful | push | When {clause}, do not wait for permission. Begin. |
| hopeful-push-5 | hopeful | push | You said {clause}. Tell one person, so it becomes real. |
| hopeful-push-6 | hopeful | push | {Clause}. Make the call, send the message, take the step. |
| hopeful-perspective-1 | hopeful | perspective | {Clause}. Hope is not naive, it is a choice made with open eyes. |
| hopeful-perspective-2 | hopeful | perspective | It is brave that {clause}, because you know it might be hard. |
| hopeful-perspective-3 | hopeful | perspective | {Clause}. Not knowing the ending is exactly what leaves room for good. |
| hopeful-perspective-4 | hopeful | perspective | Look at it: {clause}. Things have changed for you before. |
| hopeful-perspective-5 | hopeful | perspective | {Clause}, and that is how every good thing starts. |
| hopeful-perspective-6 | hopeful | perspective | You described it with hope: {clause}. Keep that voice close. |
| angry-comfort-1 | angry | comfort | {Clause}. Of course you are angry. That was not fair. |
| angry-comfort-2 | angry | comfort | It makes sense that you are upset: {clause}. |
| angry-comfort-3 | angry | comfort | {Clause}. Your anger is telling you something matters. |
| angry-comfort-4 | angry | comfort | When {clause}, anyone would be furious. You are not too much. |
| angry-comfort-5 | angry | comfort | You told me {clause}. I hear you, and you can be angry here. |
| angry-comfort-6 | angry | comfort | {Clause}. Let the heat out slowly. You are safe. |
| angry-push-1 | angry | push | {Clause}. Do not send that message tonight. Walk first. |
| angry-push-2 | angry | push | Yes, {clause}. Use that fire, but aim it at something useful. |
| angry-push-3 | angry | push | {Clause}. Breathe, then decide what you actually want. |
| angry-push-4 | angry | push | When {clause}, the first reaction is rarely the best one. Wait an hour. |
| angry-push-5 | angry | push | You said {clause}. Name what you need, calmly, and ask for it. |
| angry-push-6 | angry | push | {Clause}. Move your body, then speak. |
| angry-perspective-1 | angry | perspective | {Clause}. Anger is often hurt wearing armour. |
| angry-perspective-2 | angry | perspective | It stings that {clause}. Ask what boundary was crossed. |
| angry-perspective-3 | angry | perspective | {Clause}. Their behaviour says more about them than about you. |
| angry-perspective-4 | angry | perspective | Look at it: {clause}. You can be right and still choose how to respond. |
| angry-perspective-5 | angry | perspective | {Clause}, and your feelings are valid even if the moment passes. |
| angry-perspective-6 | angry | perspective | You said {clause}. Notice what you want most: respect, rest or an apology. |
| lonely-comfort-1 | lonely | comfort | {Clause}. I am here with you right now. |
| lonely-comfort-2 | lonely | comfort | It is heavy when {clause}. Your feelings make sense. |
| lonely-comfort-3 | lonely | comfort | {Clause}. You are not strange for needing people. |
| lonely-comfort-4 | lonely | comfort | When {clause}, the quiet can feel loud. I am glad you said it. |
| lonely-comfort-5 | lonely | comfort | You told me {clause}. You do not have to carry that alone tonight. |
| lonely-comfort-6 | lonely | comfort | {Clause}. Wrap yourself in something warm and stay with me a while. |
| lonely-push-1 | lonely | push | {Clause}. Send one message to one person, even a small hello. |
| lonely-push-2 | lonely | push | Yes, {clause}. Step outside, greet one neighbour, let it be small. |
| lonely-push-3 | lonely | push | {Clause}. Reach first. Most people are glad when you do. |
| lonely-push-4 | lonely | push | When {clause}, call someone instead of scrolling. Just two minutes. |
| lonely-push-5 | lonely | push | You said {clause}. Say yes to the next small invitation. |
| lonely-push-6 | lonely | push | {Clause}. Go where people are, even if you only sit nearby. |
| lonely-perspective-1 | lonely | perspective | {Clause}. Lonely is a feeling, not a fact about you. |
| lonely-perspective-2 | lonely | perspective | It hurts that {clause}, and it often means you want closeness, which is healthy. |
| lonely-perspective-3 | lonely | perspective | {Clause}. Being alone and being unloved are not the same thing. |
| lonely-perspective-4 | lonely | perspective | Look at it: {clause}. Many people around you feel it too and hide it. |
| lonely-perspective-5 | lonely | perspective | {Clause}, and that does not mean nobody cares. |
| lonely-perspective-6 | lonely | perspective | You said {clause}. This season is not the whole story. |
| proud-comfort-1 | proud | comfort | {Clause}. Let yourself feel it fully, you earned it. |
| proud-comfort-2 | proud | comfort | How wonderful that {clause}. Smile, you have every right. |
| proud-comfort-3 | proud | comfort | {Clause}. Do not shrink this. Enjoy it. |
| proud-comfort-4 | proud | comfort | It took work to get here: {clause}. Take a proud breath. |
| proud-comfort-5 | proud | comfort | You told me {clause}. I am proud of you too. |
| proud-comfort-6 | proud | comfort | {Clause}. Sit with this one for a while. |
| proud-push-1 | proud | push | {Clause}. Great, now write down what made it work. |
| proud-push-2 | proud | push | Since {clause}, aim a little higher. You can. |
| proud-push-3 | proud | push | {Clause}. Celebrate tonight, then choose your next goal. |
| proud-push-4 | proud | push | When {clause}, you have proof you can do hard things. Use it. |
| proud-push-5 | proud | push | You said {clause}. Tell someone who cheered for you. |
| proud-push-6 | proud | push | {Clause}. Keep the momentum, take the next small step. |
| proud-perspective-1 | proud | perspective | {Clause}. Notice the person who showed up for this. |
| proud-perspective-2 | proud | perspective | It matters that {clause}, even if nobody clapped. |
| proud-perspective-3 | proud | perspective | {Clause}. Pride is not arrogance, it is honesty about your effort. |
| proud-perspective-4 | proud | perspective | Look at it: {clause}. The old you would hardly believe it. |
| proud-perspective-5 | proud | perspective | {Clause}, and it came from many small days, not one. |
| proud-perspective-6 | proud | perspective | You described it: {clause}. That is a win, whatever size it is. |
| overwhelmed-comfort-1 | overwhelmed | comfort | {Clause}. No wonder you are exhausted. |
| overwhelmed-comfort-2 | overwhelmed | comfort | It is too much when {clause}. You are not failing, you are full. |
| overwhelmed-comfort-3 | overwhelmed | comfort | {Clause}. Put one thing down, just for tonight. |
| overwhelmed-comfort-4 | overwhelmed | comfort | When {clause}, your mind is carrying a whole market. Breathe. |
| overwhelmed-comfort-5 | overwhelmed | comfort | You told me {clause}. You are allowed to pause. |
| overwhelmed-comfort-6 | overwhelmed | comfort | {Clause}. Be kind to the person doing all of this. |
| overwhelmed-push-1 | overwhelmed | push | {Clause}. Write it all down, then circle only the first thing. |
| overwhelmed-push-2 | overwhelmed | push | Yes, {clause}. Do one thing, the smallest, and ignore the rest for now. |
| overwhelmed-push-3 | overwhelmed | push | {Clause}. Ask someone for help with one piece. |
| overwhelmed-push-4 | overwhelmed | push | When {clause}, shrink the day. What must happen before sleep? |
| overwhelmed-push-5 | overwhelmed | push | You said {clause}. Set a timer for ten minutes and start one task. |
| overwhelmed-push-6 | overwhelmed | push | {Clause}. Not everything today. Just the next thing. |
| overwhelmed-perspective-1 | overwhelmed | perspective | {Clause}. A full plate does not mean you are doing it wrong. |
| overwhelmed-perspective-2 | overwhelmed | perspective | It feels endless that {clause}, but the list is longer than the real emergencies. |
| overwhelmed-perspective-3 | overwhelmed | perspective | {Clause}. Not everything on your list is yours to carry. |
| overwhelmed-perspective-4 | overwhelmed | perspective | Look at it: {clause}. Things feel biggest when you are tired. |
| overwhelmed-perspective-5 | overwhelmed | perspective | {Clause}, and tomorrow you can sort it with fresher eyes. |
| overwhelmed-perspective-6 | overwhelmed | perspective | You said {clause}. Overwhelm is a signal to simplify, not to quit. |

## Topic openings (30)

| id | mood | template |
| --- | --- | --- |
| calm-topic-1 | calm | With {topic} in the picture, this quiet looks like a good place to rest. |
| calm-topic-2 | calm | Even with {topic} around, you found a soft moment. Keep it. |
| calm-topic-3 | calm | Thinking about {topic}, you still found some calm. Let it stay. |
| anxious-topic-1 | anxious | With {topic} on your mind, it makes sense that you feel on edge. |
| anxious-topic-2 | anxious | Worrying about {topic} is a sign that you care, not a sign you are weak. |
| anxious-topic-3 | anxious | It is hard when {topic} keeps circling in your head. Breathe with me. |
| unmotivated-topic-1 | unmotivated | With {topic} sitting there, no wonder it is hard to start. |
| unmotivated-topic-2 | unmotivated | The energy is low and {topic} still needs you. That happens to everyone. |
| unmotivated-topic-3 | unmotivated | It is tiring to think about {topic} when you feel flat. |
| grateful-topic-1 | grateful | Thank you for sharing {topic}. It sounds like something worth holding. |
| grateful-topic-2 | grateful | When it comes to {topic}, that warmth shows. Let it sink in. |
| grateful-topic-3 | grateful | Be glad about {topic}, out loud if you can. |
| heartbroken-topic-1 | heartbroken | I am sorry about {topic}. That kind of hurt is real. |
| heartbroken-topic-2 | heartbroken | Go gently with yourself when you think of {topic}. |
| heartbroken-topic-3 | heartbroken | It makes sense that thoughts of {topic} ache. It mattered. |
| hopeful-topic-1 | hopeful | With {topic} ahead of you, it is good that you still have hope. |
| hopeful-topic-2 | hopeful | Hoping about {topic} takes courage, and you have it. |
| hopeful-topic-3 | hopeful | There is something brave in looking at {topic} with hope. |
| angry-topic-1 | angry | With {topic} in the way, of course you are angry. |
| angry-topic-2 | angry | Your anger about {topic} is telling you something mattered. |
| angry-topic-3 | angry | It is fair to be upset about {topic}. Say it here. |
| lonely-topic-1 | lonely | With {topic} on your mind, the room can feel very quiet. I am here. |
| lonely-topic-2 | lonely | Feeling alone around {topic} is heavy. You do not have to hold it by yourself. |
| lonely-topic-3 | lonely | It hurts to feel apart from people over {topic}. |
| proud-topic-1 | proud | It is good to feel proud about {topic}. Own it. |
| proud-topic-2 | proud | Whatever the story with {topic}, you showed up for it, and that counts. |
| proud-topic-3 | proud | Thinking about {topic}, take a proud breath. You have earned it. |
| overwhelmed-topic-1 | overwhelmed | With {topic} on top of everything, no wonder you are full. |
| overwhelmed-topic-2 | overwhelmed | Carrying {topic} as well as everything else would tire anyone. |
| overwhelmed-topic-3 | overwhelmed | It is a lot to deal with {topic} on a busy day. |
