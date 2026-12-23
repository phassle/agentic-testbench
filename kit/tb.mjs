#!/usr/bin/env node
// The testbench tool. No packages: only Node and the docker command. Exit 0 = pass, 1 = fail, 2 = could not run.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statfsSync, statSync, writeFileSync } from 'node:fs';
import { cpus, loadavg } from 'node:os';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hash, isCode, measurements, noReview, openPoints, report, start, state } from './review.mjs';
import { addErrors, addRound, duration, huntCode, IMAGE, IMAGE_FILE, newBook, plantModel, randomProblems, readTrace, roundSeconds, sayDuration, script, verdict } from './random.mjs';
import { readContext } from './context.mjs';
import { addStats, busy, MARK, statusPage } from './status.mjs';
import { DOOR, configProblems, outsideHosts, pickChecks, ranNoTest, seal, startState } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = dirname(HERE);
const RUN = join(HERE, 'run');
const CONFIG = join(HERE, 'testbench.json');
const HOST = process.env.TB_HOST ?? 'localhost';
process.env.TB_FAKES_DIR = join(HERE, 'fakes'); // fakes.yml uses this
const PROBE = 'busybox:1.37';
const HELP = `The testbench. Run it as .testbench/tb <command>

  look             show what is in this folder: languages, compose files, tests, outside addresses
  context          what an agent reads here before it starts: size, and what is wrong with it
  up               start everything, sealed, and wait until it answers
  sealed           prove that no container can call out
  seed             put in the test data and sign in as a test user
  check [files]    run the checks for the changed files (or for the files you name)
      --all        run all checks
      --test NAME  run only the tests that match NAME (needs "testCommand")
  random [name]    click and type at random in the product, and check your rules after every action
      --seconds N  how long (default 30)    --phone  on a small screen
  hunt [name]      look for faults for a long time: many random runs, each from fresh test data
      --for TIME   2h, 45m, 90s (default 10m)    --keep-data  do not start each round from empty
      --status FILE  the status page (default .testbench/run/hunt/status.html)    --every TIME  how often (default 1m)
  prove            plant a fault for each check and each random test, and prove that they find it
  verify           the whole chain after a fix: empty start, seal, data, checks and random tests
  time LABEL -- CMD   run a command and save its time, for the numbers before and after
  status           show the steps, and which ones are proved
  review start     list all code and divide it into areas for a full review
  review status    show what is not read, not checked or not finished (exit 0 = finished)
  review report    write the report as one HTML file
  logs [service]   show the last log lines
  down [--data]    stop everything; --data also deletes the test data and the packages of the checks

Exit 0 = pass, 1 = fail, 2 = could not run (this is not a pass).`;

class CannotRun extends Error {}
const stop = (text) => {
  throw new CannotRun(text);
};
// Quick commands need the second decimal, or two of them look the same.
const seconds = (from) => {
  const s = (Date.now() - from) / 1000;
  return s < 1 ? Math.round(s * 100) / 100 : Math.round(s * 10) / 10;
};
const tail = (text, lines = 40) => text.trimEnd().split('\n').slice(-lines).join('\n');

