// The book-keeping of a full review: which files are read, which findings are checked, and the report. It changes nothing in the code.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const LENSES = ['correctness', 'security', 'performance', 'database', 'reliability', 'integrations'];
export const SEVERITIES = ['critical', 'high', 'medium', 'low'];
const AREA_LINES = 6000;
const NOT_CODE = /(^|\/)(node_modules|bin|obj|dist|vendor|\.git|\.testbench|\.claude|\.agents)\/|(^|\/)[^/]*(\.lock|-lock\.(json|yaml)|\.min\.(js|css)|\.map|\.snap|\.sum)$|\.(png|jpe?g|gif|ico|svg|webp|pdf|woff2?|ttf|eot|zip|gz|jar|dll|exe|xlsx?|pptx?|docx?|mp4|csv)$/i;

export const isCode = (path) => !NOT_CODE.test(path);
export const hash = (data) => createHash('sha1').update(data).digest('hex');

/** Divides the files into areas that one reviewer can read, along the folders. */
export function divide(files, limit = AREA_LINES) {
  const areas = [];
  const visit = (list, depth, name) => {
    const lines = list.reduce((sum, f) => sum + f.lines, 0);
    const groups = new Map();
    for (const f of list) {
      const part = f.path.split('/');
      const key = part.length > depth + 1 ? part[depth] : '';
      groups.set(key, [...(groups.get(key) ?? []), f]);
    }
    if (lines <= limit || (groups.size === 1 && groups.has(''))) {
      let batch = [];
      let size = 0;
      const batches = [];
      for (const f of list) {
        if (batch.length && size + f.lines > limit) (batches.push(batch), (batch = []), (size = 0));
        batch.push(f);
        size += f.lines;
      }
      batches.push(batch);
      batches.forEach((b, i) => areas.push({ name: (name || 'top folder') + (batches.length > 1 ? ` (${i + 1} of ${batches.length})` : ''), files: b }));
      return;
    }
    for (const [key, group] of groups) visit(group, key ? depth + 1 : 99, key ? (name ? `${name}/${key}` : key) : `${name || 'top folder'} (files)`);
  };
  if (files.length) visit(files, 0, '');
  // Small neighbours go together, so that a reviewer is not started for ten lines.
  const out = [];
  for (const a of areas) {
    const lines = a.files.reduce((s, f) => s + f.lines, 0);
    const last = out.at(-1);
    if (last && last.lines + lines <= limit / 2) (last.names.push(a.name), last.files.push(...a.files), (last.lines += lines));
    else out.push({ names: [a.name], files: [...a.files], lines });
  }
  return out.map((a, i) => ({ id: `A${String(i + 1).padStart(2, '0')}`, name: a.names.length > 3 ? `${a.names.slice(0, 2).join(', ')} and ${a.names.length - 2} more` : a.names.join(', '), lines: a.lines, files: a.files }));
}

const hasSecret = (text) => /AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|gh[pousr]_[A-Za-z0-9]{30,}|sk-[A-Za-z0-9_-]{24,}|SG\.[\w-]{16,}\.|eyJ[\w-]{15,}\.eyJ[\w-]{15,}/.test(text);

