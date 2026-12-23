import assert from 'node:assert/strict';
import test from 'node:test';
import { DOOR, configProblems, matches, outsideHosts, pickChecks, ranNoTest, seal, startState } from '../kit/lib.mjs';

const model = () => ({
  services: {
    web: { container_name: 'web', ports: [{ target: 80, published: '8080', protocol: 'tcp' }], networks: { front: null } },
    db: { volumes: [{ type: 'volume', source: 'data', target: '/data' }], networks: { default: null } },
  },
  networks: { front: { name: 'x_front', external: true } },
  volumes: { data: { name: 'shared', external: true } },
});
const sealed = (change = () => {}, options = {}) => {
  const m = model();
  change(m);
  return seal(m, { project: 'p', ...options });
};

test('every network is internal, except the one of the door', () => {
  const { model: m } = sealed();
  assert.deepEqual(Object.entries(m.networks).filter(([, n]) => !n.internal).map(([k]) => k), ['testbench-edge']);
  assert.deepEqual(Object.keys(m.services).filter((s) => 'testbench-edge' in (m.services[s].networks ?? {})), [DOOR]);
});
test('a shared volume and a shared network become new ones, and the user hears it', () => {
  const { model: m, notes } = sealed();
  assert.deepEqual(m.volumes.data, { name: 'p_data' });
  assert.equal(m.networks.front.external, undefined);
  assert.equal(notes.length, 2);
});
test('ports move to the door, only on this computer', () => {
  const { model: m } = sealed(undefined, { portOffset: 100 });
  assert.equal(m.services.web.ports, undefined);
  assert.equal(m.services.web.container_name, undefined);
  assert.equal(m.services[DOOR].ports[0].host_ip, '127.0.0.1');
  assert.match(m.services[DOOR].command[0], /TCP-LISTEN:8180,fork,reuseaddr TCP:web:80 /);
});
test('the ways round the seal are refused', () => {
  for (const change of [
    (m) => (m.services.db.network_mode = 'host'),
    (m) => (m.services.db.network_mode = 'bridge'),
    (m) => (m.services.db.privileged = true),
    (m) => (m.services.db.volumes = [{ type: 'bind', source: '/var/run/docker.sock' }]),
  ])
    assert.equal(sealed(change).problems.length, 1);
  assert.equal(sealed((m) => (m.services.db.volumes = [{ type: 'bind', source: '/var/run/docker.sock' }]), { allowDockerSocket: true }).problems.length, 0);
});
test('two services cannot have the same port', () => {
  assert.equal(sealed((m) => (m.services.db.ports = [{ target: 1, published: '8080' }])).problems.length, 1);
});
test('the start fails when a service stops, but not when a job is done', () => {
  const c = (service, status, exitCode = 0, health) => ({ service, status, exitCode, health });
  assert.deepEqual(startState([c('a', 'running'), c('job', 'exited')], ['job']), { waiting: [], failed: [] });
  assert.equal(startState([c('a', 'exited')]).failed.length, 1);
  assert.equal(startState([c('job', 'exited', 1)], ['job']).failed.length, 1);
  assert.deepEqual(startState([c('a', 'running', 0, 'starting'), c('job', 'running')], ['job']).waiting, ['a', 'job']);
});
test('paths', () => {
  assert.ok(matches('api/a/b.py', 'api/**'));
  assert.ok(matches('api/a/b.py', 'api'));
  assert.ok(matches('README.md', '**/*.md'));
  assert.ok(!matches('apix/b.py', 'api/**'));
  assert.ok(!matches('api/a/b.py', 'api/*.py'));
});
test('a changed file that no check covers is reported', () => {
  const config = { checks: [{ name: 'a', paths: ['a/**'] }], ignore: ['**/*.md'] };
  const { checks, uncovered } = pickChecks(config, ['a/x', 'b/y', 'c.md']);
  assert.deepEqual([checks.length, uncovered], [1, ['b/y']]);
});
test('outside addresses, without passwords', () => {
  assert.deepEqual(outsideHosts('x "https://user:secret@api.mail.com/v1" http://localhost:80 http://db:1 http://www.w3.org/2000/svg'), ['api.mail.com']);
});
test('a wrong config is explained', () => {
  assert.equal(configProblems({ name: 'a', composeFiles: ['x'], checks: [] }).length, 0);
  assert.equal(configProblems({ name: 'A b', checks: [{ name: 'x' }, { name: 'x' }] }).length, 5);
});
test('a test tool that ran nothing is found', () => {
  for (const text of ['# tests 0', '1..0\n# Subtest: a.mjs\nok 1 - a.mjs\n1..1\n# tests 1', 'ok  \tapp/a\t0.01s [no tests to run]\nok  \tapp/b\t0.02s [no tests to run]', 'collected 0 items', 'No tests found, exiting', 'No test matches the given testcase filter', 'running 0 tests\n', '0 examples, 0 failures']) assert.ok(ranNoTest(text), text);
  for (const text of ['# tests 3', '1..0\n# Subtest: a.mjs\nok 1 - a.mjs\n# Subtest: adds\nok 2 - adds\n1..2', 'ok  \tapp/a\t0.01s [no tests to run]\nok  \tapp/b\t0.02s', '10 tests', 'running 0 tests\nrunning 4 tests', '10 examples, 0 failures', 'compiled']) assert.ok(!ranNoTest(text), text);
});
test('only networks that are used, with a chosen address when Docker has none left', () => {
  const { model: m } = sealed((x) => (x.networks.unused = {}), { subnetBase: '10.213' });
  assert.deepEqual(Object.keys(m.networks), ['front', 'default', 'testbench-edge']);
  assert.deepEqual(m.networks['testbench-edge'].ipam.config, [{ subnet: '10.213.2.0/24' }]);
});