function run(command, args, { input, live = false } = {}) {
  return new Promise((done) => {
    const child = spawn(command, args, { cwd: ROOT, stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'] });
    let out = '';
    let all = '';
    child.stdout.on('data', (d) => ((out += d), (all += d), live && process.stdout.write(d)));
    child.stderr.on('data', (d) => ((all += d), live && process.stderr.write(d)));
    child.on('error', (e) => done({ code: 127, out, all: String(e) }));
    child.on('close', (code) => done({ code: code ?? 1, out, all }));
    if (input !== undefined) child.stdin.end(input);
  });
}
const docker = (...args) => run('docker', args);

function config() {
  if (!existsSync(CONFIG)) stop('.testbench/testbench.json does not exist. The testbench-setup skill says how to write it.');
  let data;
  try {
    data = JSON.parse(readFileSync(CONFIG, 'utf8'));
  } catch (e) {
    stop(`testbench.json is not correct JSON: ${e.message}`);
  }
  const problems = [...configProblems(data), ...randomProblems(data.random)];
  if (problems.length) stop(`testbench.json is not correct:\n- ${problems.join('\n- ')}`);
  return { ...data, project: `${data.name}-testbench` };
}

function save(step, result) {
  mkdirSync(RUN, { recursive: true });
  const file = join(RUN, 'proofs.json');
  const all = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  all[step] = { ...result, at: new Date().toISOString(), config: configHash() };
  writeFileSync(file, JSON.stringify(all, null, 2));
}
const configHash = () => (existsSync(CONFIG) ? createHash('sha1').update(readFileSync(CONFIG)).digest('hex') : '');
const saveTime = (label, s, code) => {
  mkdirSync(RUN, { recursive: true });
  appendFileSync(join(RUN, 'times.jsonl'), JSON.stringify({ label, seconds: s, code, at: new Date().toISOString() }) + '\n');
};

/* ---------- the stack ---------- */

async function sealedModel(c) {
  const files = c.composeFiles.map((f) => resolve(ROOT, f));
  for (const f of files) if (!existsSync(f)) stop(`The compose file ${relative(ROOT, f)} does not exist.`);
  const dir = c.projectDirectory ? resolve(ROOT, c.projectDirectory) : dirname(files[0]);
  const args = ['compose', '--project-directory', dir, '-p', c.project, ...files.flatMap((f) => ['-f', f]), ...(c.profiles ?? []).flatMap((p) => ['--profile', p])];
  const r = await docker(...args, 'config', '--format', 'json');
  if (r.code) stop(`Docker Compose cannot read the compose files:\n${tail(r.all)}`);
  const result = seal(JSON.parse(r.out), c);
  if (result.problems.length) stop(`The testbench cannot seal this stack:\n- ${result.problems.join('\n- ')}`);
  return result;
}
// The model goes to Docker through stdin: it can hold passwords, so it is never written to disk.
const compose = (c, model, ...args) => run('docker', ['compose', '-p', c.project, '-f', '-', ...args], { input: JSON.stringify(model) });

async function containers(c) {
  const ids = (await docker('ps', '-aq', '--filter', `label=com.docker.compose.project=${c.project}`, '--filter', 'label=com.docker.compose.oneoff=False')).out.split('\n').filter(Boolean);
  if (!ids.length) return [];
  const r = await docker('inspect', ...ids);
  return JSON.parse(r.out).map((x) => ({
    id: x.Id,
    service: x.Config.Labels['com.docker.compose.service'],
    status: x.State.Status,
    exitCode: x.State.ExitCode,
    health: x.State.Health?.Status,
    networks: Object.keys(x.NetworkSettings.Networks),
  }));
}

async function answers({ url, method = 'GET', headers, body, status = 200, contains }) {
  try {
    const r = await fetch(url.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/]|$)/, `//${HOST}`), {
      method,
      headers: { ...(body && typeof body === 'object' ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body && typeof body === 'object' ? JSON.stringify(body) : body,
      signal: AbortSignal.timeout(10_000),
    });
    const text = await r.text();
    if (r.status !== status) return `answered ${r.status}, expected ${status}`;
    return contains && !text.includes(contains) ? `answered ${status}, but without "${contains}"` : null;
  } catch (e) {
    return `no answer (${e.cause?.code ?? e.name})`;
  }
}

async function up() {
  const c = config();
  const from = Date.now();
  const { model, notes, doors } = await sealedModel(c);
  for (const note of notes) console.log(`note: ${note}`);
  console.log('Building and starting. The first time can take some minutes.');
  const r = await compose(c, model, 'up', '-d', '--build', '--remove-orphans');
  const limit = Date.now() + (c.startSeconds ?? 180) * 1000;
  // A service that another one waits for with "service_completed_successfully" is a job: it must stop with exit code 0.
  const jobs = [...(c.jobs ?? []), ...Object.values(model.services).flatMap((s) => Object.entries(s.depends_on ?? {}).filter(([, d]) => d.condition === 'service_completed_successfully').map(([n]) => n))];
  let state;
  let list = await containers(c);
  if (r.code && !list.some((x) => x.status === 'exited')) stop(`Docker Compose could not start the stack:\n${tail(r.all)}${/address pools/.test(r.all) ? '\n\nDocker has no free network left. Do not remove the networks of others. Set "subnetBase" in testbench.json to two numbers that nobody uses here, for example "10.213".' : ''}`);
  for (const d of doors) console.log(`open  http://localhost:${d.published}  ->  ${d.service}:${d.target}`);
  for (;;) {
    state = startState(list, jobs);
    if (state.failed.length || !state.waiting.length || Date.now() > limit) break;
    await new Promise((ok) => setTimeout(ok, 500));
    list = await containers(c);
  }
  // Compose stops at the first service that fails, so also look for the ones that it never started.
  const bad = state.failed.length ? state.failed : state.waiting.map((s) => `${s} was not ready in time`);
  if (r.code && !bad.length) bad.push(tail(r.all, 5));
  if (bad.length) {
    console.log(`FAIL  ${bad.join('\nFAIL  ')}`);
    for (const s of list.filter((x) => bad.some((b) => b.startsWith(`${x.service} `)))) console.log(`\n--- last log lines of ${s.service}\n${tail((await docker('logs', '--tail', '15', s.id)).all)}`);
    save('start', { ok: false });
    return 1;
  }
  if (!(await provesSealed(c))) return 1;
  let ok = true;
  for (const target of c.ready ?? []) {
    let problem;
    let wrongSince;
    do {
      problem = await answers(target);
      // A clear "no" for 20 seconds, such as 404, does not get better: the address or the text is wrong.
      if (/^answered (?!5)/.test(problem ?? '')) wrongSince ??= Date.now();
      else wrongSince = undefined;
      if (wrongSince && Date.now() - wrongSince > 20_000) break;
      if (problem) await new Promise((next) => setTimeout(next, 500));
    } while (problem && Date.now() < limit);
    console.log(`${problem ? 'FAIL' : 'PASS'}  ${target.name ?? target.url}  ${target.url}${problem ? `  ${problem}` : ''}`);
    ok &&= !problem;
  }
  if (!(c.ready ?? []).length) console.log('note: "ready" has no addresses, so nothing proves that the services answer.');
  save('start', { ok: ok && (c.ready ?? []).length > 0, detail: `${list.length} containers, ${seconds(from)} s` });
  saveTime('up', seconds(from), ok ? 0 : 1);
  console.log(`${ok ? 'PASS' : 'FAIL'}  start  ${seconds(from)} s`);
  return ok ? 0 : 1;
}

/* ---------- the seal ---------- */

async function provesSealed(c) {
  const list = await containers(c);
  if (!list.some((x) => x.status === 'running')) stop('Nothing runs. Start it with: .testbench/tb up');
  const call = (network) => docker('run', '--rm', '--network', network, PROBE, 'sh', '-c', 'nc -w 4 1.1.1.1 443 </dev/null >/dev/null 2>&1 && echo OPEN || echo CLOSED');
  // First prove that the probe can see an open way out. Without this, a computer that is offline looks sealed.
  const control = await call('bridge');
  if (!control.out.includes('OPEN')) {
    save('sealed', { ok: false });
    stop('The probe cannot reach the internet from a normal container, so it cannot prove anything. Is this computer online?');
  }
  const inner = list.filter((x) => x.service !== DOOR);
  const names = [...new Set(inner.flatMap((x) => x.networks))];
  const open = [];
  for (const name of names) {
    if (name === 'none') continue;
    const r = await docker('network', 'inspect', '-f', '{{.Internal}}', name);
    if (r.out.trim() !== 'true') open.push(`the network ${name} is not internal`);
  }
  const running = inner.filter((x) => x.status === 'running');
  await Promise.all(
    running.map(async (x) => {
      const r = await call(`container:${x.id}`);
      if (!r.out.includes('CLOSED')) open.push(r.out.includes('OPEN') ? `${x.service} can call out` : `${x.service}: the probe did not run`);
    }),
  );
  for (const text of open) console.log(`FAIL  ${text}`);
  const ok = !open.length;
  console.log(`${ok ? 'PASS' : 'FAIL'}  sealed  ${running.length} running containers tried to call out, ${names.length} networks checked`);
  save('sealed', { ok, detail: `${running.length} containers tried` });
  return ok;
}

/* ---------- test data ---------- */

async function seed() {
  const c = config();
  const list = await containers(c);
  if (!(c.seed ?? []).length && !c.signIn) stop('testbench.json has no "seed" and no "signIn".');
  for (const step of c.seed ?? []) {
    const target = list.find((x) => x.service === step.service && x.status === 'running');
    if (!target) stop(`Service "${step.service}" does not run. Start it with: .testbench/tb up`);
    const r = await docker('exec', target.id, 'sh', '-c', step.command);
    console.log(`${r.code ? 'FAIL' : 'PASS'}  seed  ${step.service}: ${step.command}`);
    if (r.code) {
      console.log(tail(r.all));
      save('data', { ok: false });
      return 1;
    }
  }
  const problem = c.signIn ? await answers(c.signIn) : null;
  if (c.signIn) console.log(`${problem ? 'FAIL' : 'PASS'}  sign in  ${c.signIn.url}${problem ? `  ${problem}` : ''}`);
  else console.log('note: "signIn" is empty. If the product has users, add it.');
  save('data', { ok: !problem });
  return problem ? 1 : 0;
}

/* ---------- checks ---------- */

async function changedFiles() {
  const git = (...args) => run('git', args);
  const files = new Set();
  for (const repo of repos()) {
    const at = ['-C', repo, '-c', 'core.quotePath=false'];
    let base = 'HEAD';
    for (const name of ['origin/HEAD', 'origin/main', 'origin/master', 'main', 'master']) {
      const r = await git(...at, 'merge-base', 'HEAD', name);
      if (!r.code) {
        base = r.out.trim();
        break;
      }
    }
    const diff = await git(...at, 'diff', '--name-only', '--relative', base);
    const fresh = await git(...at, 'ls-files', '--others', '--exclude-standard');
    if (diff.code || fresh.code) stop(`git cannot list the changes in ${relative(ROOT, repo) || 'this folder'}:\n${tail(diff.all || fresh.all, 5)}`);
    for (const f of `${diff.out}\n${fresh.out}`.split('\n').filter(Boolean)) files.add(join(relative(ROOT, repo), f));
  }
  return [...files].filter((f) => !f.startsWith('.testbench/run/'));
}
function repos() {
  const inside = readdirSync(ROOT, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(ROOT, d.name, '.git'))).map((d) => join(ROOT, d.name));
  let up = ROOT;
  while (!existsSync(join(up, '.git')) && dirname(up) !== up) up = dirname(up);
  const all = existsSync(join(up, '.git')) ? [ROOT, ...inside] : inside;
  return all.length ? all : stop('This folder has no git repo, so the changed files are not known. Name the files, or use --all.');
}

