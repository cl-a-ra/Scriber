// Regenerates docs/composer-templates-review.md from src/lib/composerTemplates.ts.
import { writeFileSync } from 'node:fs';
import { CLAUSE_OPENINGS, TOPIC_OPENINGS } from '../src/lib/composerTemplates';
import { INTENTS, MOODS } from '../src/types/moodChat';

const esc = (text: string) => text.replace(/\|/g, '\|');
const clauseRows = MOODS.flatMap((mood) => INTENTS.flatMap((intent) => CLAUSE_OPENINGS[mood][intent].map((text, index) => `| ${mood}-${intent}-${index + 1} | ${mood} | ${intent} | ${esc(text)} |`)));
const topicRows = MOODS.flatMap((mood) => TOPIC_OPENINGS[mood].map((text, index) => `| ${mood}-topic-${index + 1} | ${mood} | ${esc(text)} |`));

writeFileSync('docs/composer-templates-review.md', `# Built-in writer: draft opening templates for Clara to review

The built-in "Write one for me" writer has no AI. It reflects a few of the user's own words in one of these openings, then adds a closing line from \`docs/closed-quotes-review.md\`. All strings are status: draft. Edit or delete them in \`src/lib/composerTemplates.ts\`, then run \`npm run docs:composer\`.

Slots: \`{Clause}\` / \`{clause}\` = a short clause of the user's words with I/my/me turned into you/your (at most 9 words); \`{Topic}\` / \`{topic}\` = one everyday noun such as "your boss" or "exams". Each template must read well whatever the words are, past or present.

## Clause openings (${clauseRows.length})

| id | mood | intent | template |
| --- | --- | --- | --- |
${clauseRows.join('\n')}

## Topic openings (${topicRows.length})

| id | mood | template |
| --- | --- | --- |
${topicRows.join('\n')}
`, 'utf8');
console.log(`Wrote ${clauseRows.length} clause + ${topicRows.length} topic rows`);
