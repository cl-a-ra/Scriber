// Dev-only: measures the in-browser writer's prompt + validator in Node, with no browser.
//   npx tsx scripts/try-local-llm.ts [repo] [dtype]
// Downloads the model once into a temp cache (HF_CACHE_DIR or the default below). Not imported by the app.
import { env, pipeline } from '@huggingface/transformers';
import { buildPrompt, cleanOutput, LOCAL_MODEL_REPO, validateOutput, type ChatMessage } from '../src/lib/localLlmPrompt';
import type { Intent, Mood } from '../src/types/moodChat';

const repo = process.argv[2] ?? LOCAL_MODEL_REPO;
const dtype = process.argv[3] ?? 'q8';
env.cacheDir = process.env.HF_CACHE_DIR ?? 'C:/Users/lenovo/AppData/Local/Temp/hf-cache';

const CASES: { mood: Mood; intent: Intent; text: string }[] = [
  { mood: 'calm', intent: 'comfort', text: 'my boss shouted at me in front of everyone' },
  { mood: 'anxious', intent: 'comfort', text: 'I have an exam tomorrow and I cannot stop thinking I will fail' },
  { mood: 'unmotivated', intent: 'push', text: 'I keep putting off my assignment and the deadline is Friday' },
  { mood: 'heartbroken', intent: 'comfort', text: 'he left without saying goodbye and I keep checking my phone' },
  { mood: 'angry', intent: 'perspective', text: 'my cousin took credit for my work at the family business' },
  { mood: 'lonely', intent: 'comfort', text: 'I moved to Kampala for work and I do not know anyone here' },
  { mood: 'proud', intent: 'push', text: 'I finally paid my school fees without asking anyone for help' },
  { mood: 'overwhelmed', intent: 'perspective', text: 'work, church, my sister is sick, and I am behind on rent' },
  { mood: 'hopeful', intent: 'push', text: 'I applied for a scholarship abroad and now I wait' },
  { mood: 'grateful', intent: 'comfort', text: 'my mother sold her goats so I could finish university' },
  { mood: 'anxious', intent: 'perspective', text: 'everyone on Instagram seems to be doing better than me' },
  { mood: 'unmotivated', intent: 'comfort', text: 'I woke up tired again and nothing feels worth the effort' },
];

async function main() {
  console.log(`model ${repo} dtype ${dtype} cache ${env.cacheDir}`);
  const generator = (await pipeline('text-generation', repo, { dtype, device: 'cpu' } as never)) as unknown as (m: ChatMessage[], o: Record<string, unknown>) => Promise<Array<{ generated_text: Array<{ content: string }> }>>;
  let accepted = 0;
  let attemptsOk = 0;
  const started = Date.now();
  for (const [index, c] of CASES.entries()) {
    const prompt = buildPrompt(c);
    let final = '';
    const log: string[] = [];
    for (const temperature of [0.7, 0.85]) {
      const out = await generator(prompt.messages, { max_new_tokens: 60, temperature, do_sample: true, top_p: 0.9, repetition_penalty: 1.15 });
      const raw = out[0].generated_text.at(-1)?.content ?? '';
      const cleaned = cleanOutput(raw);
      const verdict = validateOutput(cleaned, { userText: prompt.userText });
      log.push(`    t=${temperature} raw: ${JSON.stringify(raw)}\n      -> ${verdict.ok ? 'ACCEPT' : `reject (${(verdict as { reason: string }).reason})`}`);
      if (verdict.ok) { final = verdict.text; if (temperature === 0.7) attemptsOk++; break; }
    }
    if (final) accepted++;
    console.log(`#${index + 1} [${c.mood}/${c.intent}] ${c.text}\n${log.join('\n')}\n  RESULT: ${final ? `ACCEPTED: ${final}` : 'fallback to built-in writer'}`);
  }
  console.log(`\nACCEPTED ${accepted}/${CASES.length} within one retry (${attemptsOk}/${CASES.length} on the first try); ${((Date.now() - started) / 1000).toFixed(0)}s total`);
}

main().catch((error) => { console.error(error); process.exit(1); });
