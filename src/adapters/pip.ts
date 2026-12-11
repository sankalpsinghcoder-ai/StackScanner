import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { hasTool, run } from '../exec';
import type { Adapter, AdapterResult, OutdatedRow, VulnRow } from '../types';
import { bumpType, cmpVersions, firstLine, mapLimit, safeJson } from '../util';

const REQ_FILE = /^requirements.*\.txt$/i;
const PIN = /^([A-Za-z0-9][A-Za-z0-9._-]*)\s*(?:\[[^\]]*\])?\s*===?\s*([^\s;#,]+)/;

interface ReqFile {
  file: string;
  pinned: { name: string; version: string }[];
  unpinned: number;
}

async function readRequirements(dir: string): Promise<ReqFile[]> {
  const names = (await readdir(dir)).filter((n) => REQ_FILE.test(n));
  const out: ReqFile[] = [];
  for (const n of names) {
    const text = (await readFile(path.join(dir, n), 'utf8')).replace(/^﻿/, '');
    const pinned: ReqFile['pinned'] = [];
    let unpinned = 0;
    for (const lineRaw of text.split(/\r?\n/)) {
      const line = lineRaw.replace(/\s+#.*$/, '').trim();
      if (!line || line.startsWith('#') || line.startsWith('-')) continue; // options, -r includes
      if (/^(https?|git\+|file:)/i.test(line)) continue;
      const m = PIN.exec(line);
      if (m) pinned.push({ name: m[1], version: m[2] });
      else unpinned++;
    }
    out.push({ file: n, pinned, unpinned });
  }
  return out;
}

export const pipAdapter: Adapter = {
  id: 'pip',
  label: 'Python (requirements.txt)',
  detect: (files) => files.some((f) => REQ_FILE.test(f)),

  // Checks the pinned versions in requirements*.txt against PyPI - independent of whichever
  // Python environment happens to be active.
  async updates(dir): Promise<AdapterResult<OutdatedRow>> {
    const notes: string[] = [];
    const files = await readRequirements(dir);
    const pinned = new Map<string, string>();
    let unpinned = 0;
    for (const f of files) {
      unpinned += f.unpinned;
      for (const p of f.pinned) pinned.set(p.name.toLowerCase(), p.version);
    }
    if (unpinned) notes.push(`${unpinned} requirement(s) are not pinned with == and were not checked`);

    let failed = 0;
    const rows = await mapLimit([...pinned.entries()], 8, async ([name, current]) => {
      try {
        const res = await fetch(`https://pypi.org/pypi/${encodeURIComponent(name)}/json`, {
          signal: AbortSignal.timeout(20_000),
        });
        if (!res.ok) {
          failed++;
          return undefined;
        }
        const latest: string | undefined = ((await res.json()) as any)?.info?.version;
        if (!latest || cmpVersions(current, latest) >= 0) return undefined;
        const row: OutdatedRow = { name, current, latest, bump: bumpType(current, latest) };
        return row;
      } catch {
        failed++;
        return undefined;
      }
    });
    if (failed) notes.push(`could not look up ${failed} package(s) on PyPI (network problem or unknown package)`);
    return { items: rows.filter((r): r is OutdatedRow => Boolean(r)), notes };
  },

  async vulns(dir): Promise<AdapterResult<VulnRow>> {
    if (!(await hasTool('pip-audit'))) {
      return { items: [], notes: ['pip-audit not installed (pip install pip-audit) - relying on OSV-Scanner / Trivy if available'], skipped: true };
    }
    const notes: string[] = [];
    const items = new Map<string, VulnRow>();
    let failed = false;
    for (const f of await readRequirements(dir)) {
      // fully pinned files can be audited quickly without resolving/installing anything
      const args = ['-r', f.file, '-f', 'json', '--progress-spinner', 'off'];
      if (f.unpinned === 0 && f.pinned.length > 0) args.push('--no-deps', '--disable-pip');
      const r = await run('pip-audit', args, { cwd: dir });
      const data = safeJson<any>(r.stdout);
      if (!data) {
        notes.push(`pip-audit failed on ${f.file}: ${firstLine(r.stderr) || 'no output'}`);
        failed = true;
        continue;
      }
      for (const dep of data.dependencies ?? []) {
        for (const v of dep.vulns ?? []) {
          const key = `${dep.name}|${v.id}`;
          if (items.has(key)) continue;
          items.set(key, {
            name: dep.name,
            version: dep.version ?? '-',
            id: v.id,
            aliases: [v.id, ...(v.aliases ?? [])],
            severity: 'unknown', // pip-audit does not report severity
            title: String(v.description ?? '').replace(/^[#\s]+/, '').split('\n')[0].slice(0, 120),
            fixedIn: (v.fix_versions ?? []).join(', ') || '-',
            source: 'pip-audit',
          });
        }
      }
    }
    return { items: [...items.values()], notes, skipped: failed };
  },
};

