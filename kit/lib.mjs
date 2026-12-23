// The parts of the testbench that need no Docker: easy to read, easy to test.

export const DOOR = 'testbench-door';
const EDGE = 'testbench-edge';
const DOOR_IMAGE = 'alpine/socat:1.8.0.3';

/** `**` is any folders, `*` is any part of one name. A path without `*` also covers everything below it. */
export function matches(path, glob) {
  const source = glob
    .replace(/[.+^${}()|[\]\\?]/g, '\\$&')
    .replace(/\*\*\/|\*\*|\*/g, (m) => (m === '**/' ? '(?:.*/)?' : m === '**' ? '.*' : '[^/]*'));
  return new RegExp(`^${source}(?:/.*)?$`).test(path);
}

export function pickChecks(config, files) {
  const covers = (globs, file) => (globs ?? []).some((glob) => matches(file, glob));
  const checks = (config.checks ?? []).filter((check) => files.some((file) => covers(check.paths, file)));
  const uncovered = files.filter(
    (file) => !covers(config.ignore, file) && !(config.checks ?? []).some((check) => covers(check.paths, file)),
  );
  return { checks, uncovered };
}

/**
 * Takes the project's own compose model and returns a copy that cannot call anything outside:
 * every network is internal, and one small container (the door) forwards the published ports from this computer.
 * It also gets its own volumes and names, so the developer's normal stack and its data stay untouched.
 */
export function seal(model, { project, portOffset = 0, allowDockerSocket = false, subnetBase }) {
  const out = structuredClone(model);
  const notes = [];
  const problems = [];
  const doors = [];
  out.name = project;
  out.networks ??= {};
  out.networks.default ??= {};

  // Docker has room for few networks, so do not make the ones that no service uses.
  const used = new Set(Object.values(out.services ?? {}).flatMap((s) => (s.network_mode ? [] : Object.keys(s.networks ?? { default: null }))));
  for (const key of Object.keys(out.networks)) if (!used.has(key)) delete out.networks[key];
  for (const [key, network] of Object.entries(out.networks)) {
    if (network?.external) notes.push(`Network "${key}" is shared with other projects. The testbench uses its own empty network.`);
    out.networks[key] = { name: `${project}_${key}`, internal: true, ...(network?.ipam ? { ipam: network.ipam } : {}) };
  }
  for (const [key, volume] of Object.entries(out.volumes ?? {})) {
    if (volume?.external) notes.push(`Volume "${key}" exists outside the project. The testbench uses a new empty volume.`);
    if (volume?.driver_opts?.device) notes.push(`Volume "${key}" pointed at ${volume.driver_opts.device}. The testbench uses a new empty volume.`);
    out.volumes[key] = { name: `${project}_${key}` };
  }

  for (const [name, service] of Object.entries(out.services ?? {})) {
    delete service.container_name;
    const mode = service.network_mode;
    if (mode && mode !== 'none' && !mode.startsWith('service:'))
      problems.push(`Service "${name}" uses network_mode "${mode}", which the testbench cannot seal. Give it a normal network.`);
    for (const mount of service.volumes ?? []) {
      if (/docker(\.raw)?\.sock$/.test(mount.source ?? '')) {
        const text = `Service "${name}" can control Docker, so it can start containers that are not sealed.`;
        if (allowDockerSocket) notes.push(text);
        else problems.push(`${text} Remove the mount, or set "allowDockerSocket": true after the user agrees.`);
      } else if (mount.type === 'bind' && !mount.read_only) notes.push(`Service "${name}" can write to ${mount.source} on this computer.`);
    }
    if (service.privileged) problems.push(`Service "${name}" is privileged, so it can get round the seal. Remove "privileged".`);
    for (const port of service.ports ?? []) {
      if (port.protocol === 'udp') {
        notes.push(`UDP port ${port.target} of "${name}" is not opened.`);
        continue;
      }
      const target = mode?.startsWith('service:') ? mode.slice(8) : name;
      doors.push({ service: target, target: Number(port.target), published: Number(port.published ?? port.target) + portOffset });
    }
    delete service.ports;
  }

  const taken = new Map();
  for (const door of doors) {
    const other = taken.get(door.published);
    if (other) problems.push(`Port ${door.published} is used by both "${other}" and "${door.service}".`);
    taken.set(door.published, door.service);
  }
  if (doors.length) {
    out.networks[EDGE] = { name: `${project}_edge` };
    const inner = Object.keys(out.networks).filter((key) => key !== EDGE);
    out.services[DOOR] = {
      image: DOOR_IMAGE,
      entrypoint: ['sh', '-c'],
      command: [doors.map((d) => `socat TCP-LISTEN:${d.published},fork,reuseaddr TCP:${d.service}:${d.target} &`).join(' ') + ' wait'],
      init: true,
      restart: 'unless-stopped',
      networks: Object.fromEntries([...inner, EDGE].map((key) => [key, null])),
      ports: doors.map((d) => ({ mode: 'ingress', host_ip: '127.0.0.1', target: d.published, published: String(d.published), protocol: 'tcp' })),
    };
  }
  if (subnetBase) Object.values(out.networks).forEach((network, i) => (network.ipam = { config: [{ subnet: `${subnetBase}.${i}.0/24` }] }));
  return { model: out, notes, problems, doors };
}

