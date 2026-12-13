// Regenerates docs/closed-quotes-review.md from the closed library.
import { writeFileSync } from 'node:fs';
import { CLOSED_QUOTES } from '../src/lib/closedQuotes';
import { INTENTS, MOODS } from '../src/types/moodChat';

const rows = CLOSED_QUOTES.map((q) => `| ${q.id} | ${q.moods.join(', ')} | ${q.intent} | ${q.length} | ${q.status} | ${q.text.replace(/\|/g, '\\|')} |`);
const reviewed = CLOSED_QUOTES.filter((q) => q.status === 'reviewed').length;
const cells = MOODS.map((mood) => `| ${mood} | ${INTENTS.map((intent) => CLOSED_QUOTES.filter((q) => q.moods[0] === mood && q.intent === intent).length).join(' | ')} |`);

writeFileSync('docs/closed-quotes-review.md', `# Closed quotes: library for review

${CLOSED_QUOTES.length} original quotes, ${reviewed} with status \`reviewed\` (edited by the lead agent on behalf of the owner, who asked for them to be made suitable). The owner can still cut or reword any row: edit \`src/lib/closedQuotes.ts\` and keep the id of any row you change, then run \`npm run docs:quotes\`.

Coverage by primary mood and intent:

| mood | ${INTENTS.join(' | ')} |
| --- | --- | --- | --- |
${cells.join('\n')}

| id | mood | intent | length | status | text |
| --- | --- | --- | --- | --- | --- |
${rows.join('\n')}
`, 'utf8');
console.log(`Wrote ${rows.length} rows`);
