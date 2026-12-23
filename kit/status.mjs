// The status page of a hunt: one HTML file that needs nothing else, so it works from disk and as an artifact of an agent.
import { sayDuration } from './random.mjs';

export const MARK = '<!-- status page of tb hunt -->';
const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const gb = (bytes) => `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;
// The browser changes this to its own time zone. The tool can run in a container that has another one.
const clock = (at) => `<time data-at="${at}">${new Date(at).toISOString().slice(11, 16)} UTC</time>`;

/** The part of the processor that worked between two readings of os.cpus(), in percent. */
export function busy(before, after) {
  const sum = (list) => list.reduce((s, c) => ({ idle: s.idle + c.times.idle, all: s.all + Object.values(c.times).reduce((a, b) => a + b, 0) }), { idle: 0, all: 0 });
  const [a, b] = [sum(before), sum(after)];
  return b.all > a.all ? Math.round(100 * (1 - (b.idle - a.idle) / (b.all - a.all))) : null;
}

/** Adds the lines of `docker stats --format '{{.CPUPerc}}|{{.MemUsage}}'`. */
export function addStats(text) {
  const size = { B: 1, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, kB: 1e3, MB: 1e6, GB: 1e9 };
  const total = { cpu: 0, memory: 0 };
  let lines = 0;
  for (const line of text.split('\n')) {
    const m = line.match(/^([\d.]+)%\|([\d.]+)\s*([A-Za-z]+)/);
    if (!m) continue;
    lines++;
    total.cpu += Number(m[1]);
    total.memory += Number(m[2]) * (size[m[3]] ?? 0);
  }
  return lines ? { cpu: Math.round(total.cpu), memory: total.memory } : null;
}

/** What needs the attention of a person, in words. */
export function warnings(m) {
  const list = [];
  if (m?.disk && m.disk.free < 5e9) list.push(`Only ${gb(m.disk.free)} of disk is free.`);
  if (m?.load && m.load > m.cores * 1.5) list.push(`The computer is overloaded: load ${m.load.toFixed(1)} on ${m.cores} cores. Faults about slow pages can come from this.`);
  return list;
}

/** s: { name, state, doing, from, at, next, every, wanted, book, measure, history, pictures } */
export function statusPage(s) {
  const { book, measure: m } = s;
  const passed = (s.at - s.from) / 1000;
  const running = s.state === 'running';
  const part = Math.min(100, Math.round((100 * passed) / s.wanted));
  const title = { running: 'The hunt is running', finished: 'The hunt is finished', stopped: 'The hunt was stopped early', failed: 'The hunt could not go on' }[s.state];
  const card = (label, value, note = '') => `<div class="card"><b>${label}</b><span>${value}</span><small>${note}</small></div>`;
  const faults = book.faults.map((f) => `<article><h3>${esc(f.rule)}</h3>