/** What a set of containers says about the start: ready, wait, or failed. */
export function startState(containers, jobs = []) {
  const waiting = [];
  const failed = [];
  for (const c of containers) {
    const job = jobs.includes(c.service);
    if (c.status === 'exited' || c.status === 'dead') {
      if (!(job && c.exitCode === 0)) failed.push(`${c.service} stopped with exit code ${c.exitCode}`);
    } else if (c.health === 'unhealthy') failed.push(`${c.service} is unhealthy`);
    else if (c.status === 'restarting') failed.push(`${c.service} restarts again and again`);
    else if (job || c.status !== 'running' || c.health === 'starting') waiting.push(c.service);
  }
  return { waiting, failed };
}

/** True when a test tool says that it ran no test at all. Many tools still exit with 0 then. */
export function ranNoTest(text) {
  const go = text.split('\n').filter((l) => /^ok\s+\S+\s+(?:\(cached\)|[\d.]+s)/.test(l));
  if (go.length) return go.every((l) => l.includes('[no tests to run]'));
  // Node counts each file as a test, also when no test in it matched: then the file has the empty plan 1..0.
  const empty = text.match(/^\s*1\.\.0$/gm)?.length ?? 0;
  if (empty && empty === text.match(/^\s*# Subtest:/gm)?.length) return true;
  return /^(?:# |ℹ )tests 0$|\bRan 0 tests\b|\bno tests (?:ran|found|executed|to run)\b|\bNo test(?:s)? match|\bcollected 0 items\b|\brunning 0 tests\b(?![\s\S]*running [1-9])|\b0 examples, 0 failures\b/im.test(text);
}

/** Host names in URLs, without the ones that are only documentation or this computer. */
export function outsideHosts(text) {
  const found = [];
  for (const [, host] of text.matchAll(/\b(?:https?|wss?|smtps?|amqps?|ftp):\/\/(?:[^\s/@"'`]*@)?([a-z0-9][a-z0-9.-]*\.[a-z]{2,})(?=[:/"'`\s?#)]|$)/gi)) {
    const name = host.toLowerCase();
    if (!/(^|\.)(w3\.org|schema\.org|xmlsoap\.org|json-schema\.org|localhost|local|internal|test|invalid)$/.test(name)) found.push(name);
  }
  return found;
}

export function configProblems(config) {
  const out = [];
  if (!/^[a-z0-9][a-z0-9-]*$/.test(config.name ?? '')) out.push('"name" must have only a-z, 0-9 and "-".');
  if (!Array.isArray(config.composeFiles) || !config.composeFiles.length) out.push('"composeFiles" must name at least one compose file.');
  if (config.subnetBase && !/^(10\.\d{1,3}|172\.(1[6-9]|2\d|3[01])|192\.168)$/.test(config.subnetBase)) out.push('"subnetBase" must be the first two numbers of a private network, for example "10.213".');
  const names = new Set();
  for (const check of config.checks ?? []) {
    const id = check.name ?? '(no name)';
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) out.push(`Check "${id}": the name must have only a-z, 0-9 and "-".`);
    if (names.has(id)) out.push(`Two checks have the name "${id}".`);
    names.add(id);
    if (!check.image || !check.command || !check.paths?.length) out.push(`Check "${id}" needs "image", "command" and "paths".`);
    if (check.setup && !(check.setup.command && check.setup.inputs?.length)) out.push(`Check "${id}": "setup" needs "command" and "inputs".`);
    if (check.only && check.only !== 'build') out.push(`Check "${id}": "only" can only be "build".`);
    if (check.plant && !(check.plant.file && check.plant.find && typeof check.plant.replace === 'string'))
      out.push(`Check "${id}": "plant" needs "file", "find" and "replace".`);
  }
  return out;
}
