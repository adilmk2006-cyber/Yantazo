/**
 * npm run verify:case -- <case id | all>
 * Runs the case verifier and prints a report: coverage of the murder window,
 * eliminations and contradictions. Exits with 1 if any case fails.
 * The TypeScript sources are bundled on the fly with esbuild (already a build
 * dependency), so no extra tooling is needed.
 */
import { buildSync } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = process.argv[2];
if (!arg) {
  console.error('usage: npm run verify:case -- <case id | all>');
  process.exit(2);
}
const dir = mkdtempSync(join(tmpdir(), 'mv-verify-'));
const entry = join(dir, 'entry.ts');
writeFileSync(
  entry,
  `export { CASES } from ${JSON.stringify(join(process.cwd(), 'src/mysteries/cases'))};\nexport { caseReport } from ${JSON.stringify(join(process.cwd(), 'src/mysteries/report'))};\n`,
);
const out = join(dir, 'verify.mjs');
buildSync({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error' });
const { CASES, caseReport } = await import(pathToFileURL(out).href);
const chosen = arg === 'all' ? CASES : CASES.filter((c) => c.id === arg);
if (!chosen.length) {
  console.error(`no case "${arg}" — known: ${CASES.map((c) => c.id).join(', ')}`);
  process.exit(2);
}
let ok = true;
for (const c of chosen) {
  const r = caseReport(c);
  ok &&= r.ok;
  console.log(r.text + '\n');
}
process.exit(ok ? 0 : 1);
