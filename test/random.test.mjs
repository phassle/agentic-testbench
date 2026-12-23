import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addErrors, addRound, duration, errorKey, huntCode, newBook, plantModel, randomProblems, readTrace, roundSeconds, sayAction, sayDuration, sayError, script, verdict } from '../kit/random.mjs';

const good = { name: 'shop', url: 'http://localhost:8080/', rules: '.testbench/random/shop.ts' };
const doors = [{ published: 8080, service: 'web', target: 3000 }];
const state = (url, more = {}) => ({ metadata: { state: { url }, violations: [], ...more } });
const lines = (...list) => list.map((l, index) => JSON.stringify({ index, ...l })).join('\n');
const click = { Click: { fingerprint: { tag: 'button', text_content: 'Buy' } } };

test('random clicks go only to a port of the sealed stack', () => {
  assert.deepEqual(randomProblems([good], doors), []);
  for (const url of ['https://example.com/', 'http://shop.localhost.example.com:8080/', 'http://192.168.1.2:8080/']) assert.match(randomProblems([{ ...good, url }], doors)[0], /not this computer/);
  assert.match(randomProblems([{ ...good, url: 'http://localhost:9999/' }], doors)[0], /no service of the stack has port 9999/);
  assert.match(randomProblems([{ ...good, url: undefined }])[0], /needs "url"/);
  assert.match(randomProblems([{ ...good, rules: undefined }])[0], /needs "rules"/);
  assert.match(randomProblems([good, good])[0], /Two random tests/);
});

test('a run that did nothing proves nothing', () => {
  const many = Array.from({ length: 12 }, () => state('http://localhost:8080/', { action: 'Reload' }));
  const read = (...l) => verdict(readTrace(lines(...l), 'localhost:8080')).code;
  assert.equal(read(...many), 0);
  assert.equal(read(...many, { error: { kind: 'time_limit' } }), 0);
  assert.equal(read(...many, { error: { kind: 'browser', message: 'crashed' } }), 2);
  assert.equal(read(...many.slice(0, 3)), 2);
  assert.equal(read(...Array.from({ length: 12 }, () => state('chrome-error://chromewebdata/', { action: 'Reload' }))), 2);
  assert.equal(verdict(readTrace('', 'localhost:8080')).code, 2);
});

test('a broken rule is a fail, also when the run stopped early, with the steps that lead to it', () => {
  const r = readTrace(lines(state('http://localhost:8080/a/12'), state('http://localhost:8080/a/12?x=1', { action: click, violations: [{ name: 'theSumIsRight' }] }), { error: { kind: 'browser' } }), 'localhost:8080');
  assert.equal(verdict(r).code, 1);
  assert.deepEqual(r.broken, [{ rule: 'theSumIsRight', page: '/a/12?x=1', picture: 1, steps: ['open the page', 'click button "Buy"'], total: 1 }]);
  assert.deepEqual(r.pages, ['/a/:id']);
});

test('an action reads as a sentence', () => {
  assert.equal(sayAction('Reload'), 'reload');
  assert.equal(sayAction(undefined), 'open the page');
  assert.equal(sayAction({ TypeText: { text: 'abc' } }), 'type text "abc"');
});

test('an address cannot become a command in the container', () => {
  const s = script({ ...good, url: "http://localhost:8080/?a='; rm -rf /out; '" }, doors, { seconds: 5 });
  assert.ok(s.includes(`'http://localhost:8080/?a='\\''; rm -rf /out; '\\'''`));
});

test('the planted fault reaches only the services that use the file, from a copy', () => {
  const model = { services: { web: { build: { context: '/p/web' } }, api: { build: { context: '/p/api' }, volumes: [{ type: 'bind', source: '/p/shared', target: '/s' }] }, db: { image: 'postgres' } } };
  const r = plantModel(model, '/p', '/p/copy', 'web/page.mjs');
  assert.deepEqual([r.services, r.model.services.web.build.context, r.model.services.api.build.context], [['web'], '/p/copy/web', '/p/api']);
  assert.deepEqual(plantModel(model, '/p', '/p/copy', 'shared/x.js').services, ['api']);
  assert.deepEqual(plantModel(model, '/p', '/p/copy', 'other/x.js').services, []);
  assert.equal(model.services.web.build.context, '/p/web');
});

test('a time is read and said', () => {
  assert.deepEqual(['2h', '1h30m', '45m', '90s', '', '2', 'h', '2 h', '0m', undefined].map(duration), [7200, 5400, 2700, 90, null, null, null, null, null, null]);
  assert.deepEqual([7200, 5400, 90, 3599].map(sayDuration), ['2 h', '1 h 30 min', '90 s', '1 h']);
});

