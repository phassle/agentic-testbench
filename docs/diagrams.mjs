// Draws the diagrams of the README: node docs/diagrams.mjs. Light and dark SVG files in docs/img/.
// The rules for boxes and lines come from the diagram-design skill (https://github.com/phassle/diagram-design). The colours are those of kit/report.html.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif";
const MONO = 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
const SKINS = {
  light: { paper: '#ffffff', ink: '#15241f', muted: '#4e625b', rule: '#b9cbc4', box: '#ffffff', store: '#f1f6f4', zone: '#f6faf8', accent: '#0a6149', tint: '#dff1e9', bad: '#b3261e' },
  dark: { paper: '#0d1117', ink: '#e6efec', muted: '#a3b6af', rule: '#3d544c', box: '#131c1a', store: '#1a2724', zone: '#101816', accent: '#7fd9b8', tint: '#14372c', bad: '#ff9d94' },
};

const W = 960;
const svg = (slug, skin, height, title, desc, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 0 ${W + 8} ${height}" width="${W + 8}" height="${height}" role="img" aria-labelledby="${slug}-title ${slug}-desc"><title id="${slug}-title">${title}</title><desc id="${slug}-desc">${desc}</desc>
<defs>${[['a', 'muted'], ['f', 'accent'], ['b', 'bad']].map(([id, c]) => `<marker id="${slug}-${id}" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto"><polygon points="0 0, 8 3, 0 6" fill="${SKINS[skin][c]}"/></marker>`).join('')}</defs>
<rect x="-4" width="${W + 8}" height="${height}" fill="${SKINS[skin].paper}"/>
${body}
</svg>
`;

const pen = (slug, skin) => {
  const c = SKINS[skin];
  const text = (x, y, words, o = {}) => `<text x="${x}" y="${y}" fill="${c[o.color ?? 'ink']}" font-size="${o.size ?? 13}" font-weight="${o.weight ?? 400}" font-family="${o.mono ? MONO : SANS}" text-anchor="${o.anchor ?? 'middle'}"${o.space ? ` letter-spacing="${o.space}"` : ''}>${words}</text>`;
  const line = (d, o = {}) => `<path d="${d}" fill="none" stroke="${c[o.color ?? 'muted']}" stroke-width="1.4"${o.dash ? ` stroke-dasharray="5,4"` : ''} marker-end="url(#${slug}-${{ accent: 'f', bad: 'b' }[o.color] ?? 'a'})"/>`;
  // name: the title. lines: what it is, one or two short lines.
  const box = (x, y, w, h, name, lines = [], o = {}) => {
    const top = y + h / 2 - (lines.length * 17) / 2 + 5;
    const fill = o.focal ? c.tint : o.store ? c.store : c.box;
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${c.paper}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${fill}" stroke="${o.focal ? c.accent : c.rule}" stroke-width="${o.focal ? 1.6 : 1}"${o.dash ? ' stroke-dasharray="5,4"' : ''}/>${text(x + w / 2, top, name, { weight: 600, size: 15, mono: o.mono })}${lines.map((l, i) => text(x + w / 2, top + 19 + i * 17, l, { color: 'muted', size: 12.5 })).join('')}`;
  };
  const label = (x, y, words, color = 'muted') => `<rect x="${x - words.length * 3.8 - 6}" y="${y - 12}" width="${words.length * 7.6 + 12}" height="16" rx="2" fill="${c.paper}"/>${text(x, y, words, { mono: true, size: 11, color, space: '0.04em' })}`;
  return { c, text, line, box, label };
};

