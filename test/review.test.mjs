import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { LENSES, divide, findingProblems, hash, isCode, measurements, noReview, openPoints, report, start, state } from '../kit/review.mjs';

const kit = join(dirname(fileURLToPath(import.meta.url)), '../kit');
const finding = (more) => ({ id: 'SEC-1', title: 't', lens: 'security', severity: 'high', status: 'confirmed', where: ['a.js:1'], summary: 's', impact: 'i', evidence: 'e', fix: 'f', acceptance: ['a'], foundBy: 'A01', ...more });
const finished = { quietRounds: 1, tasks: [{ title: 'T', findings: ['SEC-1'] }] };

function review({ read = ['a.js', 'b.js'], lenses = LENSES, findings = [finding({ checkedBy: 'C1' })], summary = finished } = {}, change) {
  const root = mkdtempSync(join(tmpdir(), 'review-'));
  const dir = join(root, 'run');
  const files = ['a.js', 'b.js'].map((path) => (writeFileSync(join(root, path), path), { path, lines: 1, hash: hash(path) }));
  start(dir, files);
  writeFileSync(join(dir, 'read/A01.json'), JSON.stringify({ reviewer: 'A01', files: read, lenses }));
  for (const f of findings) writeFileSync(join(dir, `findings/${f.id}.json`), JSON.stringify(f));
  if (summary) writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary));
  change?.(root);
  const s = state(root, dir);
  const html = readFileSync(report(kit, dir, 'x', s), 'utf8');
  rmSync(root, { recursive: true });
  return { problems: s.problems, open: openPoints(s), html };
}

