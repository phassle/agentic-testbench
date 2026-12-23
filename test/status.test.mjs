import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addStats, busy, MARK, statusPage, warnings } from '../kit/status.mjs';

const at = Date.UTC(2026, 0, 2, 14, 30);
const measure = { load: 3.2, cores: 8, cpu: 41, where: 'of this computer', disk: { free: 120e9, size: 500e9 }, stack: { cpu: 80, memory: 3e8 } };
const fault = { rule: 'noNull', tests: ['shop'], rounds: 2, page: '/', steps: ['open the page', 'click <b>'], total: 5, first: at - 60000 };
const base = { name: 'shop', state: 'running', doing: 'Round 4: shop', from: at - 600000, at, next: at + 60000, every: 60, wanted: 7200, measure, history: [], pictures: { noNull: 'QUJD' }, book: { rounds: 3, failed: 0, actions: 900, pages: ['/'], faults: [fault] } };

test('the status page has the numbers, the faults and the time of the next report', () => {
  const html = statusPage(base);
  for (const text of [MARK, 'The hunt is running', 'Round 4: shop', '10 min of 2 h', `Next report: <time data-at="${base.next}">14:31 UTC`, '3.2', '41 %', '120 GB', 'noNull', 'in 2 of 3 rounds', 'base64,QUJD', '4 earlier steps']) assert.ok(html.includes(text), text);
  assert.ok(html.includes('click &lt;b&gt;') && !html.includes('click <b>'));
  assert.ok(!/(src|href)="http/.test(html), 'nothing from the internet');
});

test('a hunt that ended has no next report', () => {
  for (const [state, title] of [['finished', 'is finished'], ['stopped', 'stopped early'], ['failed', 'could not go on']]) {
    const html = statusPage({ ...base, state, next: null });
    assert.ok(html.includes(title) && html.includes('This is the last report') && !html.includes('Next report:'));
  }
});

test('a value that is not known does not break the page', () => {
  const none = { load: null, cores: 8, cpu: null, where: '', disk: null, stack: null };
  assert.ok(statusPage({ ...base, measure: none, history: [{ at, rounds: 0, actions: 0, faults: 0, load: null, cpu: null, free: null }] }).includes('–'));
  assert.deepEqual(warnings(none), []);
});

test('it warns about a full disk and an overloaded computer', () => {
  assert.equal(warnings(measure).length, 0);
  assert.equal(warnings({ ...measure, load: 20, disk: { free: 1e9, size: 5e11 } }).length, 2);
});

test('it counts the processor and the containers', () => {
  const cpu = (idle, user) => [{ times: { user, nice: 0, sys: 0, idle, irq: 0 } }];
  assert.equal(busy(cpu(100, 100), cpu(150, 250)), 75);
  assert.equal(busy(cpu(1, 1), cpu(1, 1)), null);
  assert.deepEqual(addStats('10.5%|1MiB / 2GiB\n20.0%|1.5GiB / 2GiB\n'), { cpu: 31, memory: 1024 ** 2 + 1.5 * 1024 ** 3 });
  assert.equal(addStats(''), null);
});