const DRAW = {
  'fix-loop': (slug, skin) => {
    const { text, line, box, label } = pen(slug, skin);
    const w = 160, gap = 40, y = 48, h = 96, x = (i) => i * (w + gap);
    const mid = y + h / 2, right = (i) => `M ${x(i) + w},${mid} H ${x(i + 1)}`;
    const down = y + h, back = down + 44, from = x(3) + 56, to = x(2) + 104;
    return svg(slug, skin, 220, 'From a fault to a proved fix', 'A fault becomes a task, the agent writes a failing test and corrects the code, tb verify runs everything, and a broken rule sends the work back.', [
      line(right(0)), line(right(1)), line(right(2)), line(right(3), { color: 'accent' }),
      line(`M ${from},${down} V ${back - 8} Q ${from},${back} ${from - 8},${back} H ${to + 8} Q ${to},${back} ${to},${back - 8} V ${down}`, { color: 'bad', dash: true }),
      label((from + to) / 2, back + 24, 'A RULE BREAKS', 'bad'),
      box(x(0), y, w, h, 'Fault', ['a random test or', 'the review finds it']),
      box(x(1), y, w, h, 'Task', ['one button copies', 'it from the report']),
      box(x(2), y, w, h, 'Test, then fix', ['red, green, and a', 'rule that stays']),
      box(x(3), y, w, h, 'tb verify', ['everything again,', 'from an empty start'], { focal: true, mono: true }),
      box(x(4), y, w, h, 'Evidence', ['the product, before', 'and after']),
      text(x(2) + w / 2, 30, 'Matt Pocock’s tdd', { size: 12.5, color: 'accent', weight: 600 }),
      text((x(3) + x(4) + w) / 2, 30, 'pstack: prove it works', { size: 12.5, color: 'accent', weight: 600 }),
    ].join('\n'));
  },
  steps: (slug, skin) => {
    const { c, text } = pen(slug, skin);
    const steps = [['Look', 'what is here? you', 'approve the plan'], ['Start', 'one command', 'starts it all'], ['Seal', 'nothing can', 'call out'], ['Test data', 'made-up data and', 'a test user'], ['Fast check', 'only what the', 'change needs'], ['Random test', 'your rules, after', 'every click']];
    return svg(slug, skin, 184, 'Six steps to a testbench', 'Look, start, seal, test data, fast check and random test. Each step ends with a command that proves it.', [
      ...steps.map(([name, a, b], i) => {
        const w = 160, x = i * w, focal = i === 5, cx = x + w / 2;
        return `<rect x="${x}" y="40" width="${w}" height="24" fill="${focal ? c.tint : i % 2 ? c.store : c.zone}"/><circle cx="${cx}" cy="52" r="24" fill="${focal ? c.accent : c.paper}" stroke="${focal ? c.accent : c.rule}" stroke-width="1.4"/><text x="${cx}" y="58" fill="${focal ? c.paper : c.ink}" font-size="17" font-weight="600" font-family="${SANS}" text-anchor="middle">${i + 1}</text>${text(cx, 112, name, { weight: 600, size: 15 })}${text(cx, 134, a, { color: 'muted', size: 12.5 })}${text(cx, 151, b, { color: 'muted', size: 12.5 })}`;
      }),
    ].join('\n'));
  },
  seal: (slug, skin) => {
    const { c, text, line, box, label } = pen(slug, skin);
    return svg(slug, skin, 420, 'What the seal lets through', 'Your browser reaches the product through a small door. The product, its database, a stand-in for the mail service and the random test are on sealed networks with no way to the internet.', [
      `<rect x="196" y="24" width="764" height="280" rx="10" fill="${c.zone}" stroke="${c.accent}" stroke-width="1.4"/>`,
      text(216, 50, 'Sealed networks', { anchor: 'start', weight: 600, size: 13, color: 'accent' }),
      line('M 144,112 H 220'), line('M 380,112 H 440'),
      line('M 380,232 H 480 Q 488,232 488,224 V 148'),
      line('M 584,112 H 632'),
      line('M 728,100 H 780'), line('M 680,148 V 224 Q 680,232 688,232 H 780'),
      `<path d="M 656,148 V 296" fill="none" stroke="${c.bad}" stroke-width="1.4" stroke-dasharray="5,4"/><circle cx="656" cy="304" r="11" fill="${c.paper}" stroke="${c.bad}" stroke-width="1.4"/><path d="M 652,300 L 660,308 M 660,300 L 652,308" stroke="${c.bad}" stroke-width="1.8"/>`,
      label(716, 332, 'BLOCKED', 'bad'),
      box(0, 72, 144, 80, 'You', ['your browser and', 'your agent']),
      box(220, 72, 160, 80, 'Door', ['forwards the ports']),
      box(220, 192, 160, 80, 'Random test', ['clicks in its own', 'browser'], { focal: true }),
      box(440, 76, 144, 72, 'web'),
      box(632, 76, 96, 72, 'api'),
      box(780, 72, 156, 80, 'Database', ['made-up data'], { store: true }),
      box(780, 192, 156, 80, 'Stand-in', ['takes the mail and', 'shows it to you'], { store: true }),
      box(440, 356, 496, 56, 'The internet', ['email, payment, other people’s systems'], { dash: true }),
    ].join('\n'));
  },
  review: (slug, skin) => {
    const { line, box, label } = pen(slug, skin);
    const w = 160, gap = 40, y = 8, h = 96, x = (i) => i * (w + gap), mid = y + h / 2, down = y + h, back = down + 44;
    const from = x(3) + 56, to = x(2) + 104;
    return svg(slug, skin, 184, 'How the full review works', 'The code is divided into areas, one agent reads each, others look across, new agents doubt each serious finding, and it repeats until nothing new turns up.', [
      ...[0, 1, 2, 3].map((i) => line(`M ${x(i) + w},${mid} H ${x(i + 1)}`)),
      line(`M ${from},${down} V ${back - 8} Q ${from},${back} ${from - 8},${back} H ${to + 8} Q ${to},${back} ${to},${back - 8} V ${down}`, { dash: true }),
      label((from + to) / 2, back + 24, 'SOMETHING NEW'),
      box(x(0), y, w, h, 'Divide', ['all code', 'into areas']),
      box(x(1), y, w, h, 'Read', ['one agent per area,', 'every file']),
      box(x(2), y, w, h, 'Look across', ['security, speed,', 'database, money']),
      box(x(3), y, w, h, 'Doubt', ['a new agent tries to', 'prove it wrong'], { focal: true }),
      box(x(4), y, w, h, 'Report', ['tasks in order,', 'ready for an agent']),
    ].join('\n'));
  },
};

const out = process.argv[2] ?? join(HERE, 'img');
mkdirSync(out, { recursive: true });
for (const [name, draw] of Object.entries(DRAW)) for (const skin of ['light', 'dark']) writeFileSync(join(out, `${name}-${skin}.svg`), draw(`${name}-${skin}`, skin));
