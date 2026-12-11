import path from 'node:path';
import { hasTool, run } from './exec';
import type { UniversalChoice, VulnItem } from './types';
import { firstLine, relProject, safeJson, sevFromCvss, sevFromString } from './util';

export interface ScanOut {
  items: VulnItem[];
  notes: string[];
}

/** OSV-Scanner JSON -> VulnItem[] (exported for tests). */
export function parseOsv(data: any, root: string): VulnItem[] {
  const items: VulnItem[] = [];
  for (const res of data?.results ?? []) {
    const srcPath = String(res.source?.path ?? '.');
    const project = relProject(root, path.dirname(path.resolve(root, srcPath)));
    for (const pkg of res.packages ?? []) {
      const name: string = pkg.package?.name ?? '?';
      for (const v of pkg.vulnerabilities ?? []) {
        const group = (pkg.groups ?? []).find((g: any) => (g.ids ?? []).includes(v.id));
        let severity = sevFromString(v.database_specific?.severity);
        if (severity === 'unknown') severity = sevFromCvss(group?.max_severity);
        let fixed = '';
        for (const aff of v.affected ?? []) {
          if (aff.package?.name && aff.package.name !== name) continue;
          for (const range of aff.ranges ?? []) {
            for (const ev of range.events ?? []) if (ev.fixed && !fixed) fixed = ev.fixed;
          }
        }
        items.push({
          project,
          ecosystem: pkg.package?.ecosystem ?? '',
          name,
          version: pkg.package?.version ?? '-',
          id: v.id,
          aliases: [v.id, ...(v.aliases ?? [])],
          severity,
          title: String(v.summary ?? v.details ?? '').replace(/^[#\s]+/, '').split('\n')[0].slice(0, 120),
          fixedIn: fixed || '-',
          source: 'osv-scanner',
        });
      }
    }
  }
  return items;
}

/** Trivy JSON -> VulnItem[] (exported for tests). */
export function parseTrivy(data: any): VulnItem[] {
  const items: VulnItem[] = [];
  for (const res of data?.Results ?? []) {
    const project = path.dirname(String(res.Target ?? '.')).replace(/\\/g, '/') || '.';
    for (const v of res.Vulnerabilities ?? []) {
      items.push({
        project,
        ecosystem: res.Type ?? '',
        name: v.PkgName,
        version: v.InstalledVersion ?? '-',
        id: v.VulnerabilityID,
        aliases: [v.VulnerabilityID],
        severity: sevFromString(v.Severity),
        title: String(v.Title ?? v.Description ?? '').split('\n')[0].slice(0, 120),
        fixedIn: v.FixedVersion || '-',
        source: 'trivy',
      });
    }
  }
  return items;
}

async function osv(root: string): Promise<ScanOut> {
  if (!(await hasTool('osv-scanner'))) return { items: [], notes: ['osv-scanner not installed'] };
  // v2 syntax first, fall back to the v1 syntax
  let r = await run('osv-scanner', ['scan', 'source', '-r', '--format', 'json', '.'], { cwd: root });
  let data = safeJson<any>(r.stdout);
  if (!data && r.exitCode !== 0 && r.exitCode !== 1) {
    r = await run('osv-scanner', ['-r', '--format', 'json', '.'], { cwd: root });
    data = safeJson<any>(r.stdout);
  }
  if (!data) {
    // 128 = "no packages found" - not an error
    if (r.exitCode === 0 || r.exitCode === 128) return { items: [], notes: [] };
    return { items: [], notes: [`osv-scanner failed: ${firstLine(r.stderr) || `exit code ${r.exitCode}`}`] };
  }
  return { items: parseOsv(data, root), notes: [] };
}

async function trivy(root: string): Promise<ScanOut> {
  if (!(await hasTool('trivy'))) return { items: [], notes: ['trivy not installed'] };
  const r = await run('trivy', ['fs', '--scanners', 'vuln', '--format', 'json', '--quiet', '.'], { cwd: root });
  const data = safeJson<any>(r.stdout);
  if (!data) return { items: [], notes: [`trivy failed: ${firstLine(r.stderr) || `exit code ${r.exitCode}`}`] };
  return { items: parseTrivy(data), notes: [] };
}

export async function universalScan(root: string, choice: UniversalChoice): Promise<ScanOut & { used: string[] }> {
  if (choice === 'none') return { items: [], notes: [], used: [] };
  const used: string[] = [];
  const items: VulnItem[] = [];
  const notes: string[] = [];

  const wantOsv = choice === 'osv' || choice === 'both' || choice === 'auto';
  const wantTrivy = choice === 'trivy' || choice === 'both';

  if (wantOsv) {
    const r = await osv(root);
    if (r.notes[0] === 'osv-scanner not installed') {
      if (choice === 'auto' && (await hasTool('trivy'))) {
        const t = await trivy(root);
        used.push('trivy');
        items.push(...t.items);
        notes.push(...t.notes);
      } else {
        notes.push(
          choice === 'auto'
            ? 'neither osv-scanner nor trivy is installed - only ecosystem tools (npm audit, pip-audit...) were used'
            : 'osv-scanner not installed',
        );
      }
    } else {
      used.push('osv-scanner');
      items.push(...r.items);
      notes.push(...r.notes);
    }
  }
  if (wantTrivy) {
    const t = await trivy(root);
    if (t.notes[0] === 'trivy not installed') notes.push('trivy not installed');
    else {
      used.push('trivy');
      items.push(...t.items);
      notes.push(...t.notes);
    }
  }
  return { items, notes, used };
}
