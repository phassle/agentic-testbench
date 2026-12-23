// Makes examples/demo-shop/report.html again from the files beside it. With --check it only compares.
import { mkdtempSync, cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { measurements, openPoints, report, state } from '../kit/review.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const example = join(root, 'examples/demo-shop');
const work = mkdtempSync(join(tmpdir(), 'example-'));
cpSync(example, work, { recursive: true });
const s = state(join(root, 'demo'), work);
const open = [...s.problems, ...openPoints(s)];
const html = readFileSync(report(join(root, 'kit'), work, 'small-shop', s, s.plan.finishedAt, measurements(example)), 'utf8');
rmSync(work, { recursive: true });
if (open.length) {
  console.error(`The example is not a finished review:\n- ${open.join('\n- ')}`);
  process.exit(1);
}
const file = join(example, 'report.html');
if (!process.argv.includes('--check')) writeFileSync(file, html);
else if (readFileSync(file, 'utf8') !== html) {
  console.error('examples/demo-shop/report.html is old. Run: node examples/build.mjs');
  process.exit(1);
}