async function runCheck(c, check, { test, plant } = {}) {
  const from = Date.now();
  const mount = check.keep ?? [];
  const work = `/work/${check.dir ?? ''}`;
  const volume = `${c.project}-check-${check.name}`;
  const base = ['run', '--rm', '--init', '-v', `${ROOT}:/work`, '-w', work];
  // Installed packages stay in volumes: they are for Linux, and must not mix with the ones on this computer.
  mount.forEach((dir, i) => base.push('-v', `${volume}-${i}:${dir.startsWith('/') ? dir : join(work, dir)}`));
  base.push('-v', `${volume}-state:/tb-state`);
  if (check.user) base.push('--user', String(check.user));
  for (const [k, v] of Object.entries(check.environment ?? {})) base.push('-e', `${k}=${v}`);
  const finish = (r, what) => ({ check, code: r.code === 0 ? 0 : r.code >= 125 ? 2 : 1, s: seconds(from), all: r.all, what });

  if (check.setup) {
    const hash = createHash('sha1').update(check.setup.command + check.image);
    for (const file of check.setup.inputs) {
      const path = join(ROOT, check.dir ?? '', file);
      if (!existsSync(path)) return finish({ code: 125, all: `The setup input ${file} does not exist.` }, 'setup');
      hash.update(readFileSync(path));
    }
    const stamp = hash.digest('hex');
    const script = `[ "$(cat /tb-state/stamp 2>/dev/null)" = ${stamp} ] && exit 0\n( ${check.setup.command}\n) || exit 125\necho ${stamp} > /tb-state/stamp`;
    const r = await docker(...base, '--entrypoint', 'sh', check.image, '-c', script);
    if (r.code) return finish({ code: 125, all: r.all }, 'setup');
  }
  const extra = [];
  if (check.network === 'stack') {
    const inner = (await containers(c)).filter((x) => x.service !== DOOR && x.status === 'running');
    if (!inner.length) return finish({ code: 125, all: 'This check needs the stack. Start it with: .testbench/tb up' }, 'stack');
    for (const n of new Set(inner.flatMap((x) => x.networks))) extra.push('--network', n);
  } else extra.push('--network', 'none');
  if (plant) extra.push('-v', `${plant}:/work/${check.plant.file}:ro`);
  if (test) extra.push('-e', `TB_TEST=${test}`);
  const r = await docker(...base, ...extra, '--entrypoint', 'sh', check.image, '-c', test ? check.testCommand : check.command);
  if ((!r.code || test) && ranNoTest(r.all)) return finish({ code: 125, all: `${test ? `No test has the name "${test}".` : 'The command ran no test.'} The test tool said:\n${tail(r.all, 5)}` }, 'check');
  return finish(r, 'check');
}

async function pool(items, work) {
  const queue = [...items];
  const out = [];
  await Promise.all(
    Array.from({ length: Math.max(1, Math.floor(cpus().length / 4)) }, async () => {
      while (queue.length) out.push(await work(queue.shift()));
    }),
  );
  return out;
}

async function check(args) {
  const c = config();
  let test;
  let all = false;
  const files = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--all') all = true;
    else if (args[i] === '--test') test = args[++i] ?? stop('--test needs a name.');
    else if (args[i].startsWith('-')) stop(`Unknown option ${args[i]}`);
    else files.push(relative(ROOT, resolve(process.env.PWD ?? ROOT, args[i])));
  }
  if (!(c.checks ?? []).length) stop('testbench.json has no "checks".');
  for (const f of files) if (f.startsWith('..')) stop(`${f} is outside this project.`);
  const wanted = all ? [] : files.length ? files : await changedFiles();
  const picked = all ? { checks: c.checks, uncovered: [] } : pickChecks(c, wanted);
  if (picked.uncovered.length) console.log(`note: no check covers ${picked.uncovered.slice(0, 5).join(', ')}${picked.uncovered.length > 5 ? ` and ${picked.uncovered.length - 5} more` : ''}`);
  let list = picked.checks;
  if (test) {
    // A name can be in any part, so when the changed files point nowhere, look in all checks.
    list = [list, files.length ? [] : c.checks].map((l) => l.filter((x) => x.testCommand)).find((l) => l.length) ?? [];
    if (!list.length) stop('No check for these files has a "testCommand".');
  }
  if (!list.length) {
    if (wanted.length && !picked.uncovered.length) return console.log('PASS  only files on the "ignore" list changed'), 0;
    stop(wanted.length ? 'No check ran.' : 'Nothing changed, so no check ran. Use --all to run everything.');
  }
  const results = await pool(list, async (x) => {
    const r = await runCheck(c, x, { test });
    console.log(`${['PASS', 'FAIL', 'COULD NOT RUN'][r.code]}  ${x.name}  ${r.s} s`);
    if (r.code) console.log(tail(r.all));
    saveTime(`check ${x.name}${test ? ' --test' : ''}`, r.s, r.code);
    return r;
  });
  return Math.max(...results.map((r) => (r.code === 1 ? 3 : r.code))) === 3 ? 1 : results.some((r) => r.code) ? 2 : 0;
}

async function prove() {
  const c = config();
  if (!(c.checks ?? []).length && !(c.random ?? []).length) stop('testbench.json has no "checks" and no "random".');
  const checks = (c.checks ?? []).length ? await proveChecks(c) : true;
  const tests = [];
  for (const t of c.random ?? []) tests.push(await proveRandom(c, t));
  if (tests.length) save('random', { ok: tests.every(Boolean), detail: `${tests.length} random test${tests.length > 1 ? 's' : ''}` });
  return checks && tests.every(Boolean) ? 0 : 1;
}

