import Table from 'cli-table3';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import pc from 'picocolors';
import type { BumpType, FolderResult, Mode, Severity } from './types';
import { SEVERITY_ORDER } from './types';
import { trunc } from './util';

const sevColor: Record<Severity, (s: string) => string> = {
  critical: (s) => pc.bold(pc.bgRed(pc.white(` ${s} `))),
  high: (s) => pc.bold(pc.red(s)),
  medium: (s) => pc.yellow(s),
  low: (s) => pc.blue(s),
  unknown: (s) => pc.gray(s),
};
const bumpColor: Record<BumpType, (s: string) => string> = {
  major: pc.red,
  minor: pc.yellow,
  patch: pc.green,
  unknown: pc.gray,
};

export function countBySeverity(r: FolderResult): Record<Severity, number> {
  const c: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, unknown: 0 };
  for (const v of r.vulns) c[v.severity]++;
  return c;
}

function newTable(head: string[]): Table.Table {
  return new Table({
    head: head.map((h) => pc.bold(h)),
    style: { head: [], border: ['gray'], 'padding-left': 1, 'padding-right': 1 },
  });
}

export function printFolderReport(r: FolderResult, mode: Mode, full: boolean): void {
  const limit = full ? Infinity : 20;
  console.log('');
  console.log(pc.bold(pc.cyan(`■ ${r.root}`)));
  const eco = [...new Set(r.projects.map((p) => p.ecosystem))].join(', ') || 'none';
  console.log(pc.dim(`  ${r.projects.length} project(s) found  (${eco})`));

  if (mode !== 'vulns') {
    console.log('');
    if (!r.outdated.length) {
      console.log(`  ${pc.green('✔')} No outdated packages`);
    } else {
      const majors = r.outdated.filter((o) => o.bump === 'major').length;
      console.log(`  ${pc.bold('Outdated packages:')} ${r.outdated.length} ${pc.dim(`(${majors} major)`)}`);
      const t = newTable(['Package', 'Current', 'Latest', 'Update', 'Project']);
      for (const o of r.outdated.slice(0, limit)) {
        t.push([o.name, o.current, o.latest, bumpColor[o.bump](o.bump), trunc(o.project, 30)]);
      }
      console.log(indent(t.toString()));
      if (r.outdated.length > limit) console.log(pc.dim(`    … and ${r.outdated.length - limit} more (see the saved report or use --full)`));
    }
  }

  if (mode !== 'updates') {
    console.log('');
    if (!r.vulns.length) {
      if (r.unscanned.length) {
        console.log(
          `  ${pc.yellow('?')} No vulnerabilities found, but ${r.unscanned.length} project(s) could NOT be scanned: ${pc.dim(trunc(r.unscanned.join(', '), 80))}`,
        );
      } else {
        console.log(`  ${pc.green('✔')} No known vulnerabilities found`);
      }
    } else {
      const c = countBySeverity(r);
      const parts = SEVERITY_ORDER.filter((s) => c[s]).map((s) => sevColor[s](`${c[s]} ${s}`));
      console.log(`  ${pc.bold('Vulnerabilities:')} ${r.vulns.length}  ${parts.join('  ')}`);
      const t = newTable(['Severity', 'Package', 'Version', 'Advisory', 'Fixed in', 'Project']);
      for (const v of r.vulns.slice(0, limit)) {
        t.push([
          sevColor[v.severity](v.severity),
          v.name,
          v.version,
          `${v.id}${v.title ? '\n' + pc.dim(trunc(v.title, 48)) : ''}`,
          trunc(v.fixedIn, 24),
          trunc(v.project, 24),
        ]);
      }
      console.log(indent(t.toString()));
      if (r.vulns.length > limit) console.log(pc.dim(`    … and ${r.vulns.length - limit} more (see the saved report or use --full)`));
      if (r.unscanned.length) {
        console.log(`  ${pc.yellow('!')} ${r.unscanned.length} project(s) could NOT be scanned, so this list may be incomplete: ${pc.dim(trunc(r.unscanned.join(', '), 80))}`);
      }
    }
  }

  if (r.notes.length) {
    console.log('');
    for (const n of r.notes) console.log(`  ${pc.yellow('!')} ${pc.dim(n)}`);
  }
}

