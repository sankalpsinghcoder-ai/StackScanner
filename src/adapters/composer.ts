import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasTool, run } from '../exec';
import type { Adapter, AdapterResult, OutdatedRow, VulnRow } from '../types';
import { bumpType, firstLine, safeJson, sevFromString } from '../util';

export const composerAdapter: Adapter = {
  id: 'composer',
  label: 'PHP (Composer)',
  detect: (files) => files.includes('composer.json'),

  async updates(dir): Promise<AdapterResult<OutdatedRow>> {
    if (!(await hasTool('composer'))) return { items: [], notes: ['composer not found on PATH - skipped'] };
    const r = await run('composer', ['outdated', '--format=json', '--direct', '--no-interaction'], { cwd: dir });
    const data = safeJson<any>(r.stdout);
    if (!data) return { items: [], notes: [`composer outdated failed: ${firstLine(r.stderr) || 'no output'}`] };
    const items: OutdatedRow[] = [];
    for (const p of data.installed ?? []) {
      if (!p.latest || !p.version) continue;
      items.push({ name: p.name, current: p.version, latest: p.latest, bump: bumpType(p.version, p.latest) });
    }
    return { items, notes: [] };
  },

  async vulns(dir): Promise<AdapterResult<VulnRow>> {
    if (!(await hasTool('composer'))) return { items: [], notes: ['composer not found on PATH - skipped'], skipped: true };
    const r = await run('composer', ['audit', '--format=json', '--no-interaction'], { cwd: dir });
    const data = safeJson<any>(r.stdout);
    if (!data) return { items: [], notes: [`composer audit failed: ${firstLine(r.stderr) || 'no output'}`], skipped: true };

    const versions = new Map<string, string>();
    try {
      const lock = JSON.parse(await readFile(path.join(dir, 'composer.lock'), 'utf8'));
      for (const p of [...(lock.packages ?? []), ...(lock['packages-dev'] ?? [])]) versions.set(p.name, p.version);
    } catch {
      /* no lock file */
    }

    const items: VulnRow[] = [];
    const adv = data.advisories;
    if (adv && !Array.isArray(adv)) {
      for (const [pkg, list] of Object.entries<any>(adv)) {
        for (const a of list as any[]) {
          items.push({
            name: pkg,
            version: versions.get(pkg) ?? '-',
            id: a.advisoryId ?? a.cve ?? '?',
            aliases: [a.advisoryId, a.cve].filter(Boolean),
            severity: sevFromString(a.severity),
            title: a.title ?? '',
            fixedIn: a.affectedVersions ? `not in ${a.affectedVersions}` : '-',
            source: 'composer audit',
          });
        }
      }
    }
    return { items, notes: [] };
  },
};