async function proveChecks(c) {
  const results = await pool(c.checks, async (x) => {
    const say = (ok, text) => (console.log(`${ok ? 'PASS' : 'FAIL'}  ${x.name}  ${text}`), ok);
    if (!x.plant) return say(false, 'has no "plant", so nothing proves that it can find a fault');
    const source = join(ROOT, x.plant.file);
    const text = existsSync(source) ? readFileSync(source, 'utf8') : stop(`${x.plant.file} does not exist.`);
    if (text.split(x.plant.find).length !== 2) return say(false, `the text to replace must be in ${x.plant.file} exactly once`);
    const clean = await runCheck(c, x);
    if (clean.code) return say(false, `does not pass before the fault:\n${tail(clean.all)}`);
    // The fault is only in a copy that the container sees. The project's own file does not change.
    const copy = join(RUN, 'plant', x.name, basename(source));
    mkdirSync(dirname(copy), { recursive: true });
    writeFileSync(copy, text.replace(x.plant.find, () => x.plant.replace), { mode: statSync(source).mode });
    const broken = await runCheck(c, x, { plant: copy });
    if (broken.code === 2) return say(false, `could not run with the fault:\n${tail(broken.all)}`);
    return say(broken.code === 1, broken.code === 1 ? `finds the planted fault (${broken.s} s). The check fails on it, as it must:\n${tail(broken.all, 6)}` : 'does NOT find the planted fault');
  });
  const ok = results.every(Boolean);
  const build = c.checks.filter((x) => x.only === 'build').length;
  if (build) console.log(`note: ${build} of ${c.checks.length} checks only build the code. They do not find wrong results.`);
  save('check', { ok, partly: build === c.checks.length, detail: `${results.length} checks${build ? `, ${build} only build the code` : ''}` });
  return ok;
}

/* ---------- random tests ---------- */

async function runRandom(c, test, { seconds: long = test.seconds ?? 30, phone = test.phone, stopAtFault = false } = {}) {
  const rules = join(ROOT, test.rules);
  if (!existsSync(rules)) stop(`${test.rules} does not exist. REFERENCE.md of the testbench-setup skill shows how to write rules.`);
  const { doors } = await sealedModel(c);
  const problems = randomProblems([test], doors);
  if (problems.length) stop(problems.join('\n'));
  const inner = (await containers(c)).filter((x) => x.service !== DOOR && x.status === 'running');
  if (!inner.length) stop('The random test needs the stack. Start it with: .testbench/tb up');
  const networks = [...new Set(inner.flatMap((x) => x.networks))];
  for (const n of networks) if ((await docker('network', 'inspect', '-f', '{{.Internal}}', n)).out.trim() !== 'true') stop(`The network ${n} is not sealed. Random clicks run only in a sealed stack.`);
  if ((await docker('image', 'inspect', IMAGE)).code) {
    console.log('Building the image for the random tests. This is only the first time.');
    const b = await run('docker', ['build', '-t', IMAGE, '-'], { input: IMAGE_FILE });
    if (b.code) stop(`The image for the random tests could not be built:\n${tail(b.all, 15)}`);
  }
  const out = join(RUN, 'random', test.name);
  mkdirSync(out, { recursive: true });
  for (const f of ['trace.bin', 'trace.jsonl', 'log.txt', 'fault.jpeg']) rmSync(join(out, f), { force: true });
  const from = Date.now();
  const mounts = ['-v', `${dirname(rules)}:/rules:ro`, '-v', `${out}:/out`];
  const r = await docker('run', '--rm', '--init', '--label', `testbench-random=${c.project}`, '--shm-size', '1g', ...networks.flatMap((n) => ['--network', n]), ...mounts, '--entrypoint', 'sh', IMAGE, '-c', script(test, doors, { seconds: long, phone, stopAtFault }));
  if (r.out.includes('NOT-SEALED')) stop('The random test could call out, so it did not start.');
  const log = existsSync(join(out, 'log.txt')) ? readFileSync(join(out, 'log.txt'), 'utf8') : r.all;
  const trace = join(out, 'trace.jsonl');
  if (!existsSync(trace) || !statSync(trace).size) stop(`The random test "${test.name}" did not run:\n${tail(log, 15)}`);
  const result = { name: test.name, phone: Boolean(phone), ...readTrace(readFileSync(trace, 'utf8'), new URL(test.url).host), seconds: seconds(from) };
  rmSync(trace);
  if (result.broken.length) {
    // The picture of the moment when the first rule broke.
    await savePicture(out, result.broken[0].picture, join(out, 'fault.jpeg'));
  }
  return { ...result, ...verdict(result), out };
}

function sayRandom(r) {
  const what = `${r.actions} actions on ${r.pages.length} page${r.pages.length === 1 ? '' : 's'}${r.phone ? ', small screen' : ''}, ${r.seconds} s`;
  console.log(`${['PASS', 'FAIL', 'COULD NOT RUN'][r.code]}  ${r.name}  ${r.text}  (${what})`);
  for (const b of r.broken) {
    console.log(`\n  Rule    ${b.rule}\n  Page    ${b.page}\n  Steps   ${b.total > b.steps.length ? `${b.total - b.steps.length + 1} earlier steps, then: ` : ''}${b.steps.join('  >  ')}`);
  }
  if (existsSync(join(r.out, 'fault.jpeg'))) console.log(`\n  Picture ${relative(ROOT, join(r.out, 'fault.jpeg'))}`);
}

async function random(args) {
  const c = config();
  const options = {};
  let name;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--phone') options.phone = true;
    else if (args[i] === '--seconds') {
      options.seconds = Number(args[++i]);
      if (!Number.isInteger(options.seconds) || options.seconds < 5) stop('--seconds must be a whole number, 5 or more.');
    } else if (args[i].startsWith('-') || name) stop(`Unknown option ${args[i]}`);
    else name = args[i];
  }
  const tests = (c.random ?? []).filter((t) => !name || t.name === name);
  if (!tests.length) stop(name ? `There is no random test with the name "${name}".` : 'testbench.json has no "random".');
  let worst = 0;
  for (const t of tests) {
    const r = await runRandom(c, t, options);
    sayRandom(r);
    const { out, steps, text, errors, moreErrors, ...kept } = r;
    appendFileSync(join(RUN, 'random', 'runs.jsonl'), JSON.stringify({ ...kept, at: new Date().toISOString() }) + '\n');
    worst = worst === 1 || r.code === 1 ? 1 : Math.max(worst, r.code);
  }
  if (!worst) console.log('note: every run is different. A pass means that this run found nothing.');
  return worst;
}

async function quietly(work) {
  const real = console.log;
  const lines = [];
  console.log = (...a) => lines.push(a.join(' '));
  try {
    return { code: await work(), text: lines.join('\n') };
  } catch (e) {
    if (!(e instanceof CannotRun)) throw e;
    return { code: 2, text: [...lines, e.message].join('\n') };
  } finally {
    console.log = real;
  }
}