test('a full review is finished', () => assert.deepEqual([review().problems, review().open], [[], []]));
test('each thing that is missing keeps the review open', () => {
  const one = (options, text, change) => {
    const { open } = review(options, change);
    assert.equal(open.length, 1, String(open));
    assert.match(open[0], text);
  };
  one({ read: ['a.js'] }, /1 of 2 files are not read/);
  one({ lenses: LENSES.slice(1) }, /nobody looked.*correctness/);
  one({ findings: [finding()] }, /second reviewer must check.*SEC-1/);
  one({ summary: { ...finished, tasks: [] } }, /not in a task in summary.json: SEC-1/);
  one({ summary: { ...finished, quietRounds: 0 } }, /still found/);
  one({}, /code changed.*b\.js/, (root) => writeFileSync(join(root, 'b.js'), 'other'));
});
test('a wrong finding is refused', () => {
  const bad = (more) => findingProblems(finding(more), 'SEC-1.json', (p) => p === 'a.js').length;
  assert.equal(bad(), 0);
  for (const more of [{ id: 'X' }, { severity: 'huge' }, { where: ['gone.js:3'] }, { acceptance: [] }, { checkedBy: 'A01' }, { status: 'rejected' }, { evidence: 'see /Users/x/out.txt' }, { fix: 'see .testbench/run/a.md' }, { evidence: `key AKIA${'A'.repeat(16)}` }]) assert.equal(bad(more), 1, JSON.stringify(more));
});
test('the files of a finding are in the report, but not when they hold a secret', () => {
  const put = (text) => (root) => (mkdirSync(join(root, 'run/files/SEC-1'), { recursive: true }), writeFileSync(join(root, 'run/files/SEC-1/repeat.sh'), text));
  assert.ok(review({}, put('echo repeat-me')).html.includes('echo repeat-me'));
  assert.equal(review({}, put(`AKIA${'A'.repeat(16)}`)).problems.length, 1);
  assert.equal(review({ summary: { ...finished, headline: 'see /tmp/x.md' } }).problems.length, 1);
});
test('text from the code cannot become part of the page', () => {
  const { html } = review({ findings: [finding({ checkedBy: 'C1', title: '</script><img src=x onerror=alert(1)> $& $1' })] });
  assert.ok(!html.includes('</script><img'));
  assert.ok(html.includes('$& $1'));
});
test('areas have all files once and are not too large', () => {
  const files = Array.from({ length: 300 }, (_, i) => ({ path: `s${i % 3}/f${i % 7}/${i}.js`, lines: 100 }));
  files.push({ path: 'big.js', lines: 9000 }, { path: 'x.js', lines: 5 });
  const areas = divide(files);
  assert.deepEqual(areas.flatMap((a) => a.files.map((f) => f.path)).sort(), files.map((f) => f.path).sort());
  assert.ok(areas.every((a) => a.lines <= 6000 || a.files.length === 1));
});
test('packages and pictures are not code', () => assert.deepEqual(['a/node_modules/x.js', 'package-lock.json', 'a.png', 'src/bin.ts', 'db/1.sql'].filter(isCode), ['src/bin.ts', 'db/1.sql']));
test('the report gets the last hunt and the times of the runs that passed', () => {
  const run = mkdtempSync(join(tmpdir(), 'run-'));
  assert.deepEqual(measurements(run), { times: [], context: [] });
  mkdirSync(join(run, 'hunt'));
  writeFileSync(join(run, 'hunt/noNull.jpeg'), 'ABC');
  writeFileSync(join(run, 'hunt/hunt.json'), JSON.stringify({ state: 'finished', page: '/Users/x/status.html', faults: [{ rule: 'noNull', picture: '.testbench/run/hunt/noNull.jpeg' }, { rule: 'other' }] }));
  writeFileSync(join(run, 'times.jsonl'), [['up', 9, 0], ['check a', 3, 0], ['check a', 1, 0], ['check a', 2, 0], ['check a', 0.1, 1]].map(([label, seconds, code]) => JSON.stringify({ label, seconds, code })).join('\n'));
  const m = measurements(run);
  rmSync(run, { recursive: true });
  assert.deepEqual(m.hunt, { state: 'finished', faults: [{ rule: 'noNull', image: 'data:image/jpeg;base64,QUJD' }, { rule: 'other' }] });
  assert.deepEqual(m.times, [{ label: 'check a', count: 3, median: 2, low: 1, high: 3 }, { label: 'up', count: 1, median: 9, low: 9, high: 9 }]);
});
test('an error of the hunt is not sorted until a finding covers it', () => {
  const run = mkdtempSync(join(tmpdir(), 'run-'));
  mkdirSync(join(run, 'hunt'));
  mkdirSync(join(run, 'hunt-findings'));
  const error = (number, text) => ({ number, text, page: '/shop/a', steps: ['open the page'], total: 0, rounds: 1 });
  writeFileSync(join(run, 'hunt/hunt.json'), JSON.stringify({ state: 'finished', faults: [], errors: [error(1, 'x is not a function'), error(2, 'y is not a function')] }));
  const list = () => measurements(run).huntFindings.map((f) => [f.id, f.severity]);
  const put = (more) => writeFileSync(join(run, 'hunt-findings/HUNT-01.json'), JSON.stringify({ ...finding({ id: 'HUNT-01', foundBy: undefined, checkedBy: undefined }), ...more }));
  try {
    assert.deepEqual(list(), [['ERROR-1', 'unsorted'], ['ERROR-2', 'unsorted']]);
    put({ covers: ['x is not a function'] });
    assert.deepEqual(list(), [['HUNT-01', 'high'], ['ERROR-2', 'unsorted']]);
    const [sorted] = measurements(run).huntFindings;
    assert.deepEqual(sorted.explains, ['x is not a function']);
    put({ covers: ['is not a function'], status: 'rejected', checkedBy: 'me', rejectedBecause: 'r' });
    assert.deepEqual(measurements(run).huntFindings.map((f) => f.explains), [['x is not a function', 'y is not a function']], 'a wide text hides nothing');
    put({});
    assert.equal(list().length, 3);
    for (const wrong of [{ covers: [''] }, { covers: 'x is not a function' }, { severity: 'huge' }, { status: 'rejected' }]) {
      put(wrong);
      assert.throws(list, /Correct run\/hunt-findings first/);
    }
  } finally {
    rmSync(run, { recursive: true });
  }
});
test('a broken rule that nobody judged is in the list, also beside errors of the browser', () => {
  const run = mkdtempSync(join(tmpdir(), 'run-'));
  mkdirSync(join(run, 'hunt'));
  mkdirSync(join(run, 'hunt-findings'));
  const more = { page: '/', steps: [], total: 0, rounds: 1 };
  const hunt = (errors) => writeFileSync(join(run, 'hunt/hunt.json'), JSON.stringify({ faults: [{ rule: 'thePriceIsRight', ...more }, { rule: 'noUncaughtExceptions', ...more }], errors }));
  const ids = () => measurements(run).huntFindings.map((f) => f.id);
  try {
    hunt([{ number: 1, text: 'boom', ...more }]);
    assert.deepEqual(ids(), ['RULE-1', 'ERROR-1']);
    hunt();
    assert.deepEqual(ids(), ['RULE-1', 'RULE-2']);
    writeFileSync(join(run, 'hunt-findings/HUNT-01.json'), JSON.stringify(finding({ id: 'HUNT-01', covers: ['thePriceIsRight'] })));
    assert.deepEqual(ids(), ['HUNT-01', 'RULE-2']);
  } finally {
    rmSync(run, { recursive: true });
  }
});
test('what a finding can also have must have the right form', () => {
  const bad = (more) => findingProblems(finding(more), 'SEC-1.json').length;
  assert.equal(bad({ part: 'Shop', steps: ['a'], expected: 'b', actual: 'c', code: [{ where: 'a.js:1', text: 'x' }], test: { file: 't.js', text: 'x' } }), 0);
  for (const more of [{ part: 1 }, { steps: 'a' }, { related: [1] }, { code: [{ text: 'x' }] }, { test: { file: 't.js' } }, { change: 'x' }]) assert.equal(bad(more), 1, JSON.stringify(more));
});
test('a report without a review says so', () => {
  const dir = mkdtempSync(join(tmpdir(), 'none-'));
  const html = readFileSync(report(kit, dir, 'x', noReview(), undefined, { times: [], context: [] }), 'utf8');
  rmSync(dir, { recursive: true });
  assert.match(html, /"reviewed":false/);
  assert.match(review().html, /"reviewed":true/);
});
test('the example report is made with the template of today', () => {
  const r = spawnSync(process.execPath, [join(kit, '../examples/build.mjs'), '--check'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
