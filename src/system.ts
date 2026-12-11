import Table from 'cli-table3';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pc from 'picocolors';
import { hasTool, run } from './exec';
import { cmpVersions, safeJson, trunc } from './util';

type Kind = 'database' | 'runtime' | 'app';
type Status = 'ok' | 'update' | 'eol' | 'unknown';

interface Probe { name: string; slug: string; kind: Kind; cmds: string[]; args: string[] }

// slug = product name on https://endoflife.date  (add more probes here any time)
const PROBES: Probe[] = [
  { name: 'PostgreSQL', slug: 'postgresql', kind: 'database', cmds: ['postgres'], args: ['--version'] },
  { name: 'MySQL', slug: 'mysql', kind: 'database', cmds: ['mysqld', 'mariadbd'], args: ['--version'] },
  { name: 'MongoDB', slug: 'mongodb', kind: 'database', cmds: ['mongod'], args: ['--version'] },
  { name: 'Redis', slug: 'redis', kind: 'database', cmds: ['redis-server'], args: ['--version'] },
  { name: 'SQLite', slug: 'sqlite', kind: 'database', cmds: ['sqlite3'], args: ['--version'] },
  { name: 'Nginx', slug: 'nginx', kind: 'app', cmds: ['nginx'], args: ['-v'] },
  { name: 'Node.js', slug: 'nodejs', kind: 'runtime', cmds: ['node'], args: ['--version'] },
  { name: 'Python', slug: 'python', kind: 'runtime', cmds: ['python3', 'python'], args: ['--version'] },
  { name: 'PHP', slug: 'php', kind: 'runtime', cmds: ['php'], args: ['--version'] },
  { name: 'Go', slug: 'go', kind: 'runtime', cmds: ['go'], args: ['version'] },
  { name: 'Git', slug: 'git', kind: 'app', cmds: ['git'], args: ['--version'] },
];

async function dirs(base: string, prefix: string, sub: string): Promise<string[]> {
  try {
    return (await readdir(base, { withFileTypes: true }))
      .filter((e) => e.isDirectory() && e.name.startsWith(prefix))
      .map((e) => path.join(base, e.name, ...sub.split(/[\\/]/)));
  } catch {
    return [];
  }
}

/** Default install folders (servers are often not on PATH). */
async function extraCandidates(): Promise<Record<string, string[]>> {
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles ?? 'C:\\Program Files';
    return {
      PostgreSQL: await dirs(path.join(pf, 'PostgreSQL'), '', 'bin\\postgres.exe'),
      MySQL: [
        ...(await dirs(path.join(pf, 'MySQL'), 'MySQL Server', 'bin\\mysqld.exe')),
        ...(await dirs(pf, 'MariaDB', 'bin\\mysqld.exe')),
        'C:\\xampp\\mysql\\bin\\mysqld.exe',
      ],
      MongoDB: await dirs(path.join(pf, 'MongoDB', 'Server'), '', 'bin\\mongod.exe'),
      PHP: ['C:\\xampp\\php\\php.exe'],
    };
  }
  return { PostgreSQL: await dirs('/usr/lib/postgresql', '', 'bin/postgres') };
}

interface Cycle { cycle: string | number; eol: string | boolean; latest: string }
const eolCache = new Map<string, Promise<Cycle[] | undefined>>();
function cycles(slug: string): Promise<Cycle[] | undefined> {
  let p = eolCache.get(slug);
  if (!p) {
    p = fetch(`https://endoflife.date/api/${slug}.json`, { signal: AbortSignal.timeout(15_000) })
      .then((r) => (r.ok ? (r.json() as Promise<Cycle[]>) : undefined))
      .catch(() => undefined);
    eolCache.set(slug, p);
  }
  return p;
}

interface Judgement { status: Status; latestInLine: string; newest: string; note: string }
function judge(version: string, list: Cycle[] | undefined): Judgement {
  if (!list?.length) return { status: 'unknown', latestInLine: '-', newest: '-', note: 'could not look up release info' };
  const newest = String(list[0].latest ?? '-');
  const cyc = list
    .filter((c) => version === String(c.cycle) || version.startsWith(String(c.cycle) + '.'))
    .sort((a, b) => String(b.cycle).length - String(a.cycle).length)[0];
  if (!cyc) return { status: 'unknown', latestInLine: '-', newest, note: 'version line not found' };
  const latest = String(cyc.latest);
  const today = new Date().toISOString().slice(0, 10);
  const ended = cyc.eol === true || (typeof cyc.eol === 'string' && cyc.eol <= today);
  if (ended) return { status: 'eol', latestInLine: latest, newest, note: typeof cyc.eol === 'string' ? `ended ${cyc.eol}` : 'ended' };
  if (cmpVersions(version, latest) < 0) return { status: 'update', latestInLine: latest, newest, note: 'patch update available' };
  return { status: 'ok', latestInLine: latest, newest, note: typeof cyc.eol === 'string' ? `supported until ${cyc.eol}` : 'supported' };
}

// ---------- installed applications that have updates (winget / brew / apt) ----------
export interface OsUpdate { name: string; installed: string; available: string; source: string }

