// The random tests: a program (Bombadil) clicks and types at random in the product, and checks your rules after every action.
// This file has the parts that need no Docker. tb.mjs runs them.
import { isAbsolute, join, relative } from 'node:path';

export const BOMBADIL = '0.9.0';
/** Bombadil's own image is only for Intel. This one is for both kinds of processor. The sums are the ones of the release. */
export const IMAGE_FILE = `FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium-headless-shell socat ca-certificates curl fonts-dejavu-core && rm -rf /var/lib/apt/lists/*
RUN curl -fsSL -o /usr/local/bin/bombadil https://github.com/antithesishq/bombadil/releases/download/v${BOMBADIL}/bombadil-$(uname -m)-linux \\
 && { [ "$(uname -m)" = x86_64 ] && echo 8c5d4a2963a2856931f3251630c5627b8b5e84cd1c5f02f0198f6db23c00b7a4 || echo 8e3203b60dd072436373b087e6d6da889460052a0b173ef75400a051bfbd8ba7; } | sed 's#$#  /usr/local/bin/bombadil#' | sha256sum -c \\
 && chmod +x /usr/local/bin/bombadil
ENV CHROME=/usr/bin/chromium-headless-shell
`;
export const IMAGE = `agentic-testbench-random:${BOMBADIL}`;
const FEW = 10;