/** Empties the test data of the testbench, and starts again. */
const freshStart = (c) => quietly(async () => {
  const { model } = await sealedModel(c);
  const r = await compose(c, model, 'down', '--remove-orphans', '--volumes');
  if (r.code) stop(tail(r.all));
  return (await up()) || ((c.seed ?? []).length || c.signIn ? seed() : 0);
});

async function hunt(args) {
  const c = config();
  let name, total = 600, keep = false, every = 60, page;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--keep-data') keep = true;
    else if (args[i] === '--for') {
      total = duration(args[++i]);
      if (!total) stop('--for needs a time, such as 2h, 1h30m, 45m or 90s.');
    } else if (args[i] === '--every') {
      every = duration(args[++i]);
      if (!every || every < 10) stop('--every needs a time of 10 seconds or more, such as 1m or 10m.');
    } else if (args[i] === '--status') {
      page = args[++i];
      if (!page?.endsWith('.html')) stop('--status needs the name of an .html file.');
    } else if (args[i].startsWith('-') || name) stop(`Unknown option ${args[i]}`);
    else name = args[i];
  }
  const tests = (c.random ?? []).filter((t) => !name || t.name === name);
  if (!tests.length) stop(name ? `There is no random test with the name "${name}".` : 'testbench.json has no "random".');
  const dir = join(RUN, 'hunt');
  page = page ? resolve(ROOT, page) : join(dir, 'status.html');
  if (process.env.TB_HOST && relative(ROOT, page).startsWith('..')) stop('Without Node on this computer, the status page must be in the project folder.');
  if (existsSync(page) && !readFileSync(page, 'utf8').includes(MARK)) stop(`${page} exists and is not a status page. Choose another name.`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const book = newBook();
  const from = Date.now();
  const passed = () => (Date.now() - from) / 1000;
  let state = 'running', doing = 'Starting the product', halt = false, timer, writing, processor = cpus();
  const history = [];
  const report = async () => {
    clearTimeout(timer);
    const now = cpus();
    const measure = { ...(await measureNow(c)), cpu: busy(processor, now) };
    processor = now;
    const at = Date.now();
    const next = state === 'running' ? at + every * 1000 : null;
    history.push({ at, rounds: book.rounds, actions: book.actions, faults: book.faults.length, load: measure.load, cpu: measure.cpu, memory: measure.stack?.memory ?? null, free: measure.disk?.free ?? null });
    const pictures = Object.fromEntries(book.faults.slice(0, 20).filter((f) => f.picture && existsSync(join(ROOT, f.picture))).map((f) => [f.rule, readFileSync(join(ROOT, f.picture), 'base64')]));
    replaceFile(join(dir, 'hunt.json'), JSON.stringify({ state, doing, ...book, seconds: Math.round(passed()), wanted: total, code: huntCode(book), at: new Date(at), nextReport: next && new Date(next), measure, history: thin(history), page: relative(ROOT, page) }, null, 2));
    replaceFile(page, statusPage({ name: c.name, state, doing, from, at, next, every, wanted: total, book, measure, history, pictures }));
    if (state === 'running') timer = setTimeout(() => write().catch(() => {}), every * 1000);
  };
  // One report at a time: the timer and the end of a round can come together.
  const write = () => (writing = (writing ?? Promise.resolve()).catch(() => {}).then(report));
  const onStop = () => {
    if (halt) process.exit(2);
    halt = true;
    console.log('Stopping. The last report comes in a moment.');
    docker('ps', '-q', '--filter', `label=testbench-random=${c.project}`).then((r) => r.out.trim() && docker('kill', ...r.out.trim().split('\n')));
  };
  process.on('SIGINT', onStop).on('SIGTERM', onStop);
  let said = 0;
  console.log(`Hunting for ${sayDuration(total)}. Each new fault shows here at once.\nStatus page, every ${sayDuration(every)}: ${page}\n`);
  try {
    await write();
    for (let round = 0; !halt && (total - passed() >= 5 || !round); round++) {
      // Every test on a large and a small screen, in turn.
      const test = tests[round % tests.length];
      const phone = Math.floor(round / tests.length) % 2 === 1;
      doing = `Round ${round + 1}: a fresh start`;
      if (!keep || !round) {
        const start = keep ? await quietly(up) : await freshStart(c);
        if (halt) break;
        if (start.code) {
          // The first start must work. Later, one bad start must not end a hunt of hours.
          if (!round) stop(`The product did not start:\n${tail(start.text)}`);
          console.log(`COULD NOT RUN  round ${round + 1}  the product did not start: ${tail(start.text, 1)}`);
          addRound(book, { name: test.name, actions: 0, pages: [], broken: [], code: 2 });
          if (book.failed > 5 && book.failed * 2 > book.rounds) break;
          await write();
          await new Promise((ok) => setTimeout(ok, 15000));
          continue;
        }
      }
      doing = `Round ${round + 1}: ${test.name}${phone ? ', small screen' : ''}`;
      let r;
      const run = await quietly(async () => ((r = await runRandom(c, test, { seconds: Math.max(5, Math.min(roundSeconds(total, tests.length), Math.round(total - passed()))), phone })), 0));
      if (halt) break;
      if (run.code) {
        if (!round) stop(run.text);
        r = { name: test.name, actions: 0, pages: [], broken: [], code: 2, text: tail(run.text, 1) };
      }
      if (r.code === 2) console.log(`COULD NOT RUN  round ${round + 1}  ${r.text}`);
      for (const { fault, isNew } of addRound(book, r)) {
        const picture = `${fault.rule}.jpeg`;
        await savePicture(r.out, fault.state, join(dir, picture));
        fault.picture = relative(ROOT, join(dir, picture));
        if (isNew) fault.first = Date.now();
        if (isNew) console.log(`${sayDuration(passed()).padStart(10)}  NEW  ${fault.rule}  (${test.name}${phone ? ', small screen' : ''})`);
      }
      for (const error of addErrors(book, r)) {
        const picture = join(dir, 'errors', `${error.number}.jpeg`);
        mkdirSync(dirname(picture), { recursive: true });
        await savePicture(r.out, error.state, picture);
      }
      await write();
      if (passed() - said >= 1200 && total - passed() > 60) (said = passed()), console.log(`${sayDuration(passed()).padStart(10)}  ${book.rounds} rounds, ${book.actions} actions`);
    }
    state = halt ? 'stopped' : 'finished';
  } finally {
    if (state === 'running') state = 'failed';
    await write();
    process.off('SIGINT', onStop).off('SIGTERM', onStop);
  }
  const code = huntCode(book);
  console.log(`\n${['PASS', 'FAIL', 'COULD NOT RUN'][code]}  hunt  ${sayDuration(passed())}, ${book.rounds} rounds, ${book.actions} actions, ${book.pages.length} page${book.pages.length === 1 ? '' : 's'}: ${book.faults.length} different fault${book.faults.length === 1 ? '' : 's'}`);
  if (halt) console.log(`note: stopped before the ${sayDuration(total)} were over.`);
  const missed = tests.filter((t, i) => i >= book.rounds).map((t) => t.name);
  if (missed.length) console.log(`note: the time was too short for ${missed.join(', ')}.`);
  if (book.failed) console.log(`note: ${book.failed} rounds could not run.`);
  for (const f of book.faults) console.log(`\n  Rule    ${f.rule}  (${f.tests.join(', ')})\n  Seen    in ${f.rounds} of ${book.rounds} rounds\n  Page    ${f.page}\n  Steps   ${f.total > f.steps.length ? `${f.total - f.steps.length + 1} earlier steps, then: ` : ''}${f.steps.join('  >  ')}\n  Picture ${f.picture}`);
  if (book.errors.length) console.log(`\nnote: the browser reported ${book.errors.length} different error${book.errors.length === 1 ? '' : 's'}${book.moreErrors ? ', and more than the tool keeps' : ''}. Nobody has judged them yet. They are in "errors" in ${relative(ROOT, join(dir, 'hunt.json'))}, and in the report.`);
  if (!code) console.log('note: a pass means that this hunt found nothing with the rules that you have.');
  return code;
}