test('a hunt counts each fault once and keeps the shortest way to it', () => {
  const book = newBook();
  const round = (total, rule = 'a') => ({ name: 'shop', actions: 50, pages: ['/'], code: 1, broken: [{ rule, page: '/', picture: total, steps: [], total }] });
  assert.equal(addRound(book, round(9))[0].isNew, true);
  assert.equal(addRound(book, round(12)).length, 0);
  assert.equal(addRound(book, round(3))[0].isNew, false);
  addRound(book, round(5, 'b'));
  addRound(book, { ...round(7, 'b'), name: 'empty' });
  assert.deepEqual(book.faults[1].tests, ['shop', 'empty']);
  assert.deepEqual(book.faults.map((f) => [f.rule, f.rounds, f.total]), [['a', 3, 3], ['b', 2, 5]]);
  assert.deepEqual([book.rounds, book.actions, huntCode(book)], [5, 250, 1]);
});

test('each different error of the browser counts, also when they break the same rule', () => {
  const page = 'http://localhost:8080/a';
  const log = (text) => ({ name: 'consoleErrorEntries', value: [{ level: 'error', args: [text, 1] }] });
  const thrown = { name: 'uncaughtExceptions', value: [{ text: 'boom' }] };
  const read = (...l) => ({ name: 'shop', ...readTrace(lines(...l), 'localhost:8080') });
  const first = read(state(page), state(page, { action: click, snapshots: [log('order 12345 is gone')] }), state(page, { snapshots: [log('order 67890 is gone'), thrown] }));
  assert.deepEqual(first.errors.map((e) => [e.text, e.picture, e.total]), [['order 12345 is gone 1', 1, 1], ['boom', 2, 2]]);
  assert.deepEqual(readTrace(lines(state(page, { snapshots: [{ name: 'orders', value: ['x'] }, { name: 'uncaughtExceptions', value: [] }] })), 'localhost:8080').errors, []);
  const book = newBook();
  assert.equal(addErrors(book, first).length, 2);
  assert.equal(addErrors(book, first).length, 0);
  assert.equal(addErrors(book, { ...read(state(page, { snapshots: [thrown] })), name: 'other' })[0].number, 2);
  assert.deepEqual(book.errors.map((e) => [e.number, e.rounds, e.total, e.tests]), [[1, 2, 1, ['shop']], [2, 3, 0, ['shop', 'other']]]);
});

test('more errors than the tool keeps are not lost without a word', () => {
  const value = Array.from({ length: 201 }, (_, i) => `error x${i}`);
  const r = { name: 'shop', ...readTrace(lines(state('http://localhost:8080/', { snapshots: [{ name: 'uncaughtExceptions', value }] })), 'localhost:8080') };
  const book = newBook();
  addErrors(book, r);
  assert.deepEqual([book.errors.length, book.moreErrors], [200, true]);
  const twice = newBook();
  addErrors(twice, { name: 'a', errors: r.errors });
  assert.equal(twice.moreErrors, undefined);
  addErrors(twice, { name: 'a', errors: [{ ...r.errors[0], key: 'new' }] });
  assert.equal(twice.moreErrors, true);
});

test('errors with another cause stay apart', () => {
  const status = (n) => `Failed to load resource: the server responded with a status of ${n}`;
  assert.notEqual(errorKey(status(404)), errorKey(status(500)));
  const at = (line, host = 'a') => errorKey(sayError({ args: ['x is null'], stackTrace: [{ name: 'show', url: `http://${host}/js/app.js`, line, column: 3 }] }));
  assert.notEqual(at(10), at(20));
  assert.equal(at(10), at(10, 'b:8080'));
});

test('a hunt that mostly could not run is not a pass', () => {
  const book = newBook();
  assert.equal(huntCode(book), 2);
  addRound(book, { name: 'x', actions: 50, pages: ['/'], code: 0, broken: [] });
  assert.equal(huntCode(book), 0);
  for (let i = 0; i < 2; i++) addRound(book, { name: 'x', actions: 0, pages: [], code: 2, broken: [] });
  assert.equal(huntCode(book), 2);
});

test('a short hunt still reaches every test, on both screens', () => {
  assert.deepEqual([roundSeconds(7200, 2), roundSeconds(120, 2), roundSeconds(12, 1)], [120, 24, 10]);
});

test('the picture is the next state on the same page', () => {
  const v = { violations: [{ name: 'x' }] };
  const at = (...l) => readTrace(lines(...l), 'localhost:8080').broken[0].picture;
  assert.equal(at(state('http://localhost:8080/'), state('http://localhost:8080/', v), state('http://localhost:8080/')), 2);
  assert.equal(at(state('http://localhost:8080/', v), state('http://localhost:8080/other')), 0);
});
