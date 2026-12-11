import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileExists, hasTool, run } from '../exec';
import type { Adapter, AdapterResult, OutdatedRow, VulnRow } from '../types';
import { bumpType, firstLine, safeJson, sevFromString } from '../util';

export const npmAdapter: Adapter = {
  id: 'npm',
  label: 'Node.js (npm / yarn / pnpm)',
  detect: (files) => files.includes('package.json'),

  async updates(dir): Promise<AdapterResult<OutdatedRow>> {
    const notes: string[] = [];
    if (!(await hasTool('npm'))) return { items: [], notes: ['npm not found on PATH - skipped'], skipped: true };

    const r = await run('npm', ['outdated', '--json'], { cwd: dir });
    const data = safeJson<Record<string, any>>(r.stdout);
    if (!data) {
      // exit code 1 with empty output simply means nothing is outdated
      if (r.exitCode && r.exitCode !== 1) notes.push(`npm outdated failed: ${firstLine(r.stderr)}`);
      return { items: [], notes };
    }
    if (data.error) {
      notes.push(`npm outdated failed: ${data.error.summary ?? data.error.code ?? 'unknown error'}`);
      return { items: [], notes };
    }

    let notInstalled = false;
    const items: OutdatedRow[] = [];
    for (const [name, raw] of Object.entries(data)) {
      const info = Array.isArray(raw) ? raw[0] : raw;
      if (!info || typeof info.latest !== 'string') continue;
      const current = typeof info.current === 'string' ? info.current : undefined;
      if (!current) notInstalled = true;
      items.push({
        name,
        current: current ?? '(not installed)',
        latest: info.latest,
        bump: current ? bumpType(current, info.latest) : 'unknown',
      });
    }
    if (notInstalled) {
      notes.push('some packages are not installed (no node_modules) - run npm/yarn/pnpm install for exact current versions');
    }
    return { items, notes };
  },

  async vulns(dir): Promise<AdapterResult<VulnRow>> {
    const lockPath = (await fileExists(path.join(dir, 'package-lock.json')))
      ? path.join(dir, 'package-lock.json')
      : (await fileExists(path.join(dir, 'npm-shrinkwrap.json')))
        ? path.join(dir, 'npm-shrinkwrap.json')
        : undefined;
    if (!lockPath) {
      return {
        items: [],
        notes: ['no package-lock.json - npm audit skipped (OSV-Scanner / Trivy cover yarn.lock and pnpm-lock.yaml)'],
        skipped: true,
      };
    }
    if (!(await hasTool('npm'))) return { items: [], notes: ['npm not found on PATH - skipped'], skipped: true };

    const r = await run('npm', ['audit', '--json'], { cwd: dir });
    const data = safeJson<any>(r.stdout);
    if (!data) return { items: [], notes: [`npm audit failed: ${firstLine(r.stderr) || 'no output'}`], skipped: true };
    if (data.error) {
      return { items: [], notes: [`npm audit failed: ${data.error.summary ?? data.error.code ?? 'unknown error'}`], skipped: true };
    }

    // installed versions are not part of the audit output, read them from the lockfile
    let lockPkgs: Record<string, any> = {};
    try {
      lockPkgs = JSON.parse(await readFile(lockPath, 'utf8')).packages ?? {};
    } catch {
      /* versions will show as "-" */
    }

    const vulnMap: Record<string, any> = data.vulnerabilities ?? {};
    const out = new Map<string, VulnRow>();
    for (const entry of Object.values(vulnMap)) {
      for (const via of entry.via ?? []) {
        if (typeof via !== 'object' || !via) continue; // string = transitive link to another entry
        const name: string = via.name ?? entry.name;
        const ghsa = /(GHSA-[\w-]+)/i.exec(String(via.url ?? ''))?.[1];
        const id = ghsa ?? String(via.source ?? via.url ?? 'npm-advisory');
        const key = `${name}|${id}`;
        if (out.has(key)) continue;
        const owner = vulnMap[name] ?? entry;
        const fix = owner.fixAvailable;
        const fixedIn =
          fix && typeof fix === 'object'
            ? `${fix.name}@${fix.version}${fix.isSemVerMajor ? ' (major)' : ''}`
            : fix === true
              ? 'npm audit fix'
              : '-';
        out.set(key, {
          name,
          version: lockPkgs[`node_modules/${name}`]?.version ?? '-',
          id,
          aliases: [id],
          severity: sevFromString(via.severity ?? entry.severity),
          title: String(via.title ?? ''),
          fixedIn,
          source: 'npm audit',
        });
      }
    }
    return { items: [...out.values()], notes: [] };
  },
};