async function winget(notes: string[]): Promise<OsUpdate[]> {
  if (!(await hasTool('winget', ['--version']))) {
    notes.push('winget not found - installed-app updates skipped');
    return [];
  }
  const r = await run('winget', ['upgrade', '--include-unknown', '--accept-source-agreements', '--disable-interactivity'], { timeoutMs: 120_000 });
  const lines = r.stdout.split(/\r?\n/);
  const h = lines.findIndex((l) => /Name\s+Id\s+Version\s+Available/.test(l));
  if (h < 0) return [];
  const head = lines[h].slice(lines[h].search(/Name\s+Id/));
  const c = ['Id', 'Version', 'Available', 'Source'].map((k) => head.indexOf(k));
  const out: OsUpdate[] = [];
  for (const l of lines.slice(h + 2)) {
    if (!l.trim() || /upgrades? available/i.test(l)) break;
    out.push({
      name: l.slice(0, c[0]).trim(),
      installed: l.slice(c[1], c[2]).trim(),
      available: l.slice(c[2], c[3] > 0 ? c[3] : undefined).trim(),
      source: 'winget',
    });
  }
  return out;
}

async function brew(notes: string[]): Promise<OsUpdate[]> {
  if (!(await hasTool('brew'))) {
    notes.push('Homebrew not found - installed-app updates skipped');
    return [];
  }
  const d = safeJson<any>((await run('brew', ['outdated', '--json=v2'])).stdout);
  return [...(d?.formulae ?? []), ...(d?.casks ?? [])].map((x: any) => ({
    name: x.name,
    installed: (x.installed_versions ?? []).join(', '),
    available: x.current_version ?? '-',
    source: 'brew',
  }));
}

async function apt(notes: string[]): Promise<OsUpdate[]> {
  if (!(await hasTool('apt', ['--version']))) {
    notes.push('apt not found - installed-app updates skipped');
    return [];
  }
  const out: OsUpdate[] = [];
  for (const l of (await run('apt', ['list', '--upgradable'])).stdout.split('\n')) {
    const m = /^([^/\s]+)\/\S+\s+(\S+)\s+\S+\s+\[upgradable from: ([^\]]+)\]/.exec(l);
    if (m) out.push({ name: m[1], installed: m[3], available: m[2], source: 'apt' });
  }
  return out;
}

// ---------- public API ----------
export interface SystemItem extends Judgement { name: string; kind: Kind; version: string; where: string }
export interface SystemResult { software: SystemItem[]; updates: OsUpdate[]; notes: string[] }

export async function scanSystem(onProgress: (m: string) => void): Promise<SystemResult> {
  const notes: string[] = [];
  const extra = await extraCandidates();
  const found = new Map<string, SystemItem>();

  for (const pr of PROBES) {
    onProgress(`checking ${pr.name}`);
    for (const cmd of [...pr.cmds, ...(extra[pr.name] ?? [])]) {
      const r = await run(cmd, pr.args, { timeoutMs: 15_000 });
      if (r.missing || r.exitCode !== 0) continue;
      const out = `${r.stdout}\n${r.stderr}`; // nginx prints to stderr
      const maria = /(\d+(?:\.\d+)+)-MariaDB/i.exec(out)?.[1];
      const version = maria ?? /(\d+(?:\.\d+)+)/.exec(out)?.[1];
      if (!version) continue;
      let { name, slug } = pr;
      if (slug === 'mysql' && (maria || /mariadb/i.test(out))) { name = 'MariaDB'; slug = 'mariadb'; }
      const key = `${slug}|${version}`;
      if (found.has(key)) continue;
      found.set(key, { name, kind: pr.kind, version, where: cmd, ...judge(version, await cycles(slug)) });
    }
  }

  onProgress('checking installed applications');
  const updates =
    process.platform === 'win32' ? await winget(notes) : process.platform === 'darwin' ? await brew(notes) : await apt(notes);
  return { software: [...found.values()], updates, notes };
}

const statusColor: Record<Status, (s: string) => string> = {
  ok: pc.green, update: pc.yellow, eol: pc.red, unknown: pc.gray,
};
const tbl = (head: string[]) =>
  new Table({ head: head.map((h) => pc.bold(h)), style: { head: [], border: ['gray'], 'padding-left': 1, 'padding-right': 1 } });

export function printSystem(r: SystemResult): void {
  console.log('');
  console.log(pc.bold(pc.cyan('■ This computer')));
  if (!r.software.length) {
    console.log(pc.dim('  No database servers or runtimes found (on PATH or in default install folders)'));
  } else {
    const t = tbl(['Software', 'Type', 'Installed', 'Status', 'Latest in your line', 'Newest', 'Where']);
    for (const s of r.software) {
      t.push([s.name, s.kind, s.version, statusColor[s.status](`${s.status} - ${s.note}`), s.latestInLine, s.newest, trunc(s.where, 40)]);
    }
    console.log(t.toString());
  }
  if (r.updates.length) {
    console.log(`\n  ${pc.bold('Installed applications with updates available:')} ${r.updates.length}`);
    const t = tbl(['Application', 'Installed', 'Available', 'Source']);
    for (const u of r.updates.slice(0, 30)) t.push([trunc(u.name, 40), u.installed, u.available, u.source]);
    console.log(t.toString());
    if (r.updates.length > 30) console.log(pc.dim(`    … and ${r.updates.length - 30} more (see the saved report)`));
  }
  for (const n of r.notes) console.log(`  ${pc.yellow('!')} ${pc.dim(n)}`);
}

export async function saveSystem(r: SystemResult, outDir: string): Promise<string> {
  const dir = path.resolve(outDir);
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `system-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  await writeFile(file, JSON.stringify(r, null, 2));
  return file;
}
