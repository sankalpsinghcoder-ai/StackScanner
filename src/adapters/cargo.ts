import { hasTool, run } from '../exec';
import type { Adapter, AdapterResult, OutdatedRow, VulnRow } from '../types';
import { bumpType, firstLine, safeJson, sevFromCvss } from '../util';

export const cargoAdapter: Adapter = {
  id: 'cargo',
  label: 'Rust (Cargo)',
  detect: (files) => files.includes('Cargo.toml'),

  async updates(dir): Promise<AdapterResult<OutdatedRow>> {
    if (!(await hasTool('cargo', ['outdated', '--version']))) {
      return { items: [], notes: ['cargo-outdated not installed (cargo install cargo-outdated) - skipped'] };
    }
    const r = await run('cargo', ['outdated', '--format', 'json', '--root-deps-only'], { cwd: dir });
    const data = safeJson<any>(r.stdout);
    if (!data) return { items: [], notes: [`cargo outdated failed: ${firstLine(r.stderr) || 'no output'}`] };
    const items: OutdatedRow[] = [];
    for (const d of data.dependencies ?? []) {
      if (!d.latest || d.latest === '---' || !d.project || d.project === '---') continue;
      items.push({ name: d.name, current: d.project, latest: d.latest, bump: bumpType(d.project, d.latest) });
    }
    return { items, notes: [] };
  },

  async vulns(dir): Promise<AdapterResult<VulnRow>> {
    if (!(await hasTool('cargo', ['audit', '--version']))) {
      return { items: [], notes: ['cargo-audit not installed (cargo install cargo-audit) - relying on OSV-Scanner / Trivy if available'], skipped: true };
    }
    const r = await run('cargo', ['audit', '--json'], { cwd: dir });
    const data = safeJson<any>(r.stdout);
    if (!data) return { items: [], notes: [`cargo audit failed: ${firstLine(r.stderr) || 'no output'}`], skipped: true };
    const items: VulnRow[] = [];
    for (const v of data.vulnerabilities?.list ?? []) {
      const adv = v.advisory ?? {};
      items.push({
        name: v.package?.name ?? adv.package ?? '?',
        version: v.package?.version ?? '-',
        id: adv.id ?? '?',
        aliases: [adv.id, ...(adv.aliases ?? [])].filter(Boolean),
        severity: sevFromCvss(adv.cvss?.score ?? adv.cvss),
        title: adv.title ?? '',
        fixedIn: (v.versions?.patched ?? []).join(', ') || '-',
        source: 'cargo audit',
      });
    }
    return { items, notes: [] };
  },
};
