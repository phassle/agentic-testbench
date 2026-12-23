// What a coding agent reads in this project before it does anything, and what is wrong with it. It only reads.
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';

// Read at each start, or by one of the tools.
const ALWAYS = /^(CLAUDE|CLAUDE\.local|AGENTS|AGENTS\.override|GEMINI)\.md$|^\.claude\/(CLAUDE\.md|rules\/.+\.md)$|^\.github\/copilot-instructions\.md$|^\.cursorrules$|^\.windsurfrules$|^\.cursor\/rules\/.+\.mdc?$/;
const NESTED = /\/(CLAUDE|AGENTS|GEMINI)\.md$/;
const SKILL_FOLDERS = ['.claude/skills', '.agents/skills', '.github/skills', '.opencode/skills'];
/** About four characters are one token. It is an estimate, good enough to compare before and after. */
export const tokens = (text) => Math.ceil(text.length / 4);

function skillsIn(root) {
  const seen = new Map();
  for (const folder of SKILL_FOLDERS) {
    if (!existsSync(join(root, folder))) continue;
    for (const name of readdirSync(join(root, folder)).sort()) {
      const file = join(root, folder, name, 'SKILL.md');
      if (!existsSync(file)) continue;
      const text = readFileSync(file, 'utf8');
      const head = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? '';
      const own = head.match(/^name:\s*(.+)$/m)?.[1].replace(/^["']|["']$/g, '').trim() ?? name;
      const description = head.match(/^description:\s*([\s\S]*?)(?=^\S+:|$(?![\s\S]))/m)?.[1].trim() ?? '';
      seen.set(`${folder}/${name}`, { path: `${folder}/${name}/SKILL.md`, real: realpathSync(file), name: own, hidden: /^disable-model-invocation:\s*true/m.test(head), tokens: tokens(own + description), body: tokens(text), described: Boolean(description) });
    }
  }
  return [...seen.values()];
}

/** files: the paths of the project, from its root. */
export function readContext(root, files) {
  const problems = [];
  const always = new Map();
  const text = (path) => readFileSync(join(root, path), 'utf8');
  const put = (path, from) => {
    const real = realpathSync(join(root, path));
    if ([...always.values()].some((x) => x.real === real)) return;
    const body = text(path);
    always.set(path, { path, real, from, tokens: tokens(body), lines: body.split('\n').length, body });
    if (!/CLAUDE(\.local)?\.md$/.test(basename(path)) && !from) return;
    // Claude Code puts the text of @file in the place of the line.
    for (const m of body.replace(/```[\s\S]*?```|`[^`]*`/g, '').matchAll(/(?:^|\s)@((?:\.{0,2}\/)?[\w./-]+\.\w+)/g)) {
      const target = relative(root, resolve(root, dirname(path), m[1]));
      if (target.startsWith('..')) continue;
      if (existsSync(join(root, target))) put(target, path);
      else problems.push(`${path} takes in @${m[1]}, and that file does not exist`);
    }
  };
  for (const f of files.filter((x) => ALWAYS.test(x)).sort()) if (existsSync(join(root, f))) put(f);
  const nested = files.filter((f) => NESTED.test(f) && !ALWAYS.test(f) && !always.has(f) && existsSync(join(root, f))).map((path) => ({ path, tokens: tokens(text(path)), body: text(path) }));

  const all = files.map((f) => `/${f}\n`).join('');
  for (const f of [...always.values(), ...nested]) {
    const here = dirname(f.path);
    const scripts = [join(root, here), root].map((d) => join(d, 'package.json')).filter(existsSync).flatMap((p) => { try { return Object.keys(JSON.parse(readFileSync(p, 'utf8')).scripts ?? {}); } catch { return []; } });
    const told = new Set();
    const tell = (what) => told.has(what) || (told.add(what), problems.push(`${f.path} ${what}`));
    for (const [, code] of f.body.replace(/```[\s\S]*?```/g, '').matchAll(/`([^`\n]+)`/g)) {
      // Only what is clearly a file of this project: a folder and an extension, and no pattern or placeholder.
      const path = code.replace(/:\d+(-\d+)?$/, '').replace(/^\.\//, '');
      const file = /^[\w.@-]+(\/[\w.@-]+)+\.[a-z]{1,5}$/i.test(path) && !/\.(com|org|net|io|dev|ai|local)$/i.test(path);
      const folder = /^[\w.@-]+(\/[\w.@-]+)*\/$/.test(path);
      const single = /^[\w-]+(\.[\w-]+)*\.(md|txt|json|ya?ml|toml|sh|lock|cfg|ini)$/i.test(path);
      if (!file && !folder && !single) continue;
      // People write short paths, such as ui/button.tsx for src/ui/button.tsx. Only a path that fits nowhere is broken.
      if (existsSync(join(root, path)) || existsSync(join(root, here, path)) || (folder ? all.includes(`/${path}`) : all.includes(`/${path}\n`))) continue;
      tell(folder ? `names the folder ${path}, and it does not exist` : file ? `names ${path}, and that file does not exist` : `names ${path}, and no file here has that name`);
    }
    for (const [, script] of f.body.matchAll(/\bnpm run ([\w:-]+)/g)) if (!scripts.includes(script) && !(files.some((f) => /(^|\/)package\.json$/.test(f)) && !scripts.length)) tell(`names "npm run ${script}", and ${scripts.length ? 'package.json next to it and in the root has no such script' : 'the project has no package.json'}`);
  }

  const lines = new Map();
  for (const f of always.values()) for (const l of new Set(f.body.split('\n').map((x) => x.trim()).filter((x) => x.length > 60))) lines.set(l, [...(lines.get(l) ?? []), f.path]);
  const twice = new Map();
  for (const where of lines.values()) if (where.length > 1) twice.set(where.join(' and '), (twice.get(where.join(' and ')) ?? 0) + 1);
  for (const [where, n] of twice) problems.push(`${n} long line${n === 1 ? ' is' : 's are'} the same in ${where}`);

  const found = skillsIn(root);
  const skills = found.filter((s, i) => found.findIndex((x) => x.real === s.real) === i);
  for (const s of skills) {
    if (!s.described) problems.push(`${s.path} has no description, so an agent does not know when to use it`);
    const other = skills.find((x) => x !== s && x.name === s.name);
    if (other && skills.indexOf(other) > skills.indexOf(s)) problems.push(`two different skills have the name ${s.name}: ${s.path} and ${other.path}`);
  }
  const clean = ({ body, real, ...x }) => x;
  const listed = skills.filter((s) => !s.hidden);
  return {
    always: [...always.values()].map(clean).sort((a, b) => b.tokens - a.tokens), nested: nested.map(clean), skills: skills.map(({ real, ...s }) => s), problems,
    tokens: { files: [...always.values()].reduce((s, f) => s + f.tokens, 0), skills: listed.reduce((s, f) => s + f.tokens, 0) },
  };
}