// A night has hundreds of reports. The charts need the shape, not each one.
const thin = (list) => list.filter((_, i) => i % Math.ceil(list.length / 240) === 0 || i === list.length - 1);

// A reader never sees half a file.
function replaceFile(file, text) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(`${file}.new`, text);
  renameSync(`${file}.new`, file);
}

/** The load, the disk and the containers of the testbench. A value that this computer does not give is null. */
async function measureNow(c) {
  let disk = null;
  try {
    const d = statfsSync(ROOT);
    disk = { free: d.bavail * d.bsize, size: d.blocks * d.bsize };
  } catch {}
  const ids = (await Promise.all([`com.docker.compose.project=${c.project}`, `testbench-random=${c.project}`].map((l) => docker('ps', '-q', '--filter', `label=${l}`)))).flatMap((r) => (r.code ? [] : r.out.split('\n').filter(Boolean)));
  const stats = ids.length ? await docker('stats', '--no-stream', '--format', '{{.CPUPerc}}|{{.MemUsage}}', ...ids) : null;
  const load = process.platform === 'win32' ? null : loadavg()[0];
  return { load, cores: cpus().length, where: process.env.TB_HOST ? "of Docker's machine" : 'of this computer', disk, stack: stats && addStats(stats.out) };
}

async function savePicture(out, index, to) {
  rmSync(join(out, 'state.jpeg'), { force: true });
  await docker('run', '--rm', '--network', 'none', '-v', `${out}:/out`, '--entrypoint', 'sh', IMAGE, '-c', `bombadil trace /out/trace.bin --state ${index} --screenshots /tmp/p >/dev/null && cp /tmp/p/${index}.* /out/state.jpeg`);
  if (existsSync(join(out, 'state.jpeg'))) copyFileSync(join(out, 'state.jpeg'), to);
}

async function waitReady(c) {
  const limit = Date.now() + (c.startSeconds ?? 180) * 1000;
  for (const target of c.ready ?? []) {
    let problem;
    while ((problem = await answers(target)) && Date.now() < limit) await new Promise((ok) => setTimeout(ok, 500));
    if (problem) return `${target.name ?? target.url} ${problem}`;
  }
  return null;
}

/** Builds the services that use the file from a copy of the code with the fault in it. The project's own files do not change. */
async function proveRandom(c, test) {
  const say = (ok, text) => (console.log(`${ok ? 'PASS' : 'FAIL'}  ${test.name}  ${text}`), ok);
  if (!test.plant) return say(false, 'has no "plant", so nothing proves that it can find a fault');
  const source = join(ROOT, test.plant.file);
  if (!existsSync(source)) stop(`${test.plant.file} does not exist.`);
  const text = readFileSync(source, 'utf8');
  if (text.split(test.plant.find).length !== 2) return say(false, `the text to replace must be in ${test.plant.file} exactly once`);
  const clean = await runRandom(c, test);
  if (clean.code) return sayRandom(clean), say(false, 'does not pass before the fault');
  const { model } = await sealedModel(c);
  const copy = join(RUN, 'plant', `random-${test.name}`);
  const planted = plantModel(model, ROOT, copy, test.plant.file);
  if (!planted.services.length) return say(false, `no service is built from ${test.plant.file}, so the fault cannot reach the product`);
  rmSync(copy, { recursive: true, force: true });
  for (const repo of repos()) {
    const r = await run('git', ['-C', repo, '-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard', '-z']);
    for (const f of r.out.split('\0').filter(Boolean)) {
      const path = join(repo, f);
      if (!planted.folders.some((dir) => !relative(dir, path).startsWith('..')) || !existsSync(path) || !statSync(path).isFile()) continue;
      const to = join(copy, relative(ROOT, path));
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(path, to);
    }
  }
  const inCopy = join(copy, test.plant.file);
  if (!existsSync(inCopy)) return say(false, `git does not list ${test.plant.file}`);
  writeFileSync(inCopy, text.replace(test.plant.find, () => test.plant.replace));
  try {
    const up = await compose(c, planted.model, 'up', '-d', '--build', '--no-deps', '--force-recreate', ...planted.services);
    if (up.code) return say(false, `the product does not start with the fault:\n${tail(up.all, 10)}`);
    const problem = await waitReady(c);
    if (problem) return say(false, `the product does not answer with the fault: ${problem}`);
    const r = await runRandom(c, test, { stopAtFault: true });
    if (r.code !== 1) return say(false, r.code ? `could not run with the fault: ${r.text}` : 'does NOT find the planted fault');
    return say(true, `finds the planted fault after ${r.broken[0].total} actions (rule ${r.broken[0].rule})`);
  } finally {
    const back = await compose(c, model, 'up', '-d', '--build', '--no-deps', '--force-recreate', ...planted.services);
    const problem = back.code ? tail(back.all, 5) : await waitReady(c);
    if (problem) console.log(`WARNING  the product did not come back without the fault. Run: .testbench/tb up\n${problem}`);
    rmSync(copy, { recursive: true, force: true });
  }
}

/** Everything that must be true after a fix, from an empty start. Stops at the first step that does not pass. */
async function verify(args) {
  const c = config();
  const keep = args.includes('--keep-data');
  if (args.some((a) => a !== '--keep-data')) stop('Use: .testbench/tb verify [--keep-data]');
  if (!(c.checks ?? []).length && !(c.random ?? []).length) stop('testbench.json has no "checks" and no "random", so there is nothing to verify with.');
  const from = Date.now();
  if (!keep) {
    // Old rows can hold the fault that you just corrected.
    const { model } = await sealedModel(c);
    const r = await compose(c, model, 'down', '--remove-orphans', '--volumes');
    if (r.code) stop(tail(r.all));
  }
  const steps = [['start and seal', up], ...((c.seed ?? []).length || c.signIn ? [['test data', seed]] : []), ...((c.checks ?? []).length ? [['checks', () => check(['--all'])]] : []), ...((c.random ?? []).length ? [['random tests', () => random([])]] : [])];
  for (const [title, work] of steps) {
    console.log(`\n== ${title}`);
    const code = await work();
    if (code) return console.log(`\n${code === 1 ? 'FAIL' : 'COULD NOT RUN'}  verify stopped at: ${title}`), code;
  }
  saveTime('verify', seconds(from), 0);
  console.log(`\nPASS  verify  ${steps.map(([t]) => t).join(', ')}  ${seconds(from)} s`);
  if (!(c.random ?? []).length) console.log('note: there is no random test.');
  return 0;
}