export function findingProblems(f, name, known = () => true) {
  const out = [];
  const need = (ok, text) => ok || out.push(`${name}: ${text}`);
  need(f.id && name === `${f.id}.json`, 'the file name must be <id>.json');
  for (const key of ['title', 'summary', 'impact', 'evidence', 'fix', 'foundBy']) need(typeof f[key] === 'string' && f[key].trim(), `"${key}" is empty`);
  need(LENSES.includes(f.lens), `"lens" must be one of ${LENSES.join(', ')}`);
  need(SEVERITIES.includes(f.severity), `"severity" must be one of ${SEVERITIES.join(', ')}`);
  need(['confirmed', 'suspected', 'rejected'].includes(f.status), '"status" must be confirmed, suspected or rejected');
  need(Array.isArray(f.where) && f.where.length && f.where.every((w) => typeof w === 'string'), '"where" needs at least one "path:line"');
  for (const w of Array.isArray(f.where) ? f.where : []) need(known(String(w).replace(/:\d+(-\d+)?$/, '')), `"where" names a file that does not exist: ${w}`);
  need(Array.isArray(f.acceptance) && f.acceptance.length, '"acceptance" needs at least one point');
  for (const path of new Set(localPaths(f))) need(false, `names a local file that the reader does not have: ${path}. Put its content in the text, or the file in review/files/${f.id}/`);
  if (f.checkedBy) need(f.checkedBy !== f.foundBy, 'the reviewer who found it cannot also check it');
  if (f.status === 'rejected') need(f.checkedBy && f.rejectedBecause, 'a rejected finding needs "checkedBy" and "rejectedBecause"');
  // What a finding can also have. The report shows each one that is there.
  for (const key of ['part', 'expected', 'actual', 'risk', 'decision']) need(f[key] == null || typeof f[key] === 'string', `"${key}" must be text`);
  for (const key of ['steps', 'related']) need(f[key] == null || (Array.isArray(f[key]) && f[key].every((x) => typeof x === 'string')), `"${key}" must be a list of texts`);
  need(f.code == null || (Array.isArray(f.code) && f.code.every((c) => c?.where && typeof c.text === 'string')), '"code" must be a list of { where, text }');
  for (const key of ['test', 'change']) need(f[key] == null || (f[key].file && typeof f[key].text === 'string'), `"${key}" must be { file, text }`);
  // Never repeat a secret in a report. These are the usual shapes of real keys.
  need(!hasSecret(JSON.stringify(f)), 'it seems to hold a secret. Name the file and the line, never the value');
  return out;
}