<p>Seen in ${f.rounds} of ${book.rounds} rounds${f.first ? `, first at ${clock(f.first)}` : ''}. Page <code>${esc(f.page)}</code></p>
<ol>${f.total > f.steps.length ? `<li>${f.total - f.steps.length + 1} earlier steps</li>` : ''}${f.steps.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
${s.pictures?.[f.rule] ? `<img alt="The page when the rule broke" src="data:image/jpeg;base64,${s.pictures[f.rule]}">` : ''}</article>`).join('\n');
  const rows = (s.history ?? []).slice(-12).reverse().map((h) => `<tr><td>${clock(h.at)}<td>${h.rounds}<td>${h.actions}<td>${h.faults}<td>${h.load === null ? '–' : h.load.toFixed(1)}<td>${h.cpu === null ? '–' : `${h.cpu} %`}<td>${h.free === null ? '–' : gb(h.free)}`).join('\n');
  return `<!DOCTYPE html>
${MARK}
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hunt: ${esc(s.name)}</title>
<style>
:root{color-scheme:light dark;--bg:light-dark(#fff,#0b1726);--box:light-dark(#f4f8fc,#10202f);--ink:light-dark(#10223a,#eaf3fb);--dim:light-dark(#4a5b70,#a9bccf);--line:light-dark(#d5e0ea,#26384d);--sky:light-dark(#4fb3e8,#12405f);--go:light-dark(#10223a,#eaf3fb);--bad:light-dark(#b3261e,#ff8a80);--warn:light-dark(#fff3d6,#3a2f12);--warnink:light-dark(#5c4100,#ffe2a0);--edge:max(16px,5vw,calc((100% - 1160px)/2))}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.5 system-ui,sans-serif}
.top{background:#10223a;color:#fff;font-weight:600;font-size:18px;height:56px;display:flex;align-items:center;padding:0 var(--edge)}header{background:var(--sky);padding:36px var(--edge) 28px}header .dim,header small{color:var(--ink)}main{padding:8px var(--edge) 60px}h1{font-size:clamp(30px,4.6vw,46px);line-height:1.1;margin:0 0 6px}h2{font-size:19px;margin:34px 0 10px}h3{font-size:16px;margin:0 0 4px;overflow-wrap:anywhere}p{margin:4px 0}
.dim,small{color:var(--dim)}.bar{height:8px;border-radius:4px;background:light-dark(#ffffff80,#ffffff2b);margin:14px 0 8px;overflow:hidden}.bar i{display:block;height:100%;background:var(--go)}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:10px;margin-top:18px}.card{background:var(--bg)}.card,article{border:1px solid var(--line);border-radius:8px;padding:12px 14px}
.card b{display:block;font-size:13px;font-weight:500;color:var(--dim)}.card span{display:block;font-size:22px;font-weight:600;font-variant-numeric:tabular-nums}.card small{display:block;min-height:1.5em}
article{background:var(--box);border-left:4px solid var(--bad);margin:10px 0}ol{margin:6px 0;padding-left:22px}img{display:block;max-width:100%;max-height:340px;border:1px solid var(--line);border-radius:4px;margin-top:10px}
.warn{background:var(--warn);color:var(--warnink);border-radius:8px;padding:10px 14px;margin:14px 0}.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}th,td{text-align:right;padding:6px 10px;border-bottom:1px solid var(--line);white-space:nowrap}th{font-size:13px;font-weight:500;color:var(--dim)}th:first-child,td:first-child{text-align:left}
</style></head><body><div class="top">${esc(s.name)}</div><header>
<h1>${title}</h1>
<p class="dim">${running ? esc(s.doing) : `Ended ${clock(s.at)}`}</p>
<div class="bar"><i style="width:${part}%"></i></div>
<p>${sayDuration(passed)} of ${sayDuration(s.wanted)}. This report: ${clock(s.at)}. ${running ? `<strong>Next report: ${clock(s.next)}</strong>, or sooner when a new fault turns up. The hunt ends at about ${clock(s.from + s.wanted * 1000)}.` : 'This is the last report.'}</p>
<p class="warn" id="late" hidden>The next report is late. The hunt may have stopped, or the computer sleeps.</p>
${warnings(m).map((w) => `<p class="warn">${esc(w)}</p>`).join('\n')}
<div class="cards">
${card('Different faults', book.faults.length, book.failed ? `${book.failed} rounds could not run` : '')}
${book.errors?.length ? card('Errors in the browser', book.errors.length, 'not sorted yet') : ''}
${card('Rounds', book.rounds, `${book.actions} actions, ${book.pages.length} pages`)}
${m ? card('Load', m.load === null ? '–' : m.load.toFixed(1), `on ${m.cores} cores`) + card('CPU', m.cpu === null ? '–' : `${m.cpu} %`, m.where) + card('Disk free', m.disk ? gb(m.disk.free) : '–', m.disk ? `of ${gb(m.disk.size)}` : '') + card('The product', m.stack ? gb(m.stack.memory) : '–', m.stack ? `memory, ${m.stack.cpu} % of one core` : 'not running now') : ''}
</div>
</header><main>
<h2>What it found</h2>
${faults || `<p class="dim">Nothing ${running ? 'yet' : 'that these rules can see'}.</p>`}
${book.errors?.length ? `<h2>Different errors in the browser</h2>
<p class="dim">Nobody has judged them yet. Some can have the same cause, or come from the sealed copy.${book.moreErrors ? ' There were more than the tool keeps.' : ''}</p>
<ul>${[...book.errors].sort((a, b) => b.rounds - a.rounds).slice(0, 50).map((e) => `<li>${esc(e.text.split('\n')[0].slice(0, 200))} <small>in ${e.rounds} rounds, on ${esc(e.page.slice(0, 100))}</small></li>`).join('')}</ul>` : ''}
<h2>The last reports</h2>
<div class="scroll"><table><tr><th>Time<th>Rounds<th>Actions<th>Faults<th>Load<th>CPU<th>Disk free
${rows}</table></div>
</main><script>
for (const t of document.querySelectorAll('time')) t.textContent = new Date(+t.dataset.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const late = () => { document.getElementById('late').hidden = !(${running} && Date.now() > ${s.next ?? 0} + ${Math.max(60, s.every ?? 0) * 1000}); };
late(); setInterval(late, 10000);
if (${running} && location.protocol === 'file:') setTimeout(() => location.reload(), 15000);
</script></body></html>
`;
}