/* ---------- small commands ---------- */

const SKIP = new Set(['node_modules', 'bin', 'obj', 'dist', 'build', 'target', 'vendor', 'venv', '__pycache__', 'coverage', '.testbench']);
function* walk(dir) {
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (d.isDirectory()) {
      if (!SKIP.has(d.name) && (!d.name.startsWith('.') || d.name === '.github')) yield* walk(join(dir, d.name));
    } else if (d.isFile()) yield join(dir, d.name);
  }
}
function context() {
  const r = readContext(ROOT, [
    ...[...walk(ROOT)].map((f) => relative(ROOT, f)),
    // walk() leaves out the folders that start with a dot.
    ...['.claude', '.cursor'].flatMap((d) => (existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d), { recursive: true }).map((f) => join(d, String(f))) : [])).filter((f) => /^\.claude\/(CLAUDE\.md|rules\/.+\.md)$|^\.cursor\/rules\/.+\.mdc?$/.test(f)),
  ]);
  const file = join(RUN, 'context.jsonl');
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8').split('\n')[0]) : null;
  // The testbench must not count itself: "before" is the project without it.
  const own = r.skills.filter((s) => !s.hidden && s.name.startsWith('testbench-')).reduce((sum, s) => sum + s.tokens, 0);
  r.tokens.skills -= own;
  const total = r.tokens.files + r.tokens.skills;
  console.log(`An agent reads about ${total} tokens here before your first word.\n`);
  console.log(`Instruction files, about ${r.tokens.files} tokens. A tool reads only its own: Claude Code reads CLAUDE.md, Codex reads AGENTS.md.`);
  for (const f of r.always) console.log(`${String(f.tokens).padStart(8)}  ${f.path}${f.from ? `  (through ${f.from})` : ''}`);
  if (!r.always.length) console.log('          none');
  console.log(`\nNames and descriptions of ${r.skills.filter((s) => !s.hidden && !s.name.startsWith('testbench-')).length} skills, about ${r.tokens.skills} tokens${own ? `, and ${own} more for the testbench` : ''}.`);
  for (const s of r.skills.filter((x) => !x.hidden && !x.name.startsWith('testbench-')).sort((a, b) => b.tokens - a.tokens).slice(0, 10)) console.log(`${String(s.tokens).padStart(8)}  ${s.name}`);
  if (r.nested.length) console.log(`\nRead only for work in their folder:\n${r.nested.map((f) => `${String(f.tokens).padStart(8)}  ${f.path}`).join('\n')}`);
  console.log(`\n${r.problems.length ? `Look at these ${r.problems.length}:\n- ${r.problems.join('\n- ')}` : 'No broken paths, missing scripts or double lines.'}`);
  if (old) console.log(`\nThe first time (${old.at.slice(0, 10)}): about ${old.tokens} tokens, ${old.problems} problems.`);
  console.log('\nnote: this is only the project. Your personal settings, plugins and MCP servers also take space. Rules that disagree need a reader: see the testbench-guide skill.');
  mkdirSync(RUN, { recursive: true });
  appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), tokens: total, files: r.tokens.files, skills: r.tokens.skills, problems: r.problems.length })}\n`);
  return 0;
}

async function look() {
  const kinds = new Map();
  const hosts = new Map();
  const found = { compose: [], docker: [], build: [], ci: [], docs: [] };
  const tests = new Map();
  const add = (map, key, value = 1) => map.set(key, (map.get(key) ?? 0) + value);
  for (const file of walk(ROOT)) {
    const path = relative(ROOT, file);
    const name = basename(file);
    if (/^(docker-)?compose.*\.ya?ml$/.test(name)) found.compose.push(path);
    else if (/^(Dockerfile|Containerfile)|\.Dockerfile$/.test(name)) found.docker.push(path);
    else if (/^(package\.json|pom\.xml|build\.gradle(\.kts)?|go\.mod|Cargo\.toml|pyproject\.toml|requirements.*\.txt|Gemfile|composer\.json|mix\.exs|CMakeLists\.txt|Makefile|.*\.(sln|slnx|csproj|fsproj))$/.test(name)) found.build.push(path);
    else if (/^\.github\/workflows\/|^azure-pipelines|^\.gitlab-ci|^Jenkinsfile/.test(path) || /^azure-pipelines|^Jenkinsfile/.test(name)) found.ci.push(path);
    else if (/^(README|AGENTS|CLAUDE|CONTRIBUTING)\.md$/i.test(name)) found.docs.push(path);
    if (/(^|[./_-])(tests?|specs?)([./_-]|$)|Tests?\.\w+$/.test(path)) add(tests, dirname(path));
    const ext = extname(name) || name;
    if (/\.(md|lock|svg|map|snap)$|lock\.(json|yaml)$/.test(name) || statSync(file).size > 1_000_000) continue;
    const text = readFileSync(file, 'utf8');
    if (text.includes('\0')) continue;
    add(kinds, ext, text.split('\n').length);
    for (const host of new Set(outsideHosts(text))) hosts.set(host, [...(hosts.get(host) ?? []), path]);
  }
  const top = (map, n) => [...map].sort((a, b) => b[1] - a[1]).slice(0, n);
  const show = (title, list, n = 40) => {
    console.log(`\n${title} (${list.length})`);
    for (const x of list.slice(0, n)) console.log(`  ${x}`);
    if (list.length > n) console.log(`  … and ${list.length - n} more`);
  };
  console.log(`Lines per file type: ${top(kinds, 10).map(([k, n]) => `${k} ${n}`).join(', ')}`);
  show('Compose files', found.compose);
  show('Dockerfiles', found.docker);
  show('Build files', found.build);
  show('CI files (they name the real test commands)', found.ci);
  show('Read these', found.docs);
  show('Folders with tests', top(tests, 15).map(([k, n]) => `${k} (${n} files)`));
  show('Outside addresses in the code: who gets a call from this product?', [...hosts].sort((a, b) => b[1].length - a[1].length).map(([h, f]) => `${h}  ${f.length} file(s), for example ${f[0]}`));
  save('look', { ok: true });
  return 0;
}

function status() {
  const file = join(RUN, 'proofs.json');
  const proofs = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const approved = existsSync(CONFIG) && JSON.parse(readFileSync(CONFIG, 'utf8')).approved === true;
  const steps = [['look', '1. Look', 'look'], ['start', '2. Start', 'up'], ['sealed', '3. Seal', 'sealed'], ['data', '4. Test data', 'seed'], ['check', '5. Fast check', 'prove'], ['random', '6. Random test', 'prove']];
  const noPages = existsSync(CONFIG) && Array.isArray(JSON.parse(readFileSync(CONFIG, 'utf8')).random) && !JSON.parse(readFileSync(CONFIG, 'utf8')).random.length;
  for (const [key, title, command] of steps) {
    if (key === 'random' && noPages) {
      console.log(`[-] ${title.padEnd(15)} the product has no pages ("random" is empty)`);
      continue;
    }
    const p = proofs[key];
    const ok = p?.ok && (key !== 'look' || approved);
    const why = !p ? 'not done' : key === 'look' && !approved ? 'the user did not approve PLAN.md yet' : `${p.detail ?? ''} ${p.at.slice(0, 16).replace('T', ' ')} UTC`.trim();
    const old = ok && key !== 'look' && p.config !== configHash() ? '  (testbench.json changed after this: prove it again)' : '';
    console.log(`${ok ? (p.partly ? '[~]' : '[x]') : '[ ]'} ${title.padEnd(15)} ${why}${old}${ok && !old ? '' : `  -> .testbench/tb ${command}`}`);
  }
  const times = join(RUN, 'times.jsonl');
  if (existsSync(times)) {
    const by = new Map();
    for (const line of readFileSync(times, 'utf8').trim().split('\n')) {
      const t = JSON.parse(line);
      if (!t.code) by.set(t.label, [...(by.get(t.label) ?? []), t.seconds]);
    }
    console.log('\nTimes of the runs that passed (seconds)');
    for (const [label, list] of by) console.log(`  ${label.padEnd(28)} first ${list[0]}, last ${list.at(-1)}, best ${Math.min(...list)}, runs ${list.length}`);
  }
  return 0;
}

async function time(args) {
  const cut = args.indexOf('--');
  if (cut !== 1 || !args[2]) stop('Use: .testbench/tb time LABEL -- COMMAND');
  const from = Date.now();
  const r = await run(args[2], args.slice(3), { live: true });
  if (r.code === 126 || r.code === 127) stop(`"${args[2]}" does not exist on this computer, so there is no time.`);
  saveTime(args[0], seconds(from), r.code);
  console.log(`${args[0]}: ${seconds(from)} s, exit ${r.code}`);
  return r.code ? 1 : 0;
}

async function logs([service]) {
  for (const x of await containers(config())) {
    if (service ? x.service !== service : x.service === DOOR) continue;
    console.log(`--- ${x.service} (${x.status})\n${tail((await docker('logs', '--tail', service ? '200' : '15', x.id)).all, 200)}`);
  }
  return 0;
}

async function down(args) {
  const c = config();
  const { model } = await sealedModel(c);
  const r = await compose(c, model, 'down', '--remove-orphans', ...(args.includes('--data') ? ['--volumes'] : []));
  if (r.code) stop(tail(r.all));
  if (args.includes('--data')) {
    const volumes = (await docker('volume', 'ls', '-q')).out.split('\n').filter((v) => v.startsWith(`${c.project}-check-`));
    if (volumes.length) await docker('volume', 'rm', ...volumes);
  }
  console.log(args.includes('--data') ? 'Stopped. The test data and the packages of the checks are deleted.' : 'Stopped. The test data is still there.');
  return 0;
}

async function review([action, ...rest]) {
  const dir = join(RUN, 'review');
  const plan = join(dir, 'plan.json');
  if (action === 'start') {
    if (existsSync(plan)) stop('A review exists in .testbench/run/review. Go on with: .testbench/tb review status. For a new one, move that folder away first.');
    const paths = new Set();
    for (const repo of repos()) {
      const r = await run('git', ['-C', repo, '-c', 'core.quotePath=false', 'ls-files', '--cached', '--others', '--exclude-standard']);
      if (r.code) stop(`git cannot list the files:\n${tail(r.all, 5)}`);
      for (const f of r.out.split('\n').filter(Boolean)) paths.add(join(relative(ROOT, repo), f));
    }
    const files = [];
    for (const path of [...paths].filter(isCode).sort()) {
      if (!existsSync(join(ROOT, path)) || !statSync(join(ROOT, path)).isFile()) continue;
      const data = readFileSync(join(ROOT, path));
      if (!data.includes(0)) files.push({ path, lines: data.toString().split('\n').length, hash: hash(data) });
    }
    if (!files.length) stop('There is no code here.');
    const areas = start(dir, files);
    for (const a of areas) console.log(`${a.id}  ${String(a.lines).padStart(6)} lines  ${String(a.files.length).padStart(4)} files  ${a.name}`);
    console.log(`\n${files.length} files in ${areas.length} areas. The file lists are in .testbench/run/review/plan.json`);
    return 0;
  }
  if (action !== 'status' && action !== 'report') stop('Use: .testbench/tb review start | status | report');
  if (!existsSync(plan) && action === 'report') {
    const measured = measurements(RUN);
    if (!measured.hunt && !measured.times.length && !measured.context.length) stop('There is nothing to report: no review, no hunt and no times.');
    console.log(report(HERE, dir, existsSync(CONFIG) ? config().name : basename(ROOT), noReview(), undefined, measured));
    console.log('note: nobody did a code review, and the report says so.');
    return 0;
  }
  if (!existsSync(plan)) stop('No review yet. Start with: .testbench/tb review start');
  const s = state(ROOT, dir);
  if (action === 'report') {
    if (s.problems.length) stop(`Correct these first:\n- ${s.problems.join('\n- ')}`);
    console.log(report(HERE, dir, existsSync(CONFIG) ? config().name : basename(ROOT), s, undefined, measurements(RUN)));
  } else console.log(`Read ${s.readFiles} of ${s.files} files. Findings: ${['confirmed', 'suspected', 'rejected'].map((k) => `${s.findings.filter((f) => f.status === k).length} ${k}`).join(', ')}.`);
  const open = [...s.problems, ...openPoints(s)];
  for (const point of open) console.log(`OPEN  ${point}`);
  if (!open.length) console.log('PASS  the review is finished');
  return open.length && action === 'status' ? 1 : 0;
}

const [name, ...rest] = process.argv.slice(2);
const commands = { look, context, up, sealed: async () => ((await provesSealed(config())) ? 0 : 1), seed, check, random, hunt, prove, verify, review, status, time, logs, down };
try {
  if (!Object.hasOwn(commands, name ?? '')) {
    console.log(HELP);
    process.exitCode = !name || name === 'help' || name === '--help' ? 0 : 2;
  } else process.exitCode = await commands[name](rest);
} catch (e) {
  if (!(e instanceof CannotRun)) throw e;
  console.error(`COULD NOT RUN  ${e.message}`);
  process.exitCode = 2;
}