const quote = (text) => `'${String(text).replace(/'/g, `'\\''`)}'`;

export function randomProblems(tests, doors) {
  const out = [];
  const names = new Set();
  for (const t of tests ?? []) {
    const id = `Random test "${t.name ?? '(no name)'}"`;
    if (!/^[a-z0-9][a-z0-9-]*$/.test(t.name ?? '')) out.push(`${id}: the name must have only a-z, 0-9 and "-".`);
    if (names.has(t.name)) out.push(`Two random tests have the name "${t.name}".`);
    names.add(t.name);
    if (!t.rules) out.push(`${id} needs "rules", a .ts file in .testbench/random/.`);
    if (t.plant && !(t.plant.file && t.plant.find && typeof t.plant.replace === 'string')) out.push(`${id}: "plant" needs "file", "find" and "replace".`);
    let url;
    try {
      url = new URL(t.url);
    } catch {
      out.push(`${id} needs "url", the page to start on.`);
      continue;
    }
    // Random clicks belong only in the sealed stack.
    if (!['localhost', '127.0.0.1'].includes(url.hostname)) out.push(`${id}: ${url.hostname} is not this computer. Random clicks run only against the sealed stack.`);
    else if (doors && !doors.some((d) => d.published === Number(url.port || 80))) out.push(`${id}: no service of the stack has port ${url.port || 80}.`);
  }
  return out;
}

/** What runs in the container. It has the same addresses as the user's browser, but only the sealed networks. */
export function script(test, doors, { seconds, phone, stopAtFault }) {
  const [width, height] = phone ? [390, 844] : [1280, 800];
  return [
    'if socat -T3 /dev/null TCP:1.1.1.1:443,connect-timeout=3 2>/dev/null; then echo NOT-SEALED; exit 3; fi',
    ...doors.map((d) => `socat TCP-LISTEN:${d.published},fork,reuseaddr TCP:${d.service}:${d.target} &`),
    'sleep 0.3; cd /rules',
    `bombadil browser test --headless --no-sandbox --width ${width} --height ${height} --time-limit ${seconds}s ${stopAtFault ? '--exit-on-violation ' : ''}--output-path /out/trace.bin --output-path-overwrite ${quote(test.url)} ./${quote(test.rules.split('/').at(-1))} > /out/log.txt 2>&1`,
    'code=$?; [ -f /out/trace.bin ] && bombadil trace /out/trace.bin --json > /out/trace.jsonl 2>>/out/log.txt',
    'exit $code',
  ].join('\n');
}

export function sayAction(action) {
  if (!action) return 'open the page';
  if (typeof action === 'string') return action.toLowerCase();
  const [kind, value] = Object.entries(action)[0];
  const f = value?.fingerprint;
  const target = f ? ` ${f.tag ?? ''} "${(f.text_content || f.id || f.name || '').trim().slice(0, 40)}"` : '';
  const typed = typeof value === 'string' ? value : value?.text ?? value?.key;
  return `${kind.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase()}${target}${typed ? ` ${JSON.stringify(String(typed).slice(0, 40))}` : ''}`;
}

// The readings of Bombadil's own rules. They are in the trace when the rules file takes something from its defaults.
const ERRORS = /^(consoleErrorEntries|uncaughtExceptions|\w*rejections?)$/i;
const MOST = 200;

/** One error of the browser as text: the message, then where it came from. */
export function sayError(e) {
  if (typeof e !== 'object' || !e) return String(e);
  const plain = (x) => (typeof x === 'string' ? x : JSON.stringify(x));
  const message = Array.isArray(e.args) ? e.args.map(plain).join(' ') : e.message ?? e.text ?? e.reason;
  if (message == null) return JSON.stringify(e).slice(0, 1500);
  const frames = (Array.isArray(e.stackTrace) ? e.stackTrace : []).slice(0, 6).map((f) => `  at ${f.name || '(no name)'} (${f.url}:${f.line}:${f.column})`);
  return [plain(message).slice(0, 1200), ...frames].join('\n');
}

/** Two errors with the same key are the same error: other ids, addresses and columns do not make a new one. */
export const errorKey = (text) => text
  .replace(/https?:\/\/[^\s"')]*?([\w.-]+\.\w+:\d+)(?::\d+)?/g, '$1')
  .replace(/https?:\/\/[^/\s"')]+/g, '')
  .replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id')
  .replace(/(?<![:\d])\d{4,}/g, '#')
  .split('\n').slice(0, 2).join('\n').slice(0, 400);

/** Reads the trace: what the run did, and the first time that each rule broke, with the steps before it. */
export function readTrace(text, host) {
  const states = text.split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const pages = new Set();
  const broken = new Map();
  const errors = new Map();
  let more = false;
  const steps = [];
  let actions = 0;
  let error;
  let fresh = [];
  for (const { index, metadata, error: end } of states) {
    if (end && end.kind !== 'time_limit') error = end.message ?? end.kind ?? String(end);
    if (!metadata) continue;
    if (metadata.action) actions++;
    steps.push(sayAction(metadata.action));
    let url;
    try {
      url = new URL(metadata.state.url);
    } catch {
      continue;
    }
    // The picture of a state can be older than its content. The next one on the same page shows the fault.
    for (const f of fresh) if (f.page === url.pathname + url.search) f.picture = index;
    fresh = [];
    if (url.host === host) pages.add(url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}|(?<=\/)\d+(?=\/|$)/g, ':id'));
    for (const s of metadata.snapshots ?? []) {
      if (!ERRORS.test(s.name) || !Array.isArray(s.value)) continue;
      for (const e of s.value) {
        const text = sayError(e);
        const key = errorKey(text);
        if (errors.has(key)) continue;
        if (errors.size >= MOST) { more = true; continue; }
        errors.set(key, { key, text, page: url.pathname + url.search, picture: index, steps: steps.slice(-12), total: steps.length - 1 });
      }
    }
    for (const v of metadata.violations ?? []) {
      const rule = typeof v === 'string' ? v : v.name;
      if (broken.has(rule)) continue;
      const fault = { rule, page: url.pathname + url.search, picture: index, steps: steps.slice(-6), total: steps.length - 1 };
      broken.set(rule, fault);
      fresh.push(fault);
    }
  }
  return { actions, pages: [...pages], broken: [...broken.values()], errors: [...errors.values()], moreErrors: more, error };
}

/** 0 no rule broke, 1 a rule broke, 2 the run proves nothing. */
export function verdict(r) {
  if (r.broken.length) return { code: 1, text: `${r.broken.length} rule${r.broken.length > 1 ? 's' : ''} broke` };
  if (!r.pages.length) return { code: 2, text: 'the browser never saw a page of the product' };
  if (r.actions < FEW) return { code: 2, text: `only ${r.actions} actions: the test found nothing to click, so it proves nothing${r.error ? ` (${r.error})` : ''}` };
  if (r.error) return { code: 2, text: `the run stopped early: ${r.error}` };
  return { code: 0, text: 'no rule broke' };
}

/** "2h", "1h30m", "45m", "90s" to seconds. */
export function duration(text) {
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text ?? '');
  return (m && text && Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)) || null;
}

export function sayDuration(seconds) {
  const s = Math.round(seconds);
  if (s < 120) return `${s} s`;
  const minutes = Math.round(s / 60);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`;
}