function indent(s: string): string {
  return s
    .split('\n')
    .map((l) => '  ' + l)
    .join('\n');
}

export function printOverview(results: FolderResult[], mode: Mode): void {
  if (results.length < 2) return;
  console.log('');
  console.log(pc.bold('Overview'));
  const head = ['Folder', 'Projects'];
  if (mode !== 'vulns') head.push('Outdated', 'Major');
  if (mode !== 'updates') head.push('Critical', 'High', 'Medium', 'Low', 'Unknown');
  const t = newTable(head);
  for (const r of results) {
    const row: string[] = [trunc(r.root, 50), String(r.projects.length)];
    if (mode !== 'vulns') row.push(String(r.outdated.length), String(r.outdated.filter((o) => o.bump === 'major').length));
    if (mode !== 'updates') {
      const c = countBySeverity(r);
      row.push(
        c.critical ? pc.red(String(c.critical)) : '0',
        c.high ? pc.red(String(c.high)) : '0',
        c.medium ? pc.yellow(String(c.medium)) : '0',
        String(c.low),
        String(c.unknown),
      );
    }
    t.push(row);
  }
  console.log(t.toString());
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

function toMarkdown(results: FolderResult[], mode: Mode): string {
  const L: string[] = [`# stackscan report`, '', `Generated: ${new Date().toLocaleString()}  `, `Mode: ${mode}`, ''];
  for (const r of results) {
    L.push(`## ${r.root}`, '', `Projects: ${r.projects.length}`, '');
    if (mode !== 'vulns') {
      L.push(`### Outdated packages (${r.outdated.length})`, '');
      if (r.outdated.length) {
        L.push('| Package | Current | Latest | Update | Project |', '|---|---|---|---|---|');
        for (const o of r.outdated) L.push(`| ${esc(o.name)} | ${o.current} | ${o.latest} | ${o.bump} | ${esc(o.project)} |`);
      } else L.push('None.');
      L.push('');
    }
    if (mode !== 'updates') {
      L.push(`### Vulnerabilities (${r.vulns.length})`, '');
      if (r.vulns.length) {
        L.push('| Severity | Package | Version | Advisory | Title | Fixed in | Project | Source |', '|---|---|---|---|---|---|---|---|');
        for (const v of r.vulns) {
          L.push(`| ${v.severity} | ${esc(v.name)} | ${v.version} | ${esc(v.id)} | ${esc(v.title)} | ${esc(v.fixedIn)} | ${esc(v.project)} | ${v.source} |`);
        }
      } else L.push('None found.');
      L.push('');
    }
    if (r.unscanned.length) L.push(`> Warning: not scanned for vulnerabilities: ${r.unscanned.join(', ')}`, '');
    if (r.notes.length) L.push('### Notes', '', ...r.notes.map((n) => `- ${n}`), '');
  }
  return L.join('\n');
}

export async function saveReports(results: FolderResult[], mode: Mode, outDir: string): Promise<string[]> {
  const dir = path.resolve(outDir);
  await mkdir(dir, { recursive: true });
  const base = path.join(dir, `stackscan-${stamp()}`);
  await writeFile(`${base}.json`, JSON.stringify({ generatedAt: new Date().toISOString(), mode, folders: results }, null, 2));
  await writeFile(`${base}.md`, toMarkdown(results, mode));
  return [`${base}.json`, `${base}.md`];
}

export function shouldFail(results: FolderResult[], failOn: Severity): boolean {
  const limit = SEVERITY_ORDER.indexOf(failOn);
  return results.some((r) => r.vulns.some((v) => SEVERITY_ORDER.indexOf(v.severity) <= limit));
}
