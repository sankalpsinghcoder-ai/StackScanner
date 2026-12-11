import { hasTool, run } from '../exec';
import type { Adapter, AdapterResult, OutdatedRow } from '../types';
import { bumpType, firstLine, jsonStream } from '../util';

export const goAdapter: Adapter = {
  id: 'go',
  label: 'Go modules',
  detect: (files) => files.includes('go.mod'),

  async updates(dir): Promise<AdapterResult<OutdatedRow>> {
    if (!(await hasTool('go', ['version']))) return { items: [], notes: ['go not found on PATH - skipped'] };
    const r = await run('go', ['list', '-u', '-m', '-json', 'all'], { cwd: dir });
    const mods = jsonStream(r.stdout);
    if (!mods.length) return { items: [], notes: [`go list failed: ${firstLine(r.stderr) || 'no output'}`] };
    const items: OutdatedRow[] = [];
    for (const m of mods) {
      if (m.Main || !m.Update?.Version || !m.Version) continue;
      items.push({
        name: m.Path + (m.Indirect ? ' (indirect)' : ''),
        current: m.Version,
        latest: m.Update.Version,
        bump: bumpType(m.Version, m.Update.Version),
      });
    }
    return { items, notes: [] };
  },
  // vulnerabilities for go.mod are covered by OSV-Scanner / Trivy
};