export const newBook = () => ({ rounds: 0, failed: 0, actions: 0, pages: [], faults: [], errors: [] });

/** Puts one round in the book. Returns the faults to save a picture of: the new ones, and those with a shorter way to them. */
export function addRound(book, r) {
  book.rounds++;
  book.actions += r.actions;
  book.pages = [...new Set([...book.pages, ...r.pages])];
  if (r.code === 2) book.failed++;
  const out = [];
  for (const b of r.broken) {
    const old = book.faults.find((f) => f.rule === b.rule);
    if (old) old.rounds++, (old.tests = [...new Set([...old.tests, r.name])]);
    if (old && old.total <= b.total) continue;
    const fault = { tests: old?.tests ?? [r.name], rule: b.rule, rounds: 1, phone: r.phone, page: b.page, steps: b.steps, total: b.total, state: b.picture };
    if (old) Object.assign(old, fault, { rounds: old.rounds });
    else book.faults.push(fault);
    out.push({ fault: old ?? fault, isNew: !old });
  }
  return out;
}

/**
 * Puts the errors of one round in the book. A rule such as "nothing in the error log" is one fault, also when ten different errors break it.
 * Here each of them counts. Returns the ones to save a picture of.
 */
export function addErrors(book, r) {
  const out = [];
  if (r.moreErrors) book.moreErrors = true;
  for (const { picture, ...e } of r.errors ?? []) {
    const old = book.errors.find((x) => x.key === e.key);
    if (old) old.rounds++, (old.tests = [...new Set([...old.tests, r.name])]);
    if (!old && book.errors.length >= MOST) book.moreErrors = true;
    if (old ? old.total <= e.total : book.errors.length >= MOST) continue;
    const error = { ...e, number: old?.number ?? book.errors.length + 1, tests: old?.tests ?? [r.name], rounds: old?.rounds ?? 1, phone: r.phone, state: picture };
    if (old) Object.assign(old, error);
    else book.errors.push(error);
    out.push(old ?? error);
  }
  return out;
}

/** Short enough that each test gets a round on a large and on a small screen, and never so long that the data makes the product slow. */
export const roundSeconds = (total, tests) => Math.max(10, Math.min(120, Math.floor(total / (tests * 2)) - 6));

/** A hunt in which most rounds could not run is not a hunt that found nothing. */
export const huntCode = (book) => (book.faults.length ? 1 : !book.rounds || book.failed * 2 > book.rounds ? 2 : 0);

/** The same stack, but the services that use this file get it from a copy of the code. */
export function plantModel(model, root, copy, file) {
  const out = structuredClone(model);
  const services = [];
  const folders = new Set();
  const inside = (dir, path) => {
    const r = relative(dir, path);
    return !r.startsWith('..') && !isAbsolute(r);
  };
  const move = (path) => (folders.add(path), join(copy, relative(root, path)));
  const has = (dir) => typeof dir === 'string' && isAbsolute(dir) && inside(root, dir) && inside(dir, join(root, file));
  for (const [name, s] of Object.entries(out.services ?? {})) {
    let hit = false;
    if (s.build && has(s.build.context)) {
      if (isAbsolute(s.build.dockerfile ?? '') && inside(s.build.context, s.build.dockerfile)) s.build.dockerfile = relative(s.build.context, s.build.dockerfile);
      s.build.context = move(s.build.context);
      hit = true;
    }
    for (const m of s.volumes ?? []) if (m.type === 'bind' && has(m.source)) (m.source = move(m.source)), (hit = true);
    if (hit) services.push(name);
  }
  return { model: out, services, folders: [...folders] };
}
