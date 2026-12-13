// Writes train.jsonl and val.jsonl (chat format) from the reviewed closed library.
// Usage: npm run export:finetune [-- <out-dir>]   (default: exports/, which is gitignored)
// Pure logic lives in src/lib/finetuneExport.ts so it can be tested.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CLOSED_QUOTES } from '../src/lib/closedQuotes';
import { buildExamples, datasetStats, formatStats, splitExamples, toJsonl } from '../src/lib/finetuneExport';

const outDir = process.argv.slice(2).find((arg) => !arg.startsWith('--')) ?? 'exports';
const examples = buildExamples(CLOSED_QUOTES);
const { train, val } = splitExamples(examples);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'train.jsonl'), toJsonl(train), 'utf8');
writeFileSync(join(outDir, 'val.jsonl'), toJsonl(val), 'utf8');

console.log(`Wrote ${join(outDir, 'train.jsonl')} and ${join(outDir, 'val.jsonl')} (reviewed quotes only)`);
console.log(formatStats('all', datasetStats(examples)));
console.log(formatStats('train', datasetStats(train)));
console.log(formatStats('val', datasetStats(val)));