/** The reader of the report has only the report. A path on this computer tells them nothing. */
export function localPaths(value) {
  return JSON.stringify(value).match(/(?:\/Users\/|\/home\/|\/private\/|\/tmp\/|\/var\/folders\/|[A-Z]:\\\\|\.testbench\/run\/)[\w.~-][^\s"'`,;)]*/g) ?? [];
}

export const needsCheck = (f) => f.status !== 'rejected' && ['critical', 'high'].includes(f.severity) && !f.checkedBy;

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
function folder(path) {
  if (!existsSync(path)) return [];
  return readdirSync(path).filter((n) => n.endsWith('.json')).sort().map((n) => {
    try {
      return [n, readJson(join(path, n))];
    } catch (e) {
      return [n, null, `${n}: not correct JSON (${e.message})`];
    }
  });
}

export function state(root, dir) {
  const plan = readJson(join(dir, 'plan.json'));
  const all = plan.areas.flatMap((a) => a.files);
  const paths = new Set(all.map((f) => f.path));
  const problems = [];
  const read = new Set();
  const lenses = new Map(LENSES.map((l) => [l, []]));
  for (const [name, r, error] of folder(join(dir, 'read'))) {
    if (error || !r.reviewer || !Array.isArray(r.files)) {
      problems.push(error ?? `read/${name}: needs "reviewer" and "files"`);
      continue;
    }
    for (const file of r.files) paths.has(file) ? read.add(file) : problems.push(`read/${name}: ${file} is not in the plan`);
    for (const lens of r.lenses ?? []) lenses.has(lens) ? lenses.get(lens).push(r.reviewer) : problems.push(`read/${name}: unknown lens ${lens}`);
  }
  const findings = [];
  for (const [name, f, error] of folder(join(dir, 'findings'))) {
    if (error) problems.push(error);
    else problems.push(...findingProblems(f, name, (p) => existsSync(join(root, p)))), findings.push(f);
  }
  const attached = join(dir, 'files');
  for (const f of findings) {
    const own = join(attached, String(f.id));
    f.files = existsSync(own) ? readdirSync(own).sort().map((n) => ({ name: n, text: readFileSync(join(own, n), 'utf8') })) : [];
    for (const file of f.files) {
      if (file.text.includes('\0') || file.text.length > 100_000) problems.push(`files/${f.id}/${file.name}: only text files up to 100 kB can go in the report`);
      if (hasSecret(file.text)) problems.push(`files/${f.id}/${file.name}: it seems to hold a secret`);
    }
  }
  const ids = new Set(findings.map((f) => f.id));
  const summary = existsSync(join(dir, 'summary.json')) ? readJson(join(dir, 'summary.json')) : null;
  for (const path of new Set(localPaths(summary ?? {}))) problems.push(`summary.json: names a local file that the reader does not have: ${path}`);
  for (const t of summary?.tasks ?? []) for (const id of t.findings ?? []) if (!ids.has(id)) problems.push(`summary.json: task "${t.title}" names ${id}, which does not exist`);
  const inTasks = new Set((summary?.tasks ?? []).flatMap((t) => t.findings ?? []));
  const unread = plan.areas.map((a) => ({ id: a.id, name: a.name, files: a.files.filter((f) => !read.has(f.path)) })).filter((a) => a.files.length);
  return {
    plan, findings, summary, problems, unread,
    files: all.length,
    readFiles: read.size,
    openLenses: [...lenses].filter(([, who]) => !who.length).map(([l]) => l),
    unchecked: findings.filter(needsCheck),
    noTask: findings.filter((f) => f.status !== 'rejected' && f.severity !== 'low' && !inTasks.has(f.id)),
    changed: all.filter((f) => !existsSync(join(root, f.path)) || hash(readFileSync(join(root, f.path))) !== f.hash).map((f) => f.path),
  };
}

export function openPoints(s) {
  const out = [];
  if (s.unread.length) out.push(`${s.files - s.readFiles} of ${s.files} files are not read: ${s.unread.slice(0, 6).map((a) => `${a.id} ${a.name} (${a.files.length})`).join(', ')}${s.unread.length > 6 ? ', …' : ''}`);
  if (s.openLenses.length) out.push(`nobody looked at the whole product for: ${s.openLenses.join(', ')}`);
  if (s.unchecked.length) out.push(`a second reviewer must check these critical and high findings: ${s.unchecked.map((f) => f.id).join(', ')}`);
  if (s.noTask.length) out.push(`not in a task in summary.json: ${s.noTask.map((f) => f.id).join(', ')}`);
  if (!s.summary) out.push('summary.json does not exist');
  else if ((s.summary.quietRounds ?? 0) < 1) out.push('the last round still found something important ("quietRounds" is 0)');
  if (s.changed.length) out.push(`the code changed after the start: ${s.changed.slice(0, 5).join(', ')}${s.changed.length > 5 ? ` and ${s.changed.length - 5} more` : ''}`);
  return out;
}

export function start(dir, files) {
  mkdirSync(join(dir, 'read'), { recursive: true });
  mkdirSync(join(dir, 'findings'), { recursive: true });
  const areas = divide(files);
  writeFileSync(join(dir, 'plan.json'), JSON.stringify({ startedAt: new Date().toISOString(), areas }, null, 1));
  return areas;
}

export function report(here, dir, name, s, builtAt = new Date().toISOString(), measured = {}) {
  const data = {
    name, reviewed: Boolean(s.plan.startedAt), startedAt: s.plan.startedAt, builtAt, files: s.files, readFiles: s.readFiles,
    lines: s.plan.areas.reduce((sum, a) => sum + a.lines, 0), open: s.plan.startedAt ? openPoints(s) : [], findings: s.findings, summary: s.summary ?? {}, ...measured,
  };
  const json = JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028|\u2029/g, ' ');
  const out = join(dir, 'report.html');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, readFileSync(join(here, 'report.html'), 'utf8').replace('/*DATA*/null', () => json));
  return out;
}

/** For a report when nobody did a review. The report says so on each page about it. */
export const noReview = () => ({ plan: { startedAt: null, areas: [] }, files: 0, readFiles: 0, findings: [], summary: null, problems: [] });

const picture = (path) => `data:image/jpeg;base64,${readFileSync(path, 'base64')}`;
const pictures = (dir) => (existsSync(dir) ? readdirSync(dir).filter((n) => /\.jpe?g$/.test(n)).sort().map((n) => join(dir, n)) : []);

// These rules break when the browser reports an error. The errors are in the list one by one, so the rule is not one more.
const ABOUT_ERRORS = /^no(UncaughtExceptions|UnhandledPromiseRejections|ConsoleErrors)$/;

