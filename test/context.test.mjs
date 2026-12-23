import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { readContext } from '../kit/context.mjs';

function project(files, change) {
  const root = mkdtempSync(join(tmpdir(), 'context-'));
  for (const [path, text] of Object.entries(files)) mkdirSync(dirname(join(root, path)), { recursive: true }), writeFileSync(join(root, path), text);
  change?.(root);
  const r = readContext(root, Object.keys(files));
  rmSync(root, { recursive: true });
  return r;
}
const skill = (name, more = '') => `---\nname: ${name}\ndescription: Does ${name}.\n${more}---\nbody`;

test('it counts each file that is always read once, also through @', () => {
  const r = project({ 'CLAUDE.md': '@AGENTS.md\n@AGENTS.md', 'AGENTS.md': 'x'.repeat(400), 'api/AGENTS.md': 'y', 'docs/a.md': 'z'.repeat(999) });
  assert.deepEqual(r.always.map((f) => f.path), ['AGENTS.md', 'CLAUDE.md']);
  assert.equal(r.tokens.files, 106);
  assert.deepEqual(r.nested.map((f) => f.path), ['api/AGENTS.md']);
  assert.deepEqual(r.problems, []);
});
test('it finds what is broken', () => {
  const line = 'This is a long rule that somebody copied from one file to another file.';
  const r = project({ 'CLAUDE.md': `@gone.md\n${line}`, 'AGENTS.md': `Read \`docs/old.md\` and \`src/ok.js:12\`. Run \`npm run nope\` or npm run test.\n${line}`, 'src/ok.js': '', 'package.json': '{"scripts":{"test":"x"}}' });
  assert.equal(r.problems.length, 4, r.problems.join('\n'));
  for (const text of [/gone\.md/, /docs\/old\.md/, /npm run nope/, /1 long line is the same/]) assert.ok(r.problems.some((p) => text.test(p)), String(text));
});
test('it finds folders, single files and scripts that are not there', () => {
  const r = project({ 'AGENTS.md': '`services/billing/` `src/` `requirements.txt` `notes.md` `npm run lint`', 'src/a.js': '', 'docs/notes.md': '' });
  assert.equal(r.problems.length, 3, r.problems.join('\n'));
  for (const text of [/services\/billing/, /requirements\.txt/, /npm run lint.*no package\.json/]) assert.ok(r.problems.some((p) => text.test(p)), String(text));
});
test('text that is no path is no problem', () => {
  const r = project({ 'AGENTS.md': 'See `example.com/a.html`, `src/<name>.ts`, `src/**/*.ts`, `a/b`, `application/json`, `origin/main`, `me@x.com`.\n```\nsrc/gone.ts\n```' });
  assert.deepEqual(r.problems.filter((p) => !p.includes('example.com')), []);
});
test('a skill counts once, and only when the agent sees it', () => {
  const r = project({ '.agents/skills/a/SKILL.md': skill('a'), '.agents/skills/b/SKILL.md': skill('b', 'disable-model-invocation: true\n'), '.agents/skills/c/SKILL.md': 'no head', '.claude/skills/other/SKILL.md': skill('a') + '2' }, (root) => symlinkSync(join(root, '.agents/skills/a'), join(root, '.claude/skills/a')));
  assert.equal(r.skills.length, 4);
  assert.equal(r.tokens.skills, 2 + 1 + 2);
  assert.equal(r.problems.length, 2, r.problems.join('\n'));
});
test('an empty project has nothing', () => assert.deepEqual(project({ 'a.js': '' }).tokens, { files: 0, skills: 0 }));