/**
 * What the hunt found, one by one. Sorted: run/hunt-findings/<id>.json, in the format of a review finding, with pictures in run/hunt-findings/<id>/.
 * A broken rule or an error in hunt.json that no finding "covers" is still in the list, as "not sorted": nobody has judged it.
 * Each finding shows what it covers, so that a text that covers too much is seen.
 */
export function huntFindings(run, { faults = [], errors = [] } = {}) {
  const dir = join(run, 'hunt-findings');
  const problems = [];
  const found = [];
  for (const [name, f, error] of folder(dir)) {
    if (error) { problems.push(error); continue; }
    const full = { foundBy: 'the bug hunt', ...f };
    problems.push(...findingProblems(full, name));
    const right = full.covers == null || (Array.isArray(full.covers) && full.covers.every((x) => typeof x === 'string' && x.trim().length > 7));
    if (!right) problems.push(`${name}: "covers" must be a list of names of rules or texts from the errors, each of 8 characters or more`);
    found.push({ ...full, explains: [], files: [], images: pictures(join(dir, String(f.id))).map(picture) });
  }
  if (problems.length) throw new Error(`Correct run/hunt-findings first:\n${problems.join('\n')}`);
  const open = [];
  const add = (id, title, x, shot, summary, evidence, hit) => {
    const by = found.filter((f) => f.covers?.some(hit));
    for (const f of by) f.explains.push(title);
    if (by.length) return;
    const steps = x.steps ?? [];
    open.push({ id, title, severity: 'unsorted', status: 'unsorted', lens: '', part: /^\/([\w-]+)/.exec(x.page)?.[1] ?? '', rounds: x.rounds, summary: `${summary} Nobody has judged yet how serious it is.`, impact: '', where: [x.page], evidence, fix: '', acceptance: [],
      steps: [...(x.total >= steps.length && x.total ? [`${x.total - steps.length + 1} earlier steps`] : []), ...steps], files: [], images: existsSync(shot) ? [picture(shot)] : [] });
  };
  faults.forEach((f, i) => {
    if (errors.length && ABOUT_ERRORS.test(f.rule)) return;
    add(`RULE-${i + 1}`, f.rule, f, join(run, 'hunt', `${f.rule}.jpeg`), 'This rule broke during random clicks.', `The rule ${f.rule} broke.`, (x) => x === f.rule);
  });
  for (const e of errors) add(`ERROR-${e.number}`, e.text.split('\n')[0].slice(0, 160), e, join(run, 'hunt/errors', `${e.number}.jpeg`), 'The browser reported this error during random clicks.', e.text, (x) => e.text.includes(x));
  return found.length + open.length ? { huntFindings: [...found, ...open] } : {};
}

/** What the hunt and the checks left in .testbench/run: the pages "Bug hunt", "Resources" and "Speed" of the report. */
export function measurements(run) {
  const lines = (name) => (existsSync(join(run, name)) ? readFileSync(join(run, name), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);
  const out = { times: [], context: lines('context.jsonl') };
  const file = join(run, 'hunt/hunt.json');
  let found;
  if (existsSync(file)) {
    const { page, doing, nextReport, code, errors: all, ...hunt } = JSON.parse(readFileSync(file, 'utf8'));
    found = { faults: hunt.faults, errors: all };
    out.hunt = { ...hunt, faults: hunt.faults.map(({ picture, ...f }) => {
      const image = join(run, 'hunt', `${f.rule}.jpeg`);
      return existsSync(image) ? { ...f, image: `data:image/jpeg;base64,${readFileSync(image, 'base64')}` } : f;
    }) };
  }
  Object.assign(out, huntFindings(run, found));
  const by = {};
  // A command that failed can stop early, so its time says nothing.
  for (const t of lines('times.jsonl')) if (!t.code) (by[t.label] ??= []).push(t.seconds);
  out.times = Object.entries(by).map(([label, all]) => (all.sort((a, b) => a - b), { label, count: all.length, median: all[Math.floor(all.length / 2)], low: all[0], high: all.at(-1) })).sort((a, b) => a.median - b.median);
  return out;
}
